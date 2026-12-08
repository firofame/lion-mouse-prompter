// The end-of-level card: stars, points, best score, stickers, what opened next.
import { ALL_LEVELS } from "../story.ts";
import { STEP_NAMES } from "../game/mask.ts";
import { isLevelOpen, isStepOpen, type RunOutcome } from "../game/progress.ts";
import type { Score } from "../game/score.ts";
import { progress } from "../state.ts";
import { $, esc, fmt, starsHtml } from "./dom.ts";
import { confetti } from "./fx.ts";
import { go } from "./nav.ts";

export interface ResultInfo {
	index: number;
	step: number;
	score: Score;
	/** null when she stopped early, so nothing was recorded. */
	outcome: RunOutcome | null;
	practise: string[];
}

const TITLES = ["Keep going, you're learning it!", "Good try!", "Great job!", "Brilliant!"];

export function closeModal(): void {
	const m = $("modal");
	m.hidden = true;
	m.innerHTML = "";
}

export function openModal(html: string): HTMLElement {
	const m = $("modal");
	m.innerHTML = '<div class="card">' + html + "</div>";
	m.hidden = false;
	m.scrollTop = 0;
	return m;
}

export function showResult(r: ResultInfo): void {
	const { index, step, score: s, outcome: o } = r;
	const level = ALL_LEVELS[index];
	let html = "";
	if (o) {
		html += "<h2>" + esc(TITLES[s.stars]) + "</h2>";
		html += starsHtml(s.stars, "bigstars reveal");
	} else {
		html +=
			'<h2>Stopped early</h2><p class="dim">Say the whole part to earn stars. Here\'s how far you got:</p>';
	}
	html += '<div class="bigscore">' + fmt(s.points) + " <small>points</small></div>";
	html +=
		'<p class="dim">' +
		s.pct +
		"% correct · longest streak " +
		s.bestStreak +
		" words" +
		(s.hints ? " · " + s.hints + " hint" + (s.hints > 1 ? "s" : "") : "") +
		"</p>";
	if (o) {
		if (o.newBest && o.prevBest > 0)
			html += '<p class="best">🎉 New best score! (was ' + fmt(o.prevBest) + ")</p>";
		else
			html +=
				'<p class="best">Best for ' +
				esc(STEP_NAMES[step]) +
				": " +
				fmt(Math.max(o.prevBest, s.points)) +
				"</p>";
		if (s.stars === 0) html += '<p class="dim">Get 1 star (60% right) to open the next step.</p>';
		for (const st of o.stickers)
			html +=
				'<div class="newsticker"><span class="sticker big">' +
				st.icon +
				"</span><div><b>New sticker: " +
				esc(st.name) +
				"</b><br>" +
				esc(st.how) +
				"</div></div>";
		if (o.unlockedLevel != null) {
			const nl = ALL_LEVELS[o.unlockedLevel];
			html += '<div class="unlock">' + nl.icon + " <b>" + esc(nl.title) + "</b> is open!</div>";
		} else if (o.unlockedStep != null)
			html +=
				'<div class="unlock">🔓 <b>' + esc(STEP_NAMES[o.unlockedStep]) + "</b> is open!</div>";
	}
	if (r.practise.length)
		html +=
			'<h3>Words to practise</h3><ul class="practise">' +
			r.practise.map((x) => "<li>" + x + "</li>").join("") +
			"</ul>";

	html += '<div class="row">';
	html += '<button class="btn" data-a="again">↻ Again</button>';
	if (step < 3 && isStepOpen(progress, index, step + 1))
		html += '<button class="btn go" data-a="step">' + esc(STEP_NAMES[step + 1]) + " ▶</button>";
	else if (index + 1 < ALL_LEVELS.length && isLevelOpen(progress, index + 1))
		html +=
			'<button class="btn go" data-a="next">Next: ' +
			esc(ALL_LEVELS[index + 1].title) +
			" ▶</button>";
	html += '<button class="btn" data-a="map">🗺️ Map</button></div>';

	const m = openModal(html);
	m.setAttribute("aria-label", level.title + " result");
	m.onclick = (e) => {
		const b = (e.target as HTMLElement).closest("button");
		if (!b) return;
		const a = b.getAttribute("data-a");
		closeModal();
		if (a === "again") go.play(index, step);
		else if (a === "step") go.play(index, step + 1);
		else if (a === "next") go.levelSheet(index + 1);
		else go.map();
	};
	if (o && s.stars >= 1) confetti(m, s.stars * 12);
}
