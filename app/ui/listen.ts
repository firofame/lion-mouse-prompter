// Gemini Live listening: the Worker hands out a one-use token, the browser streams
// 16 kHz mic audio over a WebSocket and gets back transcripts of what she said.

const WS_URL =
	"wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=";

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

function b64(i16: Int16Array): string {
	const bytes = new Uint8Array(i16.buffer);
	let bin = "";
	for (let i = 0; i < bytes.length; i += 0x8000)
		bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000) as unknown as number[]);
	return btoa(bin);
}

export class Listener {
	private ws: WebSocket | null = null;
	private ctx: AudioContext | null = null;
	private stream: MediaStream | null = null;
	private proc: ScriptProcessorNode | null = null;
	active = false;
	/** Bumped on every start and stop, so a stopped attempt that is still awaiting can't carry on. */
	private gen = 0;

	constructor(private h: ListenHandlers) {}

	/** Call straight from a tap so iOS lets the audio start. */
	async start(): Promise<void> {
		const g = ++this.gen;
		const current = () => this.active && g === this.gen;
		this.active = true;
		this.h.onStatus("Getting the microphone ready…");
		try {
			const AC =
				window.AudioContext ||
				(window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
			this.ctx = new AC();
			if (this.ctx.resume) void this.ctx.resume();
			if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia)
				throw new Error("This browser cannot use the microphone here.");
			const stream = await navigator.mediaDevices.getUserMedia({
				audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 },
			});
			// stopped (and maybe restarted) while waiting: release only this attempt's mic
			if (!current()) return stream.getTracks().forEach((t) => t.stop());
			this.stream = stream;
			this.h.onStatus("Connecting…");
			const r = await fetch("/token", { method: "POST" });
			const j = (await r.json().catch(() => ({}))) as {
				token?: string;
				model?: string;
				error?: string;
			};
			if (!r.ok || !j.token)
				throw new Error(j.error || "Could not get a session (" + r.status + ")");
			if (!current()) return; // stop() already released this attempt
			const ws = (this.ws = new WebSocket(WS_URL + encodeURIComponent(j.token)));
			ws.binaryType = "arraybuffer";
			// every socket callback checks it still belongs to the current start
			ws.onopen = () =>
				current() &&
				ws.send(
					JSON.stringify({
						setup: {
							model: j.model,
							generationConfig: { responseModalities: ["TEXT"] },
							inputAudioTranscription: { languageCodes: ["en-IN"] },
						},
					}),
				);
			ws.onmessage = (e) => {
				if (!current()) return;
				let d: {
					setupComplete?: unknown;
					serverContent?: {
						interimInputTranscription?: { text: string };
						inputTranscription?: { text: string };
					};
				};
				try {
					d = JSON.parse(
						typeof e.data === "string" ? e.data : new TextDecoder().decode(e.data as ArrayBuffer),
					);
				} catch {
					return;
				}
				if (d.setupComplete) {
					this.startAudio();
					this.h.onReady();
					return;
				}
				const s = d.serverContent;
				if (!s) return;
				if (s.interimInputTranscription) this.h.onText(s.interimInputTranscription.text, false);
				if (s.inputTranscription) this.h.onText(s.inputTranscription.text, true);
			};
			ws.onerror = () => {};
			ws.onclose = (e) => {
				if (current())
					this.fail("Connection ended" + (e.reason ? ": " + e.reason : " (" + e.code + ")") + ".");
			};
		} catch (err) {
			if (!current()) return; // a stale attempt must not end the new session
			const e = err as { name?: string; message?: string };
			this.fail(
				e && e.name === "NotAllowedError"
					? "Microphone blocked. Allow it in Settings › Safari › Microphone, then try again."
					: "Could not start: " + ((e && e.message) || String(err)),
			);
		}
	}

	stop(): void {
		this.gen++;
		this.active = false;
		this.cleanup();
	}

	private fail(msg: string): void {
		if (!this.active) return;
		this.active = false;
		this.cleanup();
		this.h.onEnd(msg);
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
		const ratio = ctx.sampleRate / 16000;
		let acc = 0,
			sum = 0,
			cnt = 0,
			out: number[] = [];
		proc.onaudioprocess = (e) => {
			const inp = e.inputBuffer.getChannelData(0);
			let peak = 0;
			for (let i = 0; i < inp.length; i++) {
				const v = inp[i];
				sum += v;
				cnt++;
				acc += 1;
				if (v > peak) peak = v;
				if (acc >= ratio) {
					acc -= ratio;
					out.push(sum / cnt);
					sum = 0;
					cnt = 0;
				}
			}
			this.h.onLevel(Math.min(1, peak * 4));
			const ws = this.ws;
			if (out.length >= 1600 && ws && ws.readyState === 1) {
				const i16 = new Int16Array(out.length);
				for (let i = 0; i < out.length; i++) {
					const s = Math.max(-1, Math.min(1, out[i]));
					i16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
				}
				out = [];
				ws.send(
					JSON.stringify({
						realtimeInput: { audio: { data: b64(i16), mimeType: "audio/pcm;rate=16000" } },
					}),
				);
			}
		};
	}

	private cleanup(): void {
		try {
			if (this.proc) {
				this.proc.onaudioprocess = null;
				this.proc.disconnect();
			}
		} catch {}
		try {
			if (this.stream) this.stream.getTracks().forEach((t) => t.stop());
		} catch {}
		try {
			if (this.ctx && this.ctx.close) void this.ctx.close();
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
