export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
	document.getElementById(id) as T;

export const esc = (s: string) =>
	s.replace(
		/[&<>"]/g,
		(c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string,
	);

export function starsHtml(n: number, cls = "stars"): string {
	let s = '<span class="' + cls + '" aria-label="' + n + ' of 3 stars">';
	for (let i = 0; i < 3; i++) s += '<i class="' + (i < n ? "on" : "") + '">★</i>';
	return s + "</span>";
}

/** Restart a CSS animation class on an element. */
export function replay(el: Element, cls: string): void {
	el.classList.remove(cls);
	void (el as HTMLElement).offsetWidth;
	el.classList.add(cls);
}

const screens = ["map", "play", "practice", "basket"];
export function show(screen: string): void {
	for (const s of screens) $(s).hidden = s !== screen;
	window.scrollTo(0, 0);
}

export function fmt(n: number): string {
	return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
