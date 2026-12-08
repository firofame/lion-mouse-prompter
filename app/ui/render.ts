// Turns story lines into HTML with one span per word, hidden letters per difficulty step.
import type { Line } from "../story.ts";
import { maskWord } from "../game/mask.ts";
import { tokenizeLine } from "../game/text.ts";
import { esc } from "./dom.ts";

export function renderLines(lines: Line[], step: number): string {
	let k = 0;
	let html = "";
	lines.forEach((line, li) => {
		const cls =
			"p" +
			(line.who ? " " + line.who : "") +
			(line.big ? " big" : "") +
			(line.moral ? " moral" : "");
		let body = "";
		let inQ = false;
		for (const t of tokenizeLine(line.text)) {
			if (t.quoted && !inQ) {
				body += '<span class="q">';
				inQ = true;
			}
			if (!t.word) body += esc(t.pre);
			else {
				const [shown, hidden] = maskWord(t.word, step, k);
				body +=
					esc(t.pre) +
					'<span class="w" data-k="' +
					k +
					'">' +
					esc(shown) +
					(hidden ? '<span class="h">' + esc(hidden) + "</span>" : "") +
					"</span>" +
					esc(t.post);
				k++;
			}
			if (inQ && (t.post.indexOf("”") >= 0 || (!t.word && t.pre.indexOf("”") >= 0))) {
				body += "</span>";
				inQ = false;
			}
			body += esc(t.space);
		}
		if (inQ) body += "</span>";
		html +=
			'<div class="' +
			cls +
			'" data-line="' +
			li +
			'">' +
			(line.cue ? '<div class="cue">' + esc(line.cue) + "</div>" : "") +
			body +
			"</div>";
	});
	return html;
}
