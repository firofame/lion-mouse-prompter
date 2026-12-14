// Keeps the screen on while she recites or the prompter scrolls, where the browser
// supports it (Safari 16.4+, Chrome). Older iPads just ignore it.

interface Sentinel {
	release(): Promise<void>;
}
type WakeNav = Navigator & { wakeLock?: { request(type: "screen"): Promise<Sentinel> } };

let lock: Sentinel | null = null;
let wanted = false;
let pending = false; // a request is in flight: don't start a second one

function acquire(): void {
	const wl = (navigator as WakeNav).wakeLock;
	if (!wl || lock || pending || document.hidden) return;
	pending = true;
	wl.request("screen").then(
		(s) => {
			pending = false;
			if (wanted && !lock) lock = s;
			else void s.release().catch(() => {});
		},
		() => {
			pending = false;
		},
	);
}

export function keepAwake(on: boolean): void {
	wanted = on;
	if (on) acquire();
	else if (lock) {
		const s = lock;
		lock = null;
		void s.release().catch(() => {});
	}
}

// the browser drops the lock when the page is hidden; take it again on return
document.addEventListener("visibilitychange", () => {
	if (document.hidden) lock = null;
	else if (wanted) acquire();
});
