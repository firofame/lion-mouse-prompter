// Pure helpers for listen mode: mic audio to 16 kHz PCM, Gemini Live messages, and
// friendly words for the things that go wrong. No browser APIs here, so they can be tested.

export const RATE = 16000;

/**
 * Turns mic samples at any rate into 16 kHz samples by averaging each group of input
 * samples. Keeps its place between calls, so buffers can be fed one after another.
 */
export class Downsampler {
	private acc = 0;
	private sum = 0;
	private cnt = 0;
	private out: number[] = [];
	private readonly ratio: number;

	constructor(inputRate: number) {
		this.ratio = Math.max(1, inputRate / RATE);
	}

	/** Adds samples and returns their loudness (peak, 0–1). */
	push(input: ArrayLike<number>): number {
		let peak = 0;
		for (let i = 0; i < input.length; i++) {
			const v = input[i];
			this.sum += v;
			this.cnt++;
			this.acc += 1;
			const a = v < 0 ? -v : v;
			if (a > peak) peak = a;
			if (this.acc >= this.ratio) {
				this.acc -= this.ratio;
				this.out.push(this.sum / this.cnt);
				this.sum = 0;
				this.cnt = 0;
			}
		}
		return peak > 1 ? 1 : peak;
	}

	get pending(): number {
		return this.out.length;
	}

	/** Hands over the 16-bit samples collected so far and starts a new batch. */
	take(): Int16Array {
		const i16 = toInt16(this.out);
		this.out = [];
		return i16;
	}
}

export function toInt16(samples: ArrayLike<number>): Int16Array {
	const i16 = new Int16Array(samples.length);
	for (let i = 0; i < samples.length; i++) {
		const s = Math.max(-1, Math.min(1, samples[i]));
		i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
	}
	return i16;
}

export function base64(i16: Int16Array): string {
	const bytes = new Uint8Array(i16.buffer, i16.byteOffset, i16.byteLength);
	let bin = "";
	for (let i = 0; i < bytes.length; i += 0x8000)
		bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
	return btoa(bin);
}

export type ServerEvent =
	| { kind: "ready" }
	| { kind: "text"; text: string; final: boolean }
	| { kind: "error"; message: string };

interface ServerMessage {
	setupComplete?: unknown;
	error?: { message?: string };
	serverContent?: {
		interimInputTranscription?: { text?: string };
		inputTranscription?: { text?: string };
	};
}

/** Reads one Gemini Live message into the events listen mode cares about. Junk gives none. */
export function parseServer(raw: string): ServerEvent[] {
	let d: ServerMessage;
	try {
		d = JSON.parse(raw) as ServerMessage;
	} catch {
		return [];
	}
	if (!d || typeof d !== "object") return [];
	const out: ServerEvent[] = [];
	if (d.setupComplete) out.push({ kind: "ready" });
	if (d.error) out.push({ kind: "error", message: String(d.error.message || "Server error") });
	const s = d.serverContent;
	if (s) {
		const interim = s.interimInputTranscription;
		const fin = s.inputTranscription;
		if (interim && typeof interim.text === "string")
			out.push({ kind: "text", text: interim.text, final: false });
		if (fin && typeof fin.text === "string")
			out.push({ kind: "text", text: fin.text, final: true });
	}
	return out;
}

/** A child-friendly sentence for a failed start (mic refused, offline, server trouble…). */
export function startError(err: unknown, online = true): string {
	const e = (err || {}) as { name?: string; message?: string };
	switch (e.name) {
		case "NotAllowedError":
		case "SecurityError":
			return "Microphone blocked. Allow it in Settings › Safari › Microphone, then try again.";
		case "NotFoundError":
		case "OverconstrainedError":
			return "No microphone found. Plug one in or try another device.";
		case "NotReadableError":
		case "AbortError":
			return "The microphone is busy in another app. Close it and try again.";
		case "TimeoutError":
			return "The listening helper took too long to answer. Check the internet and try again.";
	}
	if (!online) return "No internet connection. Connect to Wi-Fi and try again.";
	if (e.name === "TypeError" && /fetch|network|load/i.test(e.message || ""))
		return "Could not reach the listening helper. Check the internet and try again.";
	return "Could not start: " + (e.message || String(err));
}

/** A sentence for a connection that closed while listening. */
export function closeMessage(code: number, reason: string, online = true): string {
	if (!online) return "The internet connection dropped.";
	if (reason) return "Connection ended: " + reason + ".";
	if (code === 1006) return "The connection dropped.";
	return "Connection ended (" + code + ").";
}
