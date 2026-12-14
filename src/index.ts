import { env } from "cloudflare:workers";
import { handle, Throttle } from "./token.ts";

const throttle = new Throttle();

export default {
	async fetch(req): Promise<Response> {
		// The rate-limit binding is shared across isolates; the in-memory throttle is a fallback.
		return handle(req, env.GEMINI, throttle, Date.now(), env.TOKEN_LIMITER);
	},
} satisfies ExportedHandler<Env>;
