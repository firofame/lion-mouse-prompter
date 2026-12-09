import { describe, expect, it } from "vitest";
import { align, lev, same, Tracker, type Mark } from "../app/game/match.ts";
import { norm, scriptWords, tokenizeLine } from "../app/game/text.ts";
import { maskWord } from "../app/game/mask.ts";
import { LEVELS, STAGE } from "../app/story.ts";

const script = (t: string) => scriptWords([{ text: t }]);

describe("norm", () => {
	it("lower-cases, strips punctuation and squashes repeats", () => {
		expect(norm("ROARRR!")).toBe("roar");
		expect(norm("don't")).toBe("dont");
		expect(norm("Don’t")).toBe("dont");
		expect(norm("lion's")).toBe("lions");
	});
});

describe("tokenizeLine", () => {
	it("keeps punctuation and marks quoted speech", () => {
		const t = tokenizeLine("“ROARRR! Who disturbed my sleep?” shouted the lion.");
		expect(t.map((x) => x.word)).toEqual([
			"ROARRR",
			"Who",
			"disturbed",
			"my",
			"sleep",
			"shouted",
			"the",
			"lion",
		]);
		expect(t[0].pre).toBe("“");
		expect(t[4].post).toBe("?”");
		expect(t.map((x) => x.quoted)).toEqual([true, true, true, true, true, false, false, false]);
	});
	it("keeps punctuation-only tokens", () => {
		const t = tokenizeLine("Nibble, nibble ... !");
		expect(t.filter((x) => x.word).length).toBe(2);
		expect(t.map((x) => x.pre + x.word + x.post + x.space).join("")).toBe("Nibble, nibble ... !");
	});
});

describe("same", () => {
	it("accepts exact, close and cut-off words", () => {
		expect(same("lion", "lion")).toBe(true);
		expect(same("mightty", "mighty")).toBe(true);
		expect(same("disturb", "disturbed")).toBe(true);
		expect(same("peacefuly", "peacefully")).toBe(true);
	});
	it("rejects different words", () => {
		expect(same("lion", "line")).toBe(false);
		expect(same("a", "the")).toBe(false);
		expect(same("", "the")).toBe(false);
		expect(same("cat", "dog")).toBe(false);
	});
	it("forgives one wrong letter, as the recogniser often mishears", () => {
		expect(same("house", "mouse")).toBe(true);
	});
	it("lev gives up on big length differences", () => {
		expect(lev("ab", "abcdef")).toBe(9);
		expect(lev("kitten", "sitting")).toBe(3);
	});
});

describe("align", () => {
	const s = script("Once upon a time in a deep green forest there lived a big and mighty lion");
	it("matches in order", () => {
		const marks: Mark[] = [];
		const p = align("once upon a time".split(" "), s, 0, marks);
		expect(p).toBe(4);
		expect(marks.slice(0, 4)).toEqual(["ok", "ok", "ok", "ok"]);
	});
	it("marks skipped words as missed", () => {
		const marks: Mark[] = [];
		const p = align(["once", "time", "in"], s, 0, marks);
		expect(p).toBe(5);
		expect(marks.slice(0, 5)).toEqual(["ok", "miss", "miss", "ok", "ok"]);
	});
	it("ignores extra words that are not in the script", () => {
		const marks: Mark[] = [];
		expect(align(["um", "once", "uh", "upon"], s, 0, marks)).toBe(2);
	});
	it("needs two words to agree before jumping far ahead", () => {
		const marks: Mark[] = [];
		expect(align(["mighty"], s, 0, marks)).toBe(0);
		expect(align(["mighty", "lion"], s, 0, marks)).toBe(s.length);
	});
});

describe("Tracker", () => {
	it("re-aligns interim text and commits on final", () => {
		const t = new Tracker(script("Good morning respected judges teachers and my dear friends"));
		expect(t.heard("good morning", false)).toBe(true);
		expect(t.cur).toBe(2);
		t.heard("good morning respected", false);
		expect(t.cur).toBe(3);
		t.heard("good morning respected judges", true);
		expect(t.cur).toBe(4);
		// next phrase starts after the committed words
		t.heard("teachers and my dear friends", true);
		expect(t.done).toBe(true);
		expect(t.marks.every((m) => m === "ok")).toBe(true);
	});
	it("forgives opening words the recogniser dropped", () => {
		const t = new Tracker(script("Good morning respected judges teachers and my dear friends"));
		t.heard("respected judges", true);
		expect(t.cur).toBe(4);
		expect(t.marks.slice(0, 4)).toEqual(["ok", "ok", "ok", "ok"]);
	});
	it("still counts a real skip after the opening", () => {
		const t = new Tracker(script("Good morning respected judges teachers and my dear friends"));
		t.heard("good morning", true);
		t.heard("teachers and", true);
		expect(t.marks.slice(2, 4)).toEqual(["miss", "miss"]);
	});
	it("accepts two words glued together", () => {
		const t = new Tracker(script("Good morning respected judges"));
		t.heard("Goodmorning respected", true);
		expect(t.cur).toBe(3);
		const u = new Tracker(script("the lion woke up"));
		u.heard("the lionwoke up", true);
		expect(u.marks).toEqual(["ok", "ok", "ok", "ok"]);
		expect(t.cur).toBe(3);
		expect(t.marks.slice(0, 3)).toEqual(["ok", "ok", "ok"]);
	});
	it("un-marks a tentative miss when the interim text is corrected", () => {
		const t = new Tracker(script("the lion woke up with a loud roar"));
		t.heard("the woke", false);
		expect(t.marks[1]).toBe("miss");
		t.heard("the lion woke", false);
		expect(t.marks.slice(0, 3)).toEqual(["ok", "ok", "ok"]);
	});
	it("follows a whole level read aloud", () => {
		for (const level of LEVELS.concat([STAGE])) {
			const t = new Tracker(scriptWords(level.lines));
			for (const line of level.lines) t.heard(line.text, true);
			expect(t.done, level.id).toBe(true);
			expect(t.marks.indexOf("miss"), level.id).toBe(-1);
		}
	});
});

describe("maskWord", () => {
	it("hides more each step", () => {
		expect(maskWord("lion", 0, 0)).toEqual(["lion", ""]);
		expect(maskWord("lion", 1, 0)).toEqual(["lion", ""]);
		expect(maskWord("lion", 1, 1)).toEqual(["", "lion"]);
		expect(maskWord("lion", 2, 0)).toEqual(["l", "ion"]);
		expect(maskWord("lion", 3, 0)).toEqual(["", "lion"]);
	});
});
