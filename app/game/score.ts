// Points, streak combos and stars.
import type { Mark } from "./match.ts";

/** Harder steps pay more: Read it, Half hidden, First letters, From memory. */
export const STEP_X = [1, 1.5, 2, 3];
export const WORD_POINTS = 10;
export const HINT_POINTS = 3;
export const MILESTONES = [10, 25, 50, 100, 200];

export function streakX(n: number): number {
	return n >= 50 ? 4 : n >= 25 ? 3 : n >= 10 ? 2 : 1;
}

/** Highest streak milestone reached, or 0. */
export function milestone(streak: number): number {
	let hit = 0;
	for (const m of MILESTONES) if (streak >= m) hit = m;
	return hit;
}

export function starsFor(pct: number): number {
	return pct >= 95 ? 3 : pct >= 80 ? 2 : pct >= 60 ? 1 : 0;
}

export interface Score {
	points: number;
	streak: number;
	bestStreak: number;
	ok: number;
	miss: number;
	hints: number;
	/** Percent of words said correctly so far (100 before anything is said). */
	pct: number;
	stars: number;
}

/**
 * Scores the words before `upTo`. `hints` counts every revealed word, said or not.
 * Hinted words still count as said but earn only a few points
 * and don't build the streak multiplier. With `finished`, words never reached count as missed.
 */
export function score(
	marks: Mark[],
	hinted: boolean[],
	upTo: number,
	step: number,
	finished = false,
): Score {
	let pts = 0,
		streak = 0,
		bestStreak = 0,
		ok = 0,
		miss = 0,
		hints = 0;
	const end = finished ? marks.length : Math.min(upTo, marks.length);
	for (let k = 0; k < end; k++) {
		if (k < upTo && marks[k] === "ok") {
			ok++;
			if (hinted[k]) {
				pts += HINT_POINTS;
			} else {
				streak++;
				bestStreak = Math.max(bestStreak, streak);
				pts += WORD_POINTS * streakX(streak);
			}
		} else {
			miss++;
			streak = 0;
		}
	}
	// every word that was revealed counts as a hint, even if she then skipped it
	for (let k = 0; k < marks.length; k++) if (hinted[k]) hints++;
	const pct = ok + miss ? Math.round((ok / (ok + miss)) * 100) : 100;
	return {
		points: Math.round(pts * (STEP_X[step] || 1)),
		streak,
		bestStreak,
		ok,
		miss,
		hints,
		pct,
		stars: starsFor(pct),
	};
}

/** Groups of consecutive missed word indexes, for the "words to practise" list. */
export function missedGroups(marks: Mark[], upTo: number): number[][] {
	const groups: number[][] = [];
	let g: number[] | null = null;
	for (let k = 0; k < upTo; k++) {
		if (marks[k] === "ok") g = null;
		else {
			if (!g) groups.push((g = []));
			g.push(k);
		}
	}
	return groups;
}
