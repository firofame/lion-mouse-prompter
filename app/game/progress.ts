// Saved progress: stars and best scores per level step, stickers, settings.
import { LEVELS, STAGE } from "../story.ts";

export interface StepRecord {
	stars: number;
	best: number;
}

export interface Settings {
	/** Practice scroll speed, 1–10. */
	speed: number;
	/** Text size in px. */
	size: number;
	/** Show acting tips. */
	cues: boolean;
	/** Practice memory step 0–3. */
	practiceStep: number;
}

export interface Progress {
	v: 1;
	/** Level id → 4 step records. */
	levels: Record<string, StepRecord[]>;
	stickers: string[];
	/** Finished practice scrolls. */
	runs: number;
	bestStreak: number;
	/** Best scores from the old prompter app per memory mode, shown on the Big Stage. */
	legacyBest: number[];
	settings: Settings;
}

export const STORAGE_KEY = "lm-game1";
const LEGACY_KEY = "lm-prompter3";
export const LEVEL_IDS = LEVELS.map((l) => l.id);
/** Stars needed on any step of a level to open the next level. */
export const STARS_TO_UNLOCK = 2;

export function fresh(): Progress {
	return {
		v: 1,
		levels: {},
		stickers: [],
		runs: 0,
		bestStreak: 0,
		legacyBest: [0, 0, 0, 0],
		settings: { speed: 5, size: 40, cues: true, practiceStep: 0 },
	};
}

const num = (x: unknown, d: number, lo: number, hi: number) =>
	typeof x === "number" && isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d;

/** Builds a valid Progress from whatever was saved, carrying over the old prompter's data. */
export function migrate(saved: unknown, legacy: unknown): Progress {
	const p = fresh();
	const s = (saved && typeof saved === "object" ? saved : {}) as Partial<Progress>;
	const old = (legacy && typeof legacy === "object" ? legacy : {}) as {
		spd?: number;
		fs?: number;
		mode?: number;
		cues?: boolean;
		runs?: number;
		best?: Record<string, number>;
	};
	if (s.levels && typeof s.levels === "object")
		for (const id of Object.keys(s.levels)) {
			const recs = s.levels[id];
			if (Array.isArray(recs))
				p.levels[id] = [0, 1, 2, 3].map((i) => ({
					stars: num(recs[i] && recs[i].stars, 0, 0, 3),
					best: num(recs[i] && recs[i].best, 0, 0, 1e9),
				}));
		}
	if (Array.isArray(s.stickers)) p.stickers = s.stickers.filter((x) => typeof x === "string");
	p.runs = num(s.runs, num(old.runs, 0, 0, 1e6), 0, 1e6);
	p.bestStreak = num(s.bestStreak, 0, 0, 1e6);
	p.legacyBest = [0, 1, 2, 3].map((i) =>
		num(s.legacyBest && s.legacyBest[i], num(old.best && old.best["m" + i], 0, 0, 1e9), 0, 1e9),
	);
	const st = (s.settings || {}) as Partial<Settings>;
	p.settings = {
		speed: num(st.speed, num(old.spd, 5, 1, 10), 1, 10),
		size: num(st.size, num(old.fs, 40, 24, 72), 24, 72),
		cues: typeof st.cues === "boolean" ? st.cues : old.cues !== false,
		practiceStep: num(st.practiceStep, num(old.mode, 0, 0, 3), 0, 3),
	};
	return p;
}

type Store = { getItem(key: string): string | null; setItem(key: string, value: string): void };

function read(store: Store, key: string): unknown {
	try {
		return JSON.parse(store.getItem(key) || "null");
	} catch {
		return null;
	}
}

export function loadProgress(store: Store | null): Progress {
	if (!store) return fresh();
	return migrate(read(store, STORAGE_KEY), read(store, LEGACY_KEY));
}

export function saveProgress(store: Store | null, p: Progress): void {
	try {
		if (store) store.setItem(STORAGE_KEY, JSON.stringify(p));
	} catch {
		// private mode or full storage: keep playing, just don't save
	}
}

export function steps(p: Progress, id: string): StepRecord[] {
	return p.levels[id] || [0, 1, 2, 3].map(() => ({ stars: 0, best: 0 }));
}

/** Best stars on any step of a level. */
export function levelStars(p: Progress, id: string): number {
	return Math.max(...steps(p, id).map((s) => s.stars));
}

export function totalStars(p: Progress): number {
	let n = 0;
	for (const id of Object.keys(p.levels)) for (const s of p.levels[id]) n += s.stars;
	return n;
}

export function totalBest(p: Progress): number {
	let n = 0;
	for (const id of Object.keys(p.levels)) for (const s of p.levels[id]) n += s.best;
	return n;
}

/** Level index 0–4 are the path levels, 5 is the Big Stage. */
export function isLevelOpen(p: Progress, index: number): boolean {
	if (index <= 0) return true;
	if (index >= LEVEL_IDS.length)
		return LEVEL_IDS.every((id) => levelStars(p, id) >= STARS_TO_UNLOCK);
	return levelStars(p, LEVEL_IDS[index - 1]) >= STARS_TO_UNLOCK;
}

export function levelId(index: number): string {
	return index >= LEVEL_IDS.length ? STAGE.id : LEVEL_IDS[index];
}

/** A step opens once the step before it has at least one star. */
export function isStepOpen(p: Progress, index: number, step: number): boolean {
	if (!isLevelOpen(p, index)) return false;
	return step <= 0 || steps(p, levelId(index))[step - 1].stars >= 1;
}

/** The level the characters stand at on the map: the first open level not yet passed. */
export function currentLevel(p: Progress): number {
	for (let i = 0; i < LEVEL_IDS.length; i++)
		if (levelStars(p, LEVEL_IDS[i]) < STARS_TO_UNLOCK) return i;
	return LEVEL_IDS.length;
}

export interface RunResult {
	levelId: string;
	step: number;
	points: number;
	stars: number;
	pct: number;
	bestStreak: number;
	hints: number;
}

export interface Sticker {
	id: string;
	icon: string;
	name: string;
	how: string;
	earned: (p: Progress, r: RunResult | null) => boolean;
}

const allSteps = (p: Progress, id: string, stars: number) =>
	steps(p, id).every((s) => s.stars >= stars);

export const STICKERS: Sticker[] = [
	{ id: "first", icon: "🐾", name: "First Steps", how: "Finish any level", earned: (_p, r) => !!r },
	{
		id: "star3",
		icon: "⭐",
		name: "Shining Star",
		how: "Get 3 stars on any step",
		earned: (_p, r) => !!r && r.stars >= 3,
	},
	{
		id: "streak25",
		icon: "🔥",
		name: "On Fire",
		how: "Say 25 words in a row",
		earned: (p) => p.bestStreak >= 25,
	},
	{
		id: "streak50",
		icon: "⚡",
		name: "Unstoppable",
		how: "Say 50 words in a row",
		earned: (p) => p.bestStreak >= 50,
	},
	{
		id: "nohint",
		icon: "🦉",
		name: "Wise Owl",
		how: "Finish a hidden step with no hints",
		earned: (_p, r) => !!r && r.step >= 1 && r.hints === 0 && r.stars >= 1,
	},
	{
		id: "memory",
		icon: "🧠",
		name: "By Heart",
		how: "Get 2 stars from memory",
		earned: (_p, r) => !!r && r.step === 3 && r.stars >= 2,
	},
	{
		id: "rehearse",
		icon: "📜",
		name: "Rehearsal",
		how: "Finish 3 practice scrolls",
		earned: (p) => p.runs >= 3,
	},
	{
		id: "master",
		icon: "🏅",
		name: "Level Master",
		how: "3 stars on all 4 steps of a level",
		earned: (p) => LEVEL_IDS.some((id) => allSteps(p, id, 3)),
	},
	{
		id: "path",
		icon: "🗺️",
		name: "Path Finder",
		how: "Open the Big Stage",
		earned: (p) => isLevelOpen(p, LEVEL_IDS.length),
	},
	{
		id: "points",
		icon: "💎",
		name: "Treasure Hunter",
		how: "Collect 5,000 best points",
		earned: (p) => totalBest(p) >= 5000,
	},
	{
		id: "stage",
		icon: "🎭",
		name: "Star Performer",
		how: "Finish the Big Stage",
		earned: (p) => levelStars(p, STAGE.id) >= 1,
	},
	{
		id: "crown",
		icon: "👑",
		name: "Golden Crown",
		how: "3 stars on the Big Stage from memory",
		earned: (p) => steps(p, STAGE.id)[3].stars >= 3,
	},
];

/** Awards any stickers newly earned; returns them. */
export function awardStickers(p: Progress, r: RunResult | null): Sticker[] {
	const got: Sticker[] = [];
	for (const s of STICKERS)
		if (p.stickers.indexOf(s.id) < 0 && s.earned(p, r)) {
			p.stickers.push(s.id);
			got.push(s);
		}
	return got;
}

export interface RunOutcome {
	prevBest: number;
	newBest: boolean;
	stickers: Sticker[];
	/** Index of a level that this run just opened, if any. */
	unlockedLevel: number | null;
	/** A step of this level that this run just opened, if any. */
	unlockedStep: number | null;
}

/** Records a finished run: keeps the best stars and score, opens levels, awards stickers. */
export function recordRun(p: Progress, r: RunResult): RunOutcome {
	const index = r.levelId === STAGE.id ? LEVEL_IDS.length : LEVEL_IDS.indexOf(r.levelId);
	const openBefore = [0, 1, 2, 3, 4, 5].map((i) => isLevelOpen(p, i));
	const stepOpenBefore = isStepOpen(p, index, r.step + 1);
	const recs = steps(p, r.levelId).map((s) => ({ stars: s.stars, best: s.best }));
	const rec = recs[r.step];
	const prevBest = rec.best;
	rec.best = Math.max(rec.best, r.points);
	rec.stars = Math.max(rec.stars, r.stars);
	p.levels[r.levelId] = recs;
	p.bestStreak = Math.max(p.bestStreak, r.bestStreak);
	let unlockedLevel: number | null = null;
	for (let i = 0; i < openBefore.length; i++)
		if (!openBefore[i] && isLevelOpen(p, i)) unlockedLevel = i;
	const unlockedStep =
		r.step < 3 && !stepOpenBefore && isStepOpen(p, index, r.step + 1) ? r.step + 1 : null;
	return {
		prevBest,
		newBest: r.points > prevBest,
		stickers: awardStickers(p, r),
		unlockedLevel,
		unlockedStep,
	};
}
