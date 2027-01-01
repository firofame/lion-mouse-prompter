// Gemini Live listening: the Worker hands out a one-use token, the browser streams
// 16 kHz mic audio over a WebSocket and gets back transcripts of what she said.
import { base64, closeMessage, Downsampler, parseServer, RATE, startError } from "../game/audio.ts";

const WS_URL =
	"wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=";

/** How long the token request and the Live setup may each take before we give up. */
const TIMEOUT_MS = 12_000;
/** Send audio in 100 ms chunks. */
const CHUNK = RATE / 10;

export interface ListenHandlers {
	/** Mic and connection are ready: start talking. */
	onReady(): void;
	onText(text: string, final: boolean): void;
	/** Mic loudness 0–1, for the pulsing mic button. */
	onLevel(v: number): void;
	onStatus(msg: string): void;
	/** Listening stopped by itself (error or connection closed). */
	onEnd(msg: string): void;
}

const online = () => navigator.onLine !== false;

function timeoutError(): Error {
	const e = new Error("timed out");
	e.name = "TimeoutError";
	return e;
}

/** One listening session. Make a new one for each run, so a stopped session can never touch the next. */
export class Listener {
	private ws: WebSocket | null = null;
	private ctx: AudioContext | null = null;
	private stream: MediaStream | null = null;
	private proc: ScriptProcessorNode | null = null;
	private setupTimer = 0;
	private ready = false;
	active = false;

	constructor(private h: ListenHandlers) {}

	/** Call straight from a tap so iOS lets the audio start. */
	async start(): Promise<void> {
		this.active = true;
		this.h.onStatus("Getting the microphone ready…");
		try {
			const AC =
				window.AudioContext ||
				(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			const ctx = (this.ctx = new AC());
			if (ctx.resume) void ctx.resume();
			// iOS suspends the audio for calls, Siri or the lock screen: wake it up again
			ctx.onstatechange = () => {
				if (this.active && ctx.state !== "running" && ctx.state !== "closed" && ctx.resume)
					ctx.resume().catch(() => {});
			};
			if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
				throw new Error("This browser cannot use the microphone here.");
			const stream = await navigator.mediaDevices.getUserMedia({
				audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
			});
			this.stream = stream;
			if (!this.active) return this.cleanup();
			for (const t of stream.getAudioTracks())
				t.onended = () => this.fail("The microphone stopped.");
			this.h.onStatus("Connecting…");
			const j = await this.fetchToken();
			if (!this.active) return this.cleanup();
			this.connect(j.token, j.model);
		} catch (err) {
			this.fail(startError(err, online()));
		}
	}

	stop(): void {
		this.active = false;
		this.cleanup();
	}

	private async fetchToken(): Promise<{ token: string; model?: string }> {
		const ctrl = typeof AbortController === "function" ? new AbortController() : null;
		let timedOut = false;
		const timer = window.setTimeout(() => {
			timedOut = true;
			if (ctrl) ctrl.abort();
		}, TIMEOUT_MS);
		try {
			const r = await fetch("/token", { method: "POST", signal: ctrl ? ctrl.signal : undefined });
			const j = (await r.json().catch(() => ({}))) as {
				token?: string;
				model?: string;
				error?: string;
			};
			if (timedOut) throw timeoutError();
			if (!r.ok || !j.token)
				throw new Error(j.error || "Could not get a session (" + r.status + ")");
			return { token: j.token, model: j.model };
		} catch (err) {
			throw timedOut ? timeoutError() : err;
		} finally {
			clearTimeout(timer);
		}
	}

	private connect(token: string, model: string | undefined): void {
		const ws = (this.ws = new WebSocket(WS_URL + encodeURIComponent(token)));
		ws.binaryType = "arraybuffer";
		this.setupTimer = window.setTimeout(() => {
			if (!this.ready) this.fail(startError(timeoutError(), online()));
		}, TIMEOUT_MS);
		ws.onopen = () =>
			ws.send(
				JSON.stringify({
					setup: {
						model,
						generationConfig: { responseModalities: ["TEXT"] },
						inputAudioTranscription: { languageCodes: ["en-IN"] },
					},
				}),
			);
		ws.onmessage = (e) => {
			if (!this.active || this.ws !== ws) return;
			const raw =
				typeof e.data === "string" ? e.data : new TextDecoder().decode(e.data as ArrayBuffer);
			for (const ev of parseServer(raw)) {
				if (!this.active) return;
				if (ev.kind === "ready") {
					if (this.ready) continue;
					this.ready = true;
					clearTimeout(this.setupTimer);
					try {
						this.startAudio();
					} catch (err) {
						this.fail(startError(err, online()));
						return;
					}
					this.h.onReady();
				} else if (ev.kind === "text") this.h.onText(ev.text, ev.final);
				else if (ev.kind === "error") this.fail("Listening stopped: " + ev.message);
			}
		};
		ws.onerror = () => {};
		ws.onclose = (e) => this.fail(closeMessage(e.code, e.reason, online()));
	}

	private fail(msg: string): void {
		if (!this.active) return;
		this.active = false;
		this.cleanup();
		this.h.onEnd(msg);
	}

	private send(i16: Int16Array): void {
		const ws = this.ws;
		if (ws && ws.readyState === 1)
			ws.send(
				JSON.stringify({
					realtimeInput: {
						audio: { data: base64(i16), mimeType: "audio/pcm;rate=" + RATE },
					},
				}),
			);
	}

	private startAudio(): void {
		const ctx = this.ctx,
			stream = this.stream;
		if (!ctx || !stream) return;
		const src = ctx.createMediaStreamSource(stream);
		const proc = (this.proc = ctx.createScriptProcessor(4096, 1, 1));
		const mute = ctx.createGain();
		mute.gain.value = 0;
		src.connect(proc);
		proc.connect(mute);
		mute.connect(ctx.destination);
		// half a second of silence first, so the voice detection is awake before her first word
		this.send(new Int16Array(RATE / 2));
		const ds = new Downsampler(ctx.sampleRate);
		proc.onaudioprocess = (e) => {
			this.h.onLevel(Math.min(1, ds.push(e.inputBuffer.getChannelData(0)) * 4));
			if (ds.pending >= CHUNK) this.send(ds.take());
		};
	}

	private cleanup(): void {
		clearTimeout(this.setupTimer);
		try {
			if (this.proc) {
				this.proc.onaudioprocess = null;
				this.proc.disconnect();
			}
		} catch {}
		try {
			if (this.stream)
				this.stream.getTracks().forEach((t) => {
					t.onended = null;
					t.stop();
				});
		} catch {}
		try {
			if (this.ctx) {
				this.ctx.onstatechange = null;
				if (this.ctx.close) void this.ctx.close().catch(() => {});
			}
		} catch {}
		try {
			const ws = this.ws;
			if (ws) {
				ws.onopen = ws.onmessage = ws.onclose = null;
				if (ws.readyState === 1)
					ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
				ws.close();
			}
		} catch {}
		this.ws = this.ctx = this.stream = this.proc = null;
	}
}
