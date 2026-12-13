import { env } from "cloudflare:workers";

// Hands the page a short-lived, single-use Gemini Live token locked to the
// transcription model, so the real API key never reaches the browser.
const MODEL = "models/gemini-3.5-transcribe-live";
const recent = new Map<string, number[]>(); // per-isolate throttle: 20 tokens / 10 min / IP

function allowed(ip: string): boolean {
	const now = Date.now();
	const hits = (recent.get(ip) ?? []).filter((t) => now - t < 600_000);
	if (hits.length >= 20) return false;
	hits.push(now);
	recent.set(ip, hits);
	return true;
}

export default {
	async fetch(req): Promise<Response> {
		const url = new URL(req.url);
		if (url.pathname !== "/token") return new Response("Not found", { status: 404 });
		if (req.method !== "POST") return new Response("Use POST", { status: 405 });
		const origin = req.headers.get("Origin");
		if (origin && origin !== url.origin) return new Response("Forbidden", { status: 403 });
		if (!allowed(req.headers.get("CF-Connecting-IP") ?? "?"))
			return Response.json(
				{ error: "Too many sessions, try again in a few minutes" },
				{ status: 429 },
			);

		const now = Date.now();
		// Through the gemini-gateway service binding, which adds the API key.
		const res: Response = await env.GEMINI.fetch(
			"https://generativelanguage.googleapis.com/v1beta/auth_tokens",
			{
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					uses: 1,
					expireTime: new Date(now + 15 * 60_000).toISOString(),
					newSessionExpireTime: new Date(now + 60_000).toISOString(),
					bidiGenerateContentSetup: {
						model: MODEL,
						generationConfig: { responseModalities: ["TEXT"] },
						inputAudioTranscription: { languageCodes: ["en-IN"] },
					},
				}),
			},
		);
		if (!res.ok) return Response.json({ error: `Gemini said ${res.status}` }, { status: 502 });
		const { name } = (await res.json()) as { name: string };
		return Response.json(
			{ token: name, model: MODEL },
			{ headers: { "Cache-Control": "no-store" } },
		);
	},
} satisfies ExportedHandler<Env>;
