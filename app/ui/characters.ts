// The lion and the mouse: little SVG friends that react while she speaks.
// Animations use only transform and opacity so they stay smooth on an old iPad.

export const LION_SVG = `<svg viewBox="-26 -26 52 52" aria-hidden="true"><g class="mane">
<circle r="22" fill="#c96f12"/><g fill="#e08a1a"><circle cx="0" cy="-17" r="8"/><circle cx="14.5" cy="-9" r="8"/><circle cx="14.5" cy="9" r="8"/><circle cx="0" cy="17" r="8"/><circle cx="-14.5" cy="9" r="8"/><circle cx="-14.5" cy="-9" r="8"/></g></g>
<circle cx="-10" cy="-11" r="4" fill="#f6a823"/><circle cx="10" cy="-11" r="4" fill="#f6a823"/>
<circle r="14" fill="#f6a823"/><ellipse cy="5" rx="7" ry="5" fill="#ffd27a"/>
<g class="eyes"><circle cx="-5.5" cy="-3" r="2.2" fill="#2a1a00"/><circle cx="5.5" cy="-3" r="2.2" fill="#2a1a00"/></g>
<path d="M-3 2.5h6l-3 3z" fill="#2a1a00"/><path class="mouth" d="M-4.5 7.5q4.5 3.5 9 0" stroke="#2a1a00" stroke-width="1.7" fill="none" stroke-linecap="round"/>
</svg>`;

export const MOUSE_SVG = `<svg viewBox="-22 -24 44 44" aria-hidden="true">
<circle cx="-10" cy="-12" r="8.5" fill="#c7b8bf"/><circle cx="-10" cy="-12" r="4.8" fill="#ff9cc0"/>
<circle cx="10" cy="-12" r="8.5" fill="#c7b8bf"/><circle cx="10" cy="-12" r="4.8" fill="#ff9cc0"/>
<ellipse rx="14" ry="12.5" fill="#d9cdd2"/>
<g class="eyes"><circle cx="-5" cy="-2" r="2.2" fill="#1a1013"/><circle cx="5" cy="-2" r="2.2" fill="#1a1013"/></g>
<circle cy="4.5" r="2.6" fill="#ff6f9f"/><path d="M-3 8q3 2.5 6 0" stroke="#1a1013" stroke-width="1.5" fill="none" stroke-linecap="round"/>
<g stroke="#8a7d83" stroke-width=".8"><path d="M-4 4h-10M-4 6l-9 3M4 4h10M4 6l9 3"/></g>
</svg>`;

export type Mood = "cheer" | "lean" | "party" | "wobble" | "";

export class Buddy {
	private bubbleTimer = 0;
	private moodTimer = 0;
	readonly el: HTMLElement;
	private bubble: HTMLElement;

	constructor(el: HTMLElement, svg: string) {
		this.el = el;
		el.innerHTML = '<div class="bubble"></div><div class="body">' + svg + "</div>";
		this.bubble = el.firstChild as HTMLElement;
	}

	say(text: string, ms = 2600): void {
		clearTimeout(this.bubbleTimer);
		this.bubble.textContent = text;
		this.bubble.classList.add("show");
		if (ms > 0) this.bubbleTimer = window.setTimeout(() => this.hush(), ms);
	}

	hush(): void {
		clearTimeout(this.bubbleTimer);
		this.bubble.classList.remove("show");
	}

	mood(m: Mood, ms = 1400): void {
		clearTimeout(this.moodTimer);
		this.el.classList.remove("cheer", "lean", "party", "wobble");
		if (!m) return;
		void this.el.offsetWidth;
		this.el.classList.add(m);
		if (ms > 0) this.moodTimer = window.setTimeout(() => this.el.classList.remove(m), ms);
	}

	reset(): void {
		this.hush();
		this.mood("");
	}
}

const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export const CHEERS = {
	10: ["10 in a row!", "Squeak! Super!", "You're flying!"],
	25: ["ROAR-some!", "25! Amazing!", "Mighty like a lion!"],
	50: ["50!! WOW!", "Unstoppable!", "King of the jungle!"],
	100: ["100 words!!", "Legendary!"],
	200: ["200!!!", "The whole forest is cheering!"],
} as Record<number, string[]>;

export const cheer = (n: number) => pick(CHEERS[n] || ["Brilliant!"]);
export const pickLine = pick;
