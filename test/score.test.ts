import { describe, expect, it } from "vitest";
import type { Mark } from "../app/game/match.ts";
import { milestone, missedGroups, score, starsFor, streakX } from "../app/game/score.ts";

const ok = (n: number): Mark[] => Array.from({ length: n }, () => "ok" as Mark);

describe("streaks", () => {
	it("multiplier grows at 10, 25 and 50", () => {
		expect([1, 9, 10, 24, 25, 49, 50, 500].map(streakX)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
	});
	it("milestones", () => {
		expect([0, 9, 10, 30, 99, 250].map(milestone)).toEqual([0, 0, 10, 25, 50, 200]);
	});
});

describe("stars", () => {
	it("thresholds", () => {
		expect([100, 95, 94, 80, 79, 60, 59, 0].map(starsFor)).toEqual([3, 3, 2, 2, 1, 1, 0, 0]);
	});
});

describe("score", () => {
	it("10 points a word, doubling from the 10th word in a row", () => {
		const s = score(ok(12), [], 12, 0);
		expect(s.points).toBe(9 * 10 + 3 * 20);
		expect(s.streak).toBe(12);
		expect(s.pct).toBe(100);
		expect(s.stars).toBe(3);
	});
	it("harder steps multiply the points", () => {
		expect(score(ok(5), [], 5, 1).points).toBe(75);
		expect(score(ok(5), [], 5, 2).points).toBe(100);
		expect(score(ok(5), [], 5, 3).points).toBe(150);
	});
	it("a miss breaks the streak", () => {
		const marks: Mark[] = [...ok(10), "miss", ...ok(2)];
		const s = score(marks, [], marks.length, 0);
		expect(s.streak).toBe(2);
		expect(s.bestStreak).toBe(10);
		expect(s.miss).toBe(1);
		expect(s.points).toBe(9 * 10 + 20 + 20);
	});
	it("hinted words earn a little and keep the streak waiting", () => {
		const hinted: boolean[] = [];
		hinted[1] = true;
		const s = score(ok(3), hinted, 3, 0);
		expect(s.points).toBe(10 + 3 + 10);
		expect(s.hints).toBe(1);
		expect(s.streak).toBe(2);
	});
	it("counts a hint even when the hinted word was then missed", () => {
		const hinted: boolean[] = [];
		hinted[1] = true;
		const s = score(["ok", "miss", "ok"], hinted, 3, 1);
		expect(s.hints).toBe(1);
	});
	it("only counts words reached, unless finished", () => {
		const marks: Mark[] = [...ok(8), "", ""];
		expect(score(marks, [], 8, 0).pct).toBe(100);
		const done = score(marks, [], 8, 0, true);
		expect(done.pct).toBe(80);
		expect(done.stars).toBe(2);
	});
	it("nothing said yet is 100% with no points", () => {
		const s = score(["", ""], [], 0, 0);
		expect(s.points).toBe(0);
		expect(s.pct).toBe(100);
	});
});

describe("missedGroups", () => {
	it("groups consecutive misses", () => {
		const marks: Mark[] = ["ok", "miss", "miss", "ok", "miss", "ok"];
		expect(missedGroups(marks, 6)).toEqual([[1, 2], [4]]);
	});
});
