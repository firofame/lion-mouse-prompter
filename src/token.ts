// POST /token: a short-lived, single-use Gemini Live token locked to the transcription
// model, so the real API key never reaches the browser. Kept free of Worker globals so
// it can be tested with a fake gateway.

export const MODEL = "models/gemini-transcribe-live-1";
/** Fallback per-IP throttle (per isolate) when no rate-limit binding: this many tokens per window. */
export const LIMIT = 20;
export const WINDOW_MS = 600_000;

type Gateway = { fetch(url: string, init: RequestInit): Promise<Response> };
/** A Workers rate-limit binding (shared across isolates and locations). */
export type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> };
/** The binding's period, in seconds: how long a refused caller waits at most. */
export const LIMITER_PERIOD_S = 60;

export class Throttle {
	private recent = new Map<string, number[]>();

	allow(ip: string, now: number): boolean {
		const hits = (this.recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
		if (hits.length >= LIMIT) {
			this.recent.set(ip, hits);
			return false;
		}
		hits.push(now);
		this.recent.set(ip, hits);
		// forget idle IPs now and then, so a long-lived isolate doesn't grow forever
		if (this.recent.size > 1000)
			for (const [k, v] of this.recent)
				if (!v.length || now - v[v.length - 1] >= WINDOW_MS) this.recent.delete(k);
		return true;
	}

	/** Seconds until `ip` gets a token again (when its oldest counted hit leaves the window). */
	retryAfter(ip: string, now: number): number {
		const hits = (this.recent.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
		if (hits.length < LIMIT) return 0;
		return Math.max(1, Math.ceil((hits[hits.length - LIMIT] + WINDOW_MS - now) / 1000));
	}
}

const noStore = { "Cache-Control": "no-store" };

export async function handle(
	req: Request,
	gemini: Gateway,
	throttle: Throttle,
	now = Date.now(),
	limiter?: Limiter,
): Promise<Response> {
	const url = new URL(req.url);
	if (url.pathname !== "/token") return new Response("Not found", { status: 404 });
	if (req.method !== "POST")
		return new Response("Use POST", { status: 405, headers: { Allow: "POST" } });
	const origin = req.headers.get("Origin");
	// Browsers always send Origin on POST; a missing one means a script, not the page.
	if (origin !== url.origin) return new Response("Forbidden", { status: 403 });
	const ip = req.headers.get("CF-Connecting-IP") ?? "?";
	let retryAfter: number;
	if (limiter) {
		try {
			retryAfter = (await limiter.limit({ key: ip })).success ? 0 : LIMITER_PERIOD_S;
		} catch {
			retryAfter = throttle.allow(ip, now) ? 0 : throttle.retryAfter(ip, now);
		}
	} else {
		retryAfter = throttle.allow(ip, now) ? 0 : throttle.retryAfter(ip, now);
	}
	if (retryAfter)
		return Response.json(
			{ error: "Too many sessions, try again in a few minutes" },
			{ status: 429, headers: { ...noStore, "Retry-After": String(retryAfter) } },
		);

	let res: Response;
	try {
		// Through the gemini-gateway service binding, which adds the API key.
		res = await gemini.fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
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
		});
	} catch {
		return Response.json(
			{ error: "The listening service is unreachable" },
			{ status: 502, headers: noStore },
		);
	}
	if (!res.ok)
		return Response.json({ error: `Gemini said ${res.status}` }, { status: 502, headers: noStore });
	const body = (await res.json().catch(() => null)) as { name?: unknown } | null;
	if (!body || typeof body.name !== "string" || !body.name)
		return Response.json({ error: "Gemini sent no token" }, { status: 502, headers: noStore });
	return Response.json({ token: body.name, model: MODEL }, { headers: noStore });
}
