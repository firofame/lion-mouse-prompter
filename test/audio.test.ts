import { describe, expect, it } from "vitest";
import {
	base64,
	closeMessage,
	Downsampler,
	parseServer,
	startError,
	toInt16,
} from "../app/game/audio.ts";

const err = (name: string, message = "") => Object.assign(new Error(message), { name });

describe("Downsampler", () => {
	it("averages 48 kHz down to 16 kHz across buffers", () => {
		const d = new Downsampler(48000);
		d.push([0.3, 0.3, 0.3, 0.6]);
		expect(d.pending).toBe(1);
		d.push([0.6, 0.6]);
		expect(d.pending).toBe(2);
		const out = d.take();
		expect(Array.from(out)).toEqual([Math.round(0.3 * 0x7fff - 0.5), Math.trunc(0.6 * 0x7fff)]);
		expect(d.pending).toBe(0);
	});
	it("keeps the right count for odd rates like 44.1 kHz", () => {
		const d = new Downsampler(44100);
		for (let i = 0; i < 10; i++) d.push(new Float32Array(4410));
		expect(Math.abs(d.pending - 16000)).toBeLessThanOrEqual(1);
	});
	it("passes 16 kHz (or lower) straight through", () => {
		const d = new Downsampler(16000);
		d.push([0.1, 0.2, 0.3]);
		expect(d.pending).toBe(3);
		const up = new Downsampler(8000);
		up.push([0.1, 0.2]);
		expect(up.pending).toBe(2);
	});
	it("reports loudness from negative swings too", () => {
		const d = new Downsampler(48000);
		expect(d.push([0.1, -0.5, 0.2])).toBe(0.5);
		expect(d.push([-3])).toBe(1);
	});
});

describe("toInt16 / base64", () => {
	it("clips and scales", () => {
		expect(Array.from(toInt16([-2, -1, 0, 1, 2]))).toEqual([-32768, -32768, 0, 32767, 32767]);
	});
	it("encodes little-endian PCM, respecting views into a bigger buffer", () => {
		expect(base64(new Int16Array([1, 256]))).toBe("AQAAAQ==");
		const view = new Int16Array(new Int16Array([9, 1, 256]).buffer, 2, 2);
		expect(base64(view)).toBe("AQAAAQ==");
		expect(atob(base64(new Int16Array(8000))).length).toBe(16000);
	});
});

describe("parseServer", () => {
	it("reads setup, interim and final transcripts", () => {
		expect(parseServer('{"setupComplete":{}}')).toEqual([{ kind: "ready" }]);
		expect(
			parseServer(
				JSON.stringify({
					serverContent: {
						interimInputTranscription: { text: "good morn" },
						inputTranscription: { text: "good morning" },
					},
				}),
			),
		).toEqual([
			{ kind: "text", text: "good morn", final: false },
			{ kind: "text", text: "good morning", final: true },
		]);
	});
	it("turns server errors into an error event", () => {
		expect(parseServer('{"error":{"message":"quota"}}')).toEqual([
			{ kind: "error", message: "quota" },
		]);
	});
	it("ignores junk and messages it doesn't need", () => {
		expect(parseServer("{nope")).toEqual([]);
		expect(parseServer("null")).toEqual([]);
		expect(parseServer('"hi"')).toEqual([]);
		expect(parseServer('{"usageMetadata":{}}')).toEqual([]);
		expect(parseServer('{"serverContent":{"inputTranscription":{}}}')).toEqual([]);
	});
});

describe("messages", () => {
	it("explains mic problems in plain words", () => {
		expect(startError(err("NotAllowedError"))).toMatch(/blocked/);
		expect(startError(err("NotFoundError"))).toMatch(/No microphone/);
		expect(startError(err("NotReadableError"))).toMatch(/busy/);
		expect(startError(err("TimeoutError"))).toMatch(/too long/);
	});
	it("explains network problems", () => {
		expect(startError(err("TypeError", "Load failed"), false)).toMatch(/No internet/);
		expect(startError(err("TypeError", "Failed to fetch"))).toMatch(/Could not reach/);
		expect(startError(new Error("Too many sessions"))).toBe("Could not start: Too many sessions");
		expect(startError("weird")).toBe("Could not start: weird");
	});
	it("says why the connection closed", () => {
		expect(closeMessage(1006, "")).toBe("The connection dropped.");
		expect(closeMessage(1008, "quota exceeded")).toBe("Connection ended: quota exceeded.");
		expect(closeMessage(1000, "")).toBe("Connection ended (1000).");
		expect(closeMessage(1000, "x", false)).toMatch(/internet/);
	});
});
