// Practice mode: the classic teleprompter. The text scrolls by itself, no microphone needed.
import { ALL_LEVELS } from "../story.ts";
import { STEP_NAMES } from "../game/mask.ts";
import { awardStickers } from "../game/progress.ts";
import { progress, save } from "../state.ts";
import { $, esc, show } from "./dom.ts";
import { confetti } from "./fx.ts";
import { go } from "./nav.ts";
import { renderLines } from "./render.ts";
import { closeModal, openModal } from "./result.ts";
import { keepAwake } from "./wake.ts";

let index = ALL_LEVELS.length - 1;
let playing = false;
let pos = 0;
let last = 0;
let lastSet = -1;
let raf = 0;
let countTimer = 0;
let hiQueued = false;

const sc = () => $("prScroll");
const st = () => progress.settings;
const pxps = () => st().speed * st().size * 0.11;

function draw(): void {
	const t = $("prText");
	t.innerHTML = renderPractice();
	t.classList.toggle("cues", st().cues);
	hiLine();
}

function renderPractice(): string {
	return renderLines(ALL_LEVELS[index].lines, st().practiceStep);
}

function syncUI(): void {
	const s = st();
	$("prSpd").textContent = String(s.speed);
	$("prSize").textContent = String(s.size);
	document.documentElement.style.setProperty("--fs", s.size + "px");
	document.documentElement.style.setProperty("--bh", Math.round(s.size * 1.38 + 24) + "px");
	$("prCues").setAttribute("aria-pressed", String(s.cues));
	Array.prototype.forEach.call($("prMode").children, (b: HTMLElement, i: number) =>
		b.setAttribute("aria-pressed", String(i === s.practiceStep)),
	);
	$<HTMLSelectElement>("prPart").value = String(index);
}

function hiLine(): void {
	hiQueued = false;
	const beam = $("prBeam").getBoundingClientRect();
	const y = beam.top + 20;
	let best: Element | null = null,
		bd = 1e9;
	const ps = $("prText").querySelectorAll(".p");
	for (let i = 0; i < ps.length; i++) {
		const r = ps[i].getBoundingClientRect();
		const d = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
		if (d < bd) {
			bd = d;
			best = ps[i];
		}
		if (r.top > y + 2000) break;
	}
	for (let i = 0; i < ps.length; i++) if (ps[i] !== best) ps[i].classList.remove("on");
	if (best) best.classList.add("on");
	const s = sc();
	const max = s.scrollHeight - s.clientHeight;
	$("prBar").style.transform = "scaleX(" + (max > 0 ? s.scrollTop / max : 0).toFixed(3) + ")";
}

function step(t: number): void {
	if (!playing) return;
	const s = sc();
	const dt = Math.min(0.1, (t - last) / 1000);
	last = t;
	if (Math.abs(s.scrollTop - lastSet) > 2) pos = s.scrollTop; // she scrolled by hand
	pos += pxps() * dt;
	s.scrollTop = pos;
	lastSet = s.scrollTop;
	if (s.scrollTop + s.clientHeight >= s.scrollHeight - 2) {
		pause();
		$("prPlay").textContent = "▶ Again";
		finished();
		return;
	}
	raf = requestAnimationFrame(step);
}

function finished(): void {
	progress.runs++;
	const got = awardStickers(progress, null);
	save();
	const html =
		"<h2>📜 Practice done!</h2><p>You've finished " +
		progress.runs +
		" practice scroll" +
		(progress.runs > 1 ? "s" : "") +
		".</p>" +
		got
			.map(
				(g) =>
					'<div class="newsticker"><span class="sticker big">' +
					g.icon +
					"</span><div><b>New sticker: " +
					esc(g.name) +
					"</b><br>" +
					esc(g.how) +
					"</div></div>",
			)
			.join("") +
		'<div class="row"><button class="btn go" data-a="ok">OK</button></div>';
	const m = openModal(html);
	m.onclick = (e) => {
		if ((e.target as HTMLElement).closest("button")) closeModal();
	};
	if (got.length) confetti(m, 24);
}

function play(): void {
	if (playing) return;
	playing = true;
	keepAwake(true);
	$("prPlay").textContent = "⏸ Pause";
	const c = $("prCount");
	let n = 3;
	c.hidden = false;
	c.textContent = String(n);
	const tick = () => {
		if (!playing) {
			c.hidden = true;
			return;
		}
		n--;
		if (n > 0) {
			c.textContent = String(n);
			countTimer = window.setTimeout(tick, 700);
		} else {
			c.hidden = true;
			if (sc().scrollTop + sc().clientHeight >= sc().scrollHeight - 2) sc().scrollTop = 0;
			pos = sc().scrollTop;
			lastSet = pos;
			last = performance.now();
			raf = requestAnimationFrame(step);
		}
	};
	countTimer = window.setTimeout(tick, 700);
}

export function pause(): void {
	playing = false;
	keepAwake(false);
	cancelAnimationFrame(raf);
	clearTimeout(countTimer);
	$("prCount").hidden = true;
	$("prPlay").textContent = "▶ Play";
}

function restart(): void {
	pause();
	sc().scrollTop = 0;
	$("prPlay").textContent = "▶ Start";
}

export function initPractice(): void {
	const sel = $<HTMLSelectElement>("prPart");
	sel.innerHTML = ALL_LEVELS.map(
		(l, i) =>
			'<option value="' +
			i +
			'">' +
			(i === ALL_LEVELS.length - 1 ? "Whole speech" : esc(l.title)) +
			"</option>",
	).join("");
	sel.onchange = () => {
		index = Number(sel.value);
		restart();
		draw();
	};
	$("prPlay").onclick = () => (playing ? pause() : play());
	$("prRestart").onclick = restart;
	const bump = (key: "speed" | "size", d: number, lo: number, hi: number) => {
		const s = sc();
		const ratio = s.scrollTop / (s.scrollHeight || 1);
		st()[key] = Math.max(lo, Math.min(hi, st()[key] + d));
		syncUI();
		if (key === "size") {
			s.scrollTop = ratio * s.scrollHeight;
			pos = lastSet = s.scrollTop;
		}
		save();
		hiLine();
	};
	$("prSpdDn").onclick = () => bump("speed", -1, 1, 10);
	$("prSpdUp").onclick = () => bump("speed", 1, 1, 10);
	$("prSizeDn").onclick = () => bump("size", -4, 24, 72);
	$("prSizeUp").onclick = () => bump("size", 4, 24, 72);
	$("prMode").innerHTML = STEP_NAMES.map(
		(n, i) => '<button data-m="' + i + '">' + esc(n) + "</button>",
	).join("");
	$("prMode").onclick = (e) => {
		const b = (e.target as HTMLElement).closest("button");
		if (!b) return;
		st().practiceStep = Number(b.getAttribute("data-m"));
		syncUI();
		draw();
		save();
	};
	$("prCues").onclick = () => {
		st().cues = !st().cues;
		syncUI();
		$("prText").classList.toggle("cues", st().cues);
		save();
		hiLine();
	};
	$("prBack").onclick = () => {
		pause();
		go.map();
	};
	sc().addEventListener(
		"scroll",
		() => {
			if (!hiQueued) {
				hiQueued = true;
				requestAnimationFrame(hiLine);
			}
		},
		{ passive: true },
	);
	$("prText").addEventListener("click", (e) => {
		const p = (e.target as HTMLElement).closest(".p");
		if (!p) return;
		if (st().practiceStep && p.classList.contains("on")) {
			p.classList.toggle("peek"); // tap the current line to peek
			return;
		}
		const beam = $("prBeam").getBoundingClientRect();
		sc().scrollTop += p.getBoundingClientRect().top - beam.top - 14;
		pos = lastSet = sc().scrollTop;
	});
	window.addEventListener("resize", () => {
		if (!$("practice").hidden) hiLine();
	});
	document.addEventListener("keydown", (e) => {
		if ($("practice").hidden || !$("modal").hidden) return;
		if (e.key === " ") {
			e.preventDefault();
			if (playing) pause();
			else play();
		}
	});
}

export function openPractice(i: number): void {
	index = i;
	show("practice");
	syncUI();
	restart();
	draw();
}
