import { describe, expect, it } from "vitest";
import {
	currentLevel,
	fresh,
	isLevelOpen,
	isStepOpen,
	LEVEL_IDS,
	loadProgress,
	migrate,
	recordRun,
	saveProgress,
	STORAGE_KEY,
	type RunResult,
} from "../app/game/progress.ts";

const run = (
	levelId: string,
	step: number,
	stars: number,
	extra: Partial<RunResult> = {},
): RunResult => ({
	levelId,
	step,
	stars,
	points: stars * 100,
	pct: [50, 70, 90, 100][stars],
	bestStreak: 5,
	hints: 1,
	...extra,
});

function memStore(init: Record<string, string> = {}) {
	const data: Record<string, string> = { ...init };
	return {
		getItem: (k: string) => (k in data ? data[k] : null),
		setItem: (k: string, v: string) => void (data[k] = v),
		data,
	};
}

describe("unlocking", () => {
	it("starts with only the first level and its first step", () => {
		const p = fresh();
		expect(isLevelOpen(p, 0)).toBe(true);
		expect(isLevelOpen(p, 1)).toBe(false);
		expect(isStepOpen(p, 0, 0)).toBe(true);
		expect(isStepOpen(p, 0, 1)).toBe(false);
		expect(currentLevel(p)).toBe(0);
	});
	it("1 star opens the next step, 2 stars open the next level", () => {
		const p = fresh();
		let o = recordRun(p, run("opening", 0, 1));
		expect(o.unlockedStep).toBe(1);
		expect(o.unlockedLevel).toBe(null);
		expect(isLevelOpen(p, 1)).toBe(false);
		o = recordRun(p, run("opening", 0, 2));
		expect(o.unlockedStep).toBe(null);
		expect(o.unlockedLevel).toBe(1);
		expect(currentLevel(p)).toBe(1);
	});
	it("0 stars opens nothing", () => {
		const p = fresh();
		const o = recordRun(p, run("opening", 0, 0));
		expect(o.unlockedStep).toBe(null);
		expect(isStepOpen(p, 0, 1)).toBe(false);
	});
	it("the Big Stage opens when every level has 2 stars", () => {
		const p = fresh();
		let o = recordRun(p, run(LEVEL_IDS[0], 0, 2));
		for (const id of LEVEL_IDS.slice(1)) o = recordRun(p, run(id, 0, 2));
		expect(o.unlockedLevel).toBe(LEVEL_IDS.length);
		expect(isLevelOpen(p, LEVEL_IDS.length)).toBe(true);
		expect(o.stickers.map((s) => s.id)).toContain("path");
	});
});

describe("best scores and stickers", () => {
	it("keeps the best, not the latest", () => {
		const p = fresh();
		expect(recordRun(p, run("opening", 0, 3)).newBest).toBe(true);
		const o = recordRun(p, run("opening", 0, 1));
		expect(o.newBest).toBe(false);
		expect(o.prevBest).toBe(300);
		expect(p.levels.opening[0]).toEqual({ stars: 3, best: 300 });
	});
	it("awards each sticker once", () => {
		const p = fresh();
		const first = recordRun(p, run("opening", 0, 3, { bestStreak: 30 })).stickers.map((s) => s.id);
		expect(first).toEqual(["first", "star3", "streak25"]);
		expect(recordRun(p, run("opening", 0, 3)).stickers).toEqual([]);
	});
	it("wise owl needs a hidden step with no hints", () => {
		const p = fresh();
		expect(
			recordRun(p, run("opening", 0, 1, { hints: 0 })).stickers.map((s) => s.id),
		).not.toContain("nohint");
		expect(recordRun(p, run("opening", 1, 1, { hints: 0 })).stickers.map((s) => s.id)).toContain(
			"nohint",
		);
	});
});

describe("saving", () => {
	it("round-trips through storage", () => {
		const store = memStore();
		const p = fresh();
		recordRun(p, run("net", 2, 2));
		p.settings.size = 52;
		saveProgress(store, p);
		expect(loadProgress(store)).toEqual(p);
	});
	it("carries over the old prompter's settings and best scores", () => {
		const store = memStore({
			"lm-prompter3": JSON.stringify({
				spd: 8,
				mode: 2,
				cues: false,
				runs: 4,
				best: { m1: 900, m3: 250 },
			}),
		});
		const p = loadProgress(store);
		expect(p.runs).toBe(4);
		expect(p.legacyBest).toEqual([0, 900, 0, 250]);
		expect(p.settings).toMatchObject({ speed: 8, practiceStep: 2, cues: false, size: 40 });
		expect(migrate(null, { fs: 60 }).settings.size).toBe(60);
	});
	it("survives junk", () => {
		const store = memStore({ [STORAGE_KEY]: "{not json", "lm-prompter3": "[]" });
		expect(loadProgress(store)).toEqual(fresh());
		expect(
			migrate({ levels: { opening: [{ stars: 99, best: -5 }] }, stickers: [1, "first"] }, null)
				.levels.opening[0],
		).toEqual({ stars: 3, best: 0 });
	});
	it("ignores storage that throws", () => {
		const bad = {
			getItem: () => {
				throw new Error("blocked");
			},
			setItem: () => {
				throw new Error("blocked");
			},
		};
		expect(loadProgress(bad)).toEqual(fresh());
		expect(() => saveProgress(bad, fresh())).not.toThrow();
	});
});
