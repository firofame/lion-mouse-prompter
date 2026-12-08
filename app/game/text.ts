// Splits story lines into word tokens the game can score and hide.

export interface Token {
	/** Punctuation before the word, e.g. an opening quote. */
	pre: string;
	/** The word as written; empty for punctuation-only tokens like "...". */
	word: string;
	/** Punctuation after the word. */
	post: string;
	/** Whitespace that followed this token in the line. */
	space: string;
	/** Inside a “quoted” speech. */
	quoted: boolean;
}

/** Lower-case, letters only, repeated letters squashed (roarrr = roar, don't = dont). */
export function norm(w: string): string {
	return w
		.toLowerCase()
		.replace(/[^a-z]/g, "")
		.replace(/(.)\1+/g, "$1");
}

export function tokenizeLine(text: string): Token[] {
	const out: Token[] = [];
	let inQuote = false;
	const parts = text.split(/(\s+)/);
	for (let i = 0; i < parts.length; i += 2) {
		const tok = parts[i];
		const space = parts[i + 1] || "";
		if (!tok) continue;
		const m = tok.match(/^([^A-Za-z]*)([A-Za-z'’]+)(.*)$/);
		const pre = m ? m[1] : tok;
		const word = m ? m[2] : "";
		const post = m ? m[3] : "";
		if (pre.indexOf("“") >= 0) inQuote = true;
		out.push({ pre, word, post, space, quoted: inQuote });
		if (post.indexOf("”") >= 0 || (!word && pre.indexOf("”") >= 0)) inQuote = false;
	}
	return out;
}

/** The normalised script words of a list of lines, in order. */
export function scriptWords(lines: { text: string }[]): string[] {
	const words: string[] = [];
	for (const l of lines) for (const t of tokenizeLine(l.text)) if (t.word) words.push(norm(t.word));
	return words;
}
