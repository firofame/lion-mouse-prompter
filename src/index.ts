import { env } from "cloudflare:workers";
import { handle, Throttle } from "./token.ts";

const throttle = new Throttle();

export default {
	async fetch(req): Promise<Response> {
		return handle(req, env.GEMINI, throttle);
	},
} satisfies ExportedHandler<Env>;
