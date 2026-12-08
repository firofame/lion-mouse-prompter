// The forest path: one stop per level, then the Big Stage.
import { ALL_LEVELS, LEVELS } from "../story.ts";
import { STEP_ICONS, STEP_NAMES } from "../game/mask.ts";
import {
	currentLevel,
	isLevelOpen,
	isStepOpen,
	levelStars,
	STARS_TO_UNLOCK,
	steps,
	STICKERS,
	totalStars,
} from "../game/progress.ts";
import { STEP_X } from "../game/score.ts";
import { progress } from "../state.ts";
import { LION_SVG, MOUSE_SVG } from "./characters.ts";
import { $, esc, fmt, show, starsHtml } from "./dom.ts";
import { go } from "./nav.ts";
import { closeModal, openModal } from "./result.ts";

const ROW = 215;
const TOP = 110;
const XS = [50, 26, 72, 28, 70, 50];
const TREES: [number, number, string][] = [
	[8, 40, "🌲"],
	[90, 120, "🌳"],
	[84, 300, "🌲"],
	[6, 420, "🌳"],
	[92, 520, "🍄"],
	[10, 640, "🌲"],
	[88, 760, "🌳"],
	[6, 860, "🌼"],
	[52, 230, "🌿"],
	[48, 560, "🌿"],
	[94, 900, "🌲"],
	[14, 980, "🌳"],
	[40, 120, "🌼"],
	[60, 440, "🍄"],
	[36, 760, "🌿"],
];

function pathD(): string {
	let d = "";
	for (let i = 0; i < XS.length; i++) {
		const y = TOP + i * ROW;
		if (!i) d = "M" + XS[0] + " " + (y - 70) + " L" + XS[0] + " " + y;
		else {
			const py = TOP + (i - 1) * ROW;
			d +=
				" C" +
				XS[i - 1] +
				" " +
				(py + ROW * 0.55) +
				" " +
				XS[i] +
				" " +
				(y - ROW * 0.55) +
				" " +
				XS[i] +
				" " +
				y;
		}
	}
	return d;
}

export function renderMap(): void {
	const here = currentLevel(progress);
	const H = TOP + (XS.length - 1) * ROW + 120;
	let html =
		'<svg class="trail" viewBox="0 0 100 ' +
		H +
		'" preserveAspectRatio="none" aria-hidden="true">' +
		'<path d="' +
		pathD() +
		'" class="trail-bg" vector-effect="non-scaling-stroke"/>' +
		'<path d="' +
		pathD() +
		'" class="trail-dash" vector-effect="non-scaling-stroke"/></svg>';
	for (const [x, y, t] of TREES)
		html +=
			'<span class="tree" style="left:' +
			x +
			"%;top:" +
			Math.round(y * 1.25 + 20) +
			'px" aria-hidden="true">' +
			t +
			"</span>";
	ALL_LEVELS.forEach((lv, i) => {
		const open = isLevelOpen(progress, i);
		const stars = levelStars(progress, lv.id);
		const recs = steps(progress, lv.id);
		const stage = i === LEVELS.length;
		const cls =
			"node" +
			(open ? "" : " locked") +
			(stars >= STARS_TO_UNLOCK ? " done" : "") +
			(i === here ? " here" : "") +
			(stage ? " stage" : "");
		html +=
			'<button class="' +
			cls +
			'" data-i="' +
			i +
			'" style="left:' +
			XS[i] +
			"%;top:" +
			(TOP + i * ROW) +
			'px" aria-label="' +
			esc(lv.title) +
			(open ? "" : " (locked)") +
			'">' +
			'<span class="disc">' +
			(open ? lv.icon : "🔒") +
			"</span>" +
			'<span class="name">' +
			(stage ? "" : i + 1 + ". ") +
			esc(lv.title) +
			"</span>" +
			(open
				? starsHtml(stars) +
					'<span class="pips">' +
					recs.map((r) => '<i class="' + (r.stars ? "on" : "") + '"></i>').join("") +
					"</span>"
				: '<span class="lock">' +
					(stage ? "Needs 2★ on every level" : "Needs 2★ on " + esc(ALL_LEVELS[i - 1].title)) +
					"</span>") +
			"</button>";
	});
	const hx = XS[Math.min(here, XS.length - 1)];
	html +=
		'<div class="pals" style="left:' +
		hx +
		"%;top:" +
		(TOP + Math.min(here, XS.length - 1) * ROW) +
		'px" aria-hidden="true">' +
		'<span class="pal lionpal">' +
		LION_SVG +
		'</span><span class="pal mousepal">' +
		MOUSE_SVG +
		"</span></div>";
	const f = $("forest");
	f.style.height = H + "px";
	f.innerHTML = html;
	$("mStars").textContent = String(totalStars(progress));
	$("mStickers").textContent = progress.stickers.length + "/" + STICKERS.length;
}

export function openLevelSheet(i: number): void {
	const lv = ALL_LEVELS[i];
	if (!isLevelOpen(progress, i)) {
		const m = openModal(
			"<h2>🔒 " +
				esc(lv.title) +
				"</h2><p>" +
				esc(lv.blurb) +
				'</p><p class="dim">' +
				(i === LEVELS.length
					? "Get 2 stars on every level to open the Big Stage."
					: "Get 2 stars on “" + esc(ALL_LEVELS[i - 1].title) + "” to open this level.") +
				'</p><div class="row"><button class="btn" data-a="practice">📜 Practise it anyway</button><button class="btn" data-a="close">OK</button></div>',
		);
		m.onclick = (e) => {
			const b = (e.target as HTMLElement).closest("button");
			if (!b) return;
			closeModal();
			if (b.getAttribute("data-a") === "practice") go.practice(i);
		};
		return;
	}
	const recs = steps(progress, lv.id);
	const stage = i === LEVELS.length;
	let cards = "";
	for (let s = 0; s < 4; s++) {
		const open = isStepOpen(progress, i, s);
		const r = recs[s];
		const old = stage ? progress.legacyBest[s] : 0;
		cards +=
			'<button class="stepcard' +
			(open ? "" : " locked") +
			'" data-s="' +
			s +
			'"' +
			(open ? "" : " disabled") +
			">" +
			'<span class="sicon">' +
			(open ? STEP_ICONS[s] : "🔒") +
			"</span>" +
			'<span class="sname">' +
			esc(STEP_NAMES[s]) +
			'</span><span class="mult">×' +
			STEP_X[s] +
			"</span>" +
			starsHtml(r.stars) +
			'<span class="sbest">' +
			(open
				? (r.best ? "Best " + fmt(r.best) : "Not played yet") +
					(old ? "<br>Old best " + fmt(old) : "")
				: "1★ on " + esc(STEP_NAMES[s - 1])) +
			"</span></button>";
	}
	const m = openModal(
		"<h2>" +
			lv.icon +
			" " +
			esc(lv.title) +
			"</h2><p>" +
			esc(lv.blurb) +
			"</p>" +
			'<div class="stepgrid">' +
			cards +
			"</div>" +
			'<p class="dim">' +
			(stage
				? "Say the whole speech. Harder steps give more points!"
				: "1★ opens the next step · 2★ opens the next level") +
			"</p>" +
			'<div class="row"><button class="btn" data-a="practice">📜 Practise (no mic)</button><button class="btn" data-a="close">Close</button></div>',
	);
	m.onclick = (e) => {
		const t = e.target as HTMLElement;
		const card = t.closest(".stepcard");
		if (card && !card.classList.contains("locked")) {
			closeModal();
			go.play(i, Number(card.getAttribute("data-s")));
			return;
		}
		const b = t.closest("button");
		if (!b) {
			if (t === m) closeModal();
			return;
		}
		const a = b.getAttribute("data-a");
		if (a === "practice") {
			closeModal();
			go.practice(i);
		} else if (a === "close") closeModal();
	};
}

export function initMap(): void {
	$("forest").onclick = (e) => {
		const n = (e.target as HTMLElement).closest(".node");
		if (n) openLevelSheet(Number(n.getAttribute("data-i")));
	};
	$("mBasket").onclick = () => go.basket();
	$("mPractice").onclick = () => go.practice(ALL_LEVELS.length - 1);
}

export function openMap(scrollToHere = true): void {
	renderMap();
	show("map");
	if (scrollToHere) {
		const n = $("forest").querySelector(".node.here") as HTMLElement | null;
		if (n) {
			const sc = $("mapScroll");
			sc.scrollTop = Math.max(0, n.offsetTop - sc.clientHeight * 0.4);
		}
	}
}
