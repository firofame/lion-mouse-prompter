import { describe, expect, it } from "vitest";
import { handle, LIMIT, LIMITER_PERIOD_S, MODEL, Throttle, WINDOW_MS } from "../src/token.ts";

const ORIGIN = "https://lm.example";

function gateway(reply: () => Response | Promise<Response>) {
	const calls: { url: string; body: Record<string, unknown> }[] = [];
	return {
		calls,
		fetch: async (url: string, init: RequestInit) => {
			calls.push({ url, body: JSON.parse(init.body as string) as Record<string, unknown> });
			return reply();
		},
	};
}
const okGateway = () => gateway(() => Response.json({ name: "auth_tokens/abc" }));

const post = (headers: Record<string, string> = {}, path = "/token") =>
	new Request(ORIGIN + path, { method: "POST", headers: { Origin: ORIGIN, ...headers } });

describe("POST /token", () => {
	it("returns a one-use token for the transcription model", async () => {
		const g = okGateway();
		const res = await handle(post(), g, new Throttle(), 1_000_000);
		expect(res.status).toBe(200);
		expect(res.headers.get("Cache-Control")).toBe("no-store");
		expect(await res.json()).toEqual({ token: "auth_tokens/abc", model: MODEL });
		expect(g.calls[0].url).toMatch(/\/v1beta\/auth_tokens$/);
		expect(g.calls[0].body).toMatchObject({
			uses: 1,
			newSessionExpireTime: new Date(1_060_000).toISOString(),
			bidiGenerateContentSetup: { model: MODEL },
		});
	});
	it("only answers POST /token from its own page", async () => {
		const g = okGateway();
		const t = new Throttle();
		expect((await handle(post({}, "/other"), g, t)).status).toBe(404);
		const get = await handle(new Request(ORIGIN + "/token"), g, t);
		expect(get.status).toBe(405);
		expect(get.headers.get("Allow")).toBe("POST");
		expect((await handle(post({ Origin: "https://evil.example" }), g, t)).status).toBe(403);
		const noOrigin = new Request(ORIGIN + "/token", { method: "POST" });
		expect((await handle(noOrigin, g, t)).status).toBe(403);
		expect(g.calls.length).toBe(0);
	});
	it("throttles each IP, and lets it back in after the window", async () => {
		const g = okGateway();
		const t = new Throttle();
		const ip = { "CF-Connecting-IP": "1.2.3.4" };
		for (let i = 0; i < LIMIT; i++) expect((await handle(post(ip), g, t, 0)).status).toBe(200);
		const res = await handle(post(ip), g, t, 1);
		expect(res.status).toBe(429);
		expect(res.headers.get("Retry-After")).toBe(String(WINDOW_MS / 1000));
		expect((await handle(post({ "CF-Connecting-IP": "5.6.7.8" }), g, t, 1)).status).toBe(200);
		expect((await handle(post(ip), g, t, WINDOW_MS)).status).toBe(200);
	});
	it("uses the rate-limit binding, keyed by IP, when there is one", async () => {
		const g = okGateway();
		const t = new Throttle();
		const keys: string[] = [];
		let allow = true;
		const limiter = {
			limit: async ({ key }: { key: string }) => {
				keys.push(key);
				return { success: allow };
			},
		};
		const ip = { "CF-Connecting-IP": "1.2.3.4" };
		expect((await handle(post(ip), g, t, 0, limiter)).status).toBe(200);
		allow = false;
		const res = await handle(post(ip), g, t, 0, limiter);
		expect(res.status).toBe(429);
		expect(res.headers.get("Retry-After")).toBe(String(LIMITER_PERIOD_S));
		expect(keys).toEqual(["1.2.3.4", "1.2.3.4"]);
		expect(g.calls.length).toBe(1);
	});
	it("falls back to the in-memory throttle when the rate-limit binding throws", async () => {
		const g = okGateway();
		const t = new Throttle();
		const broken = {
			limit: async () => {
				throw new Error("limiter unavailable");
			},
		};
		const ip = { "CF-Connecting-IP": "9.9.9.9" };
		for (let i = 0; i < LIMIT; i++)
			expect((await handle(post(ip), g, t, 0, broken)).status).toBe(200);
		const res = await handle(post(ip), g, t, 1, broken);
		expect(res.status).toBe(429);
		expect(res.headers.get("Retry-After")).toBe(String(WINDOW_MS / 1000));
	});
	it("reports gateway trouble as 502 with a message", async () => {
		const t = new Throttle();
		for (const g of [
			gateway(() => new Response("quota", { status: 429 })),
			gateway(() => Response.json({})),
			gateway(() => new Response("not json")),
			gateway(() => Promise.reject(new Error("down"))),
		]) {
			const res = await handle(post(), g, t);
			expect(res.status).toBe(502);
			expect(((await res.json()) as { error: string }).error).toBeTruthy();
		}
	});
});

describe("Throttle", () => {
	it("forgets idle IPs once it holds many", () => {
		const t = new Throttle();
		for (let i = 0; i < 1001; i++) t.allow("ip" + i, 0);
		t.allow("late", WINDOW_MS + 1);
		const size = (t as unknown as { recent: Map<string, number[]> }).recent.size;
		expect(size).toBe(1);
	});
});
