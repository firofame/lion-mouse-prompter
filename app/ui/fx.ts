// Little celebration effects. Each one cleans itself up.

const reduced = () => {
	try {
		return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	} catch {
		return false;
	}
};

export function confetti(host: HTMLElement, count = 28): void {
	if (reduced()) return;
	const colors = ["#f6a823", "#ff9cc0", "#8fd16a", "#fdf6e3", "#7fd3ff"];
	const box = document.createElement("div");
	box.className = "confetti";
	let html = "";
	for (let i = 0; i < count; i++) {
		const x = Math.round(Math.random() * 100);
		const d = (0.9 + Math.random() * 0.9).toFixed(2);
		const delay = (Math.random() * 0.4).toFixed(2);
		const drift = Math.round(Math.random() * 120 - 60);
		const spin = Math.round(Math.random() * 720 - 360);
		html +=
			'<i style="left:' +
			x +
			"%;background:" +
			colors[i % colors.length] +
			";animation-duration:" +
			d +
			"s;animation-delay:" +
			delay +
			"s;--dx:" +
			drift +
			"px;--r:" +
			spin +
			'deg"></i>';
	}
	box.innerHTML = html;
	host.appendChild(box);
	setTimeout(() => box.remove(), 2400);
}

export function burst(host: HTMLElement, text: string, cls = "combo"): void {
	const old = host.querySelector("." + cls);
	if (old) old.remove();
	const el = document.createElement("div");
	el.className = cls;
	el.textContent = text;
	host.appendChild(el);
	setTimeout(() => el.remove(), 1500);
}
