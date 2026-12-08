// Matches what the speech recogniser heard against the script, word by word.
import { norm } from "./text.ts";

export type Mark = "" | "ok" | "miss";

/** Edit distance, giving up early (returns 9) when lengths differ by more than 2. */
export function lev(a: string, b: string): number {
	if (Math.abs(a.length - b.length) > 2) return 9;
	let prev: number[] = [];
	for (let j = 0; j <= b.length; j++) prev[j] = j;
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++)
			row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
		prev = row;
	}
	return prev[b.length];
}

/** Is heard word h close enough to script word w? Forgives small mishearings and cut-off words. */
export function same(h: string, w: string): boolean {
	if (!h || !w) return false;
	if (h === w) return true;
	if (h.length >= 3 && w.length >= 3 && lev(h, w) <= (w.length > 5 ? 2 : 1)) return true;
	return (w.length >= 4 && h.indexOf(w) === 0) || (h.length >= 4 && w.indexOf(h) === 0);
}

/**
 * Walks the heard words forward through the script from `from`, writing "ok" for matched
 * script words and "miss" for script words that were skipped. Returns the new position.
 */
export function align(heard: string[], script: string[], from: number, marks: Mark[]): number {
	let p = from;
	const N = script.length;
	for (let i = 0; i < heard.length && p < N; i++) {
		const h = heard[i];
		if (!h) continue;
		const win = h.length <= 2 ? 3 : 8;
		let j = -1;
		for (let q = p; q < Math.min(N, p + win); q++)
			if (same(h, script[q])) {
				j = q;
				break;
			}
		// a far jump needs two words in a row to agree, so one stray word can't skip a paragraph
		if (j < 0 && h.length >= 4 && heard[i + 1])
			for (let q = p + win; q < Math.min(N - 1, p + 60); q++)
				if (same(h, script[q]) && same(heard[i + 1], script[q + 1])) {
					j = q;
					break;
				}
		if (j < 0) continue;
		for (let q = p; q < j; q++) marks[q] = "miss";
		marks[j] = "ok";
		p = j + 1;
	}
	return p;
}

/**
 * Follows a live recitation. Interim transcripts grow and get re-aligned from the start of
 * the current phrase; a final transcript commits the phrase.
 */
export class Tracker {
	readonly marks: Mark[];
	cur = 0;
	private segStart = 0;
	private tentMax = 0;

	constructor(readonly script: string[]) {
		this.marks = script.map(() => "" as Mark);
	}

	get done(): boolean {
		return this.cur >= this.script.length;
	}

	/** Feed a transcript. Returns true if the position moved. */
	heard(text: string, final: boolean): boolean {
		const words = String(text || "")
			.split(/\s+/)
			.map(norm);
		for (let k = this.segStart; k < this.tentMax; k++) this.marks[k] = "";
		const before = this.cur;
		this.cur = align(words, this.script, this.segStart, this.marks);
		this.tentMax = Math.max(this.tentMax, this.cur);
		if (final) {
			this.segStart = this.cur;
			this.tentMax = this.cur;
		}
		return this.cur !== before;
	}
}
