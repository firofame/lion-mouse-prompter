// The Treasure Basket: collected stickers and lifetime stats.
import { ALL_LEVELS } from "../story.ts";
import { STICKERS, totalBest, totalStars } from "../game/progress.ts";
import { progress } from "../state.ts";
import { $, esc, fmt, show } from "./dom.ts";
import { go } from "./nav.ts";

export function initBasket(): void {
	$("bBack").onclick = () => go.map();
}

export function openBasket(): void {
	const got = progress.stickers;
	const stat = (n: string, v: string) => '<div class="stat"><b>' + v + "</b>" + n + "</div>";
	$("bStats").innerHTML =
		stat("stars", totalStars(progress) + "/" + ALL_LEVELS.length * 12) +
		stat("best points", fmt(totalBest(progress))) +
		stat("longest streak", String(progress.bestStreak)) +
		stat("practice scrolls", String(progress.runs));
	$("bGrid").innerHTML = STICKERS.map((s) => {
		const have = got.indexOf(s.id) >= 0;
		return (
			'<div class="sticker-card' +
			(have ? " have" : "") +
			'"><span class="sticker">' +
			(have ? s.icon : "?") +
			"</span><b>" +
			esc(have ? s.name : "???") +
			"</b><small>" +
			esc(s.how) +
			"</small></div>"
		);
	}).join("");
	$("bCount").textContent = got.length + " of " + STICKERS.length + " collected";
	show("basket");
}
