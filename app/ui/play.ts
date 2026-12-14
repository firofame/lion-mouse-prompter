// Playing one step of a level: she speaks, the words light up, the score climbs.
import { ALL_LEVELS, type Level } from "../story.ts";
import { STEP_ICONS, STEP_NAMES } from "../game/mask.ts";
import { Tracker } from "../game/match.ts";
import { recordRun, steps } from "../game/progress.ts";
import { milestone, missedGroups, score, STEP_X, type Score } from "../game/score.ts";
import { scriptWords, tokenizeLine } from "../game/text.ts";
import { progress, save } from "../state.ts";
import { Buddy, cheer, LION_SVG, MOUSE_SVG, pickLine } from "./characters.ts";
import { $, esc, fmt, replay, show, starsHtml } from "./dom.ts";
import { burst, confetti } from "./fx.ts";
import { Listener, type ListenHandlers } from "./listen.ts";
import { renderLines } from "./render.ts";
import { go } from "./nav.ts";
import { showResult } from "./result.ts";
import { keepAwake } from "./wake.ts";

/** Seconds of silence before the lion offers a hint. */
const STUCK_MS = 4500;
/** Stopping after this much of the level still counts as finishing it. */
const FINISH_AT = 0.85;

type Phase = "idle" | "starting" | "live" | "over";

let level: Level = ALL_LEVELS[0];
let index = 0;
let step = 0;
let script: string[] = [];
let display: string[] = [];
let tracker = new Tracker([]);
let hinted: boolean[] = [];
let wordEls: HTMLElement[] = [];
let painted: string[] = [];
let phase: Phase = "idle";
let lastProgress = 0;
let hintTimer = 0;
let shownPts = 0;
let lastMilestone = 0;
let shownMiss = 0;
let finishTimer = 0;
let resultTimer = 0;

let lion: Buddy;
let mouse: Buddy;
let listener: Listener;
let handlers: ListenHandlers;

const goBtn = () => $<HTMLButtonElement>("pGo");

function setStat(t: string): void {
	const s = $("pStat");
	s.hidden = !t;
	s.textContent = t;
}

function setGo(): void {
	const b = goBtn();
	b.classList.toggle("on", phase === "live" || phase === "starting");
	b.innerHTML =
		phase === "live" || phase === "starting"
			? '<span class="dot"></span>Stop'
			: phase === "over"
				? "↻ Try again"
				: '<span class="dot"></span>Start speaking';
	$<HTMLButtonElement>("pHint").disabled = phase !== "live";
}

function paint(): void {
	const live = phase === "live";
	const marks = tracker.marks;
	for (let k = 0; k < wordEls.length; k++) {
		let c = marks[k] || (hinted[k] ? "hint" : "");
		if (hinted[k] && marks[k]) c += " hint";
		if (live && k === tracker.cur) c += " next";
		if (painted[k] !== c) {
			painted[k] = c;
			wordEls[k].className = "w" + (c ? " " + c : "");
		}
	}
}

function follow(): void {
	const el = wordEls[Math.min(tracker.cur, wordEls.length - 1)];
	if (!el) return;
	const sc = $("pScroll");
	const top = Math.max(0, el.offsetTop - sc.clientHeight * 0.3);
	if (Math.abs(top - sc.scrollTop) > 4) {
		try {
			sc.scrollTo({ top, behavior: "smooth" });
		} catch {
			sc.scrollTop = top;
		}
	}
}

function current(): Score {
	return score(tracker.marks, hinted, tracker.cur, step);
}

function updateScore(fx: boolean): void {
	const s = current();
	const P = $("scP");
	P.textContent = fmt(s.points);
	$("scS").textContent = String(s.streak);
	const x = s.streak >= 50 ? 4 : s.streak >= 25 ? 3 : s.streak >= 10 ? 2 : 1;
	const M = $("scM");
	M.hidden = x < 2;
	M.textContent = "×" + x;
	$("scStars").innerHTML = starsHtml(s.stars);
	if (fx && s.points > shownPts) {
		replay(P, "bump");
		burst($("score"), "+" + fmt(s.points - shownPts), "pop");
	}
	const hit = milestone(s.streak);
	if (hit < lastMilestone) lastMilestone = hit;
	if (fx && hit > lastMilestone) {
		lastMilestone = hit;
		burst($("pStage"), hit + " in a row!" + (hit <= 50 ? " ×" + x : ""));
		mouse.mood("cheer");
		mouse.say(cheer(hit), 2200);
		if (hit >= 25) {
			lion.mood("cheer");
			lion.say(pickLine(["ROAR-some!", "Mighty!", "Wonderful!"]), 2200);
		}
	}
	if (fx && s.miss > shownMiss) mouse.mood("wobble", 500);
	shownMiss = s.miss;
	shownPts = s.points;
}

function hint(): void {
	if (phase !== "live" || tracker.done) return;
	const k = tracker.cur;
	hinted[k] = true;
	if (k + 1 < script.length) hinted[k + 1] = true;
	lastProgress = Date.now();
	paint();
	follow();
	lion.mood("lean", 3000);
	lion.say("Psst… “" + display.slice(k, k + 2).join(" ") + "…”", 3200);
}

function onText(text: string, final: boolean): void {
	if (phase !== "live") return;
	if (tracker.heard(text, final)) lastProgress = Date.now();
	const tail = String(text || "")
		.trim()
		.split(/\s+/)
		.slice(-7)
		.join(" ");
	if (tail) setStat("Heard: …" + tail);
	paint();
	follow();
	updateScore(true);
	if (tracker.done && !finishTimer) finishTimer = window.setTimeout(() => finish(true), 1200);
	else if (!tracker.done && finishTimer) {
		// a later transcript took back the last words: not finished after all
		clearTimeout(finishTimer);
		finishTimer = 0;
	}
}

function resetRun(): void {
	tracker = new Tracker(script);
	hinted = [];
	painted = [];
	shownPts = shownMiss = lastMilestone = 0;
	clearTimeout(finishTimer);
	finishTimer = 0;
	clearTimeout(resultTimer);
	paint();
	updateScore(false);
	$("pScroll").scrollTop = 0;
}

function begin(): void {
	phase = "live";
	lastProgress = Date.now();
	keepAwake(true);
	setGo();
	paint();
	setStat("Listening… start speaking");
	lion.hush();
	mouse.say(pickLine(["Go on, you can do it!", "I'm listening!", "Ready? Go!"]), 2000);
	clearInterval(hintTimer);
	hintTimer = window.setInterval(() => {
		// give her longer before the very first word
		const wait = tracker.cur === 0 ? STUCK_MS * 2 : STUCK_MS;
		if (phase === "live" && !tracker.done && Date.now() - lastProgress > wait) hint();
	}, 500);
}

function start(): void {
	resetRun();
	phase = "starting";
	setGo();
	listener = new Listener(handlers); // fresh session each run
	void listener.start();
}

function stopListening(): void {
	listener.stop();
	clearInterval(hintTimer);
	keepAwake(false);
	$("pMic").style.transform = "";
}

function finish(reachedEnd: boolean): void {
	if (phase !== "live" && phase !== "starting") return;
	const wasLive = phase === "live";
	stopListening();
	clearTimeout(finishTimer);
	finishTimer = 0;
	clearTimeout(resultTimer);
	const cur = tracker.cur;
	const counts = reachedEnd || cur >= script.length * FINISH_AT;
	if (!wasLive || (!counts && cur < 8)) {
		phase = "idle";
		setGo();
		paint();
		setStat("");
		return;
	}
	phase = "over";
	setGo();
	paint();
	setStat("");
	const s = score(tracker.marks, hinted, cur, step, counts);
	const practise = missedGroups(tracker.marks, counts ? script.length : cur)
		.slice(0, 10)
		.map((g) => {
			const a = g[0],
				z = g[g.length - 1];
			return (
				"…" +
				esc(display.slice(Math.max(0, a - 2), a).join(" ")) +
				" <b>" +
				esc(display.slice(a, z + 1).join(" ")) +
				"</b> " +
				esc(display.slice(z + 1, z + 3).join(" ")) +
				"…"
			);
		});
	let outcome = null;
	if (counts) {
		outcome = recordRun(progress, {
			levelId: level.id,
			step,
			points: s.points,
			stars: s.stars,
			pct: s.pct,
			bestStreak: s.bestStreak,
			hints: s.hints,
		});
		save();
		lion.mood("party", 2600);
		mouse.mood("party", 2600);
		lion.say(s.stars >= 2 ? "Hooray!" : "Well done!", 2600);
		confetti($("pStage"), 20);
	}
	resultTimer = window.setTimeout(
		() => showResult({ index, step, score: s, outcome, practise }),
		counts ? 900 : 0,
	);
}

export function initPlay(): void {
	lion = new Buddy($("pLion"), LION_SVG);
	mouse = new Buddy($("pMouse"), MOUSE_SVG);
	handlers = {
		onReady: begin,
		onText,
		onLevel: (v) => {
			$("pMic").style.transform = "scale(" + (1 + v).toFixed(2) + ")";
		},
		onStatus: setStat,
		onEnd: (msg) => {
			if (phase === "live" && tracker.cur >= 8) {
				finish(false);
				setStat(msg);
			} else {
				phase = "idle";
				setGo();
				paint();
				setStat(msg + " Tap Start to try again.");
			}
			clearInterval(hintTimer);
			keepAwake(false);
			$("pMic").style.transform = "";
		},
	};
	listener = new Listener(handlers);
	goBtn().onclick = () => {
		if (phase === "live" || phase === "starting") finish(false);
		else start();
	};
	$("pHint").onclick = hint;
	// iOS takes the mic away when the app goes to the background, so end the run cleanly
	document.addEventListener("visibilitychange", () => {
		if (!document.hidden || (phase !== "live" && phase !== "starting")) return;
		finish(false);
		if ((phase as Phase) === "idle")
			setStat("Stopped while the app was hidden. Tap Start to try again.");
	});
	$("pBack").onclick = () => {
		leavePlay();
		go.levelSheet(index);
	};
	$("pSmaller").onclick = () => resize(-4);
	$("pBigger").onclick = () => resize(4);
	// tap a line to peek at its hidden words; while listening, peeked words count as hints
	$("pText").addEventListener("click", (e) => {
		const p = (e.target as HTMLElement).closest(".p");
		if (!p || step === 0) return;
		if (phase === "live") {
			Array.prototype.forEach.call(p.querySelectorAll(".w"), (w: HTMLElement) => {
				const k = Number(w.getAttribute("data-k"));
				if (k >= tracker.cur) hinted[k] = true;
			});
			lastProgress = Date.now();
			paint();
			return;
		}
		p.classList.add("peek");
		setTimeout(() => p.classList.remove("peek"), 1500);
	});
	// a test hook to drive the game without a microphone
	(window as unknown as { __lm: unknown }).__lm = {
		fake: () => {
			resetRun();
			begin();
		},
		heard: onText,
		state: () => ({ phase, cur: tracker.cur, N: script.length, score: current() }),
		stop: () => finish(false),
	};
}

function resize(d: number): void {
	const st = progress.settings;
	st.size = Math.max(24, Math.min(72, st.size + d));
	document.documentElement.style.setProperty("--fs", st.size + "px");
	save();
	follow();
}

export function leavePlay(): void {
	if (phase === "live" || phase === "starting") stopListening();
	clearTimeout(finishTimer);
	finishTimer = 0;
	clearTimeout(resultTimer);
	phase = "idle";
	setStat("");
	lion.reset();
	mouse.reset();
}

export function openPlay(i: number, s: number): void {
	index = i;
	step = s;
	level = ALL_LEVELS[i];
	script = scriptWords(level.lines);
	display = [];
	for (const l of level.lines)
		for (const t of tokenizeLine(l.text)) if (t.word) display.push(t.word);
	const text = $("pText");
	text.innerHTML = renderLines(level.lines, step);
	text.classList.toggle("cues", progress.settings.cues);
	wordEls = Array.prototype.slice.call(text.querySelectorAll(".w"));
	$("pTitle").textContent = level.icon + " " + level.title;
	const best = steps(progress, level.id)[step].best;
	$("pStep").textContent =
		STEP_ICONS[step] +
		" " +
		STEP_NAMES[step] +
		" · ×" +
		STEP_X[step] +
		" points" +
		(best ? " · best " + fmt(best) : "");
	phase = "idle";
	show("play");
	resetRun();
	setGo();
	setStat("");
	lion.reset();
	mouse.reset();
	lion.say(
		step === 0
			? "Tap Start, then read it out loud!"
			: step === 3
				? "From memory! Tap a line if you need a peek."
				: "Tap Start and say your lines!",
		4000,
	);
}
