// The four difficulty steps hide more of each word.

export const STEP_NAMES = ["Read it", "Half hidden", "First letters", "From memory"];
export const STEP_ICONS = ["📖", "🌗", "🔤", "🧠"];

/**
 * Splits a word into the part shown and the part hidden for a step.
 * `index` is the word's position in the level, used to hide every other word.
 */
export function maskWord(
	word: string,
	step: number,
	index: number,
): [shown: string, hidden: string] {
	if (step <= 0) return [word, ""];
	if (step === 1) return index % 2 ? ["", word] : [word, ""];
	if (step === 2) return [word.slice(0, 1), word.slice(1)];
	return ["", word];
}
