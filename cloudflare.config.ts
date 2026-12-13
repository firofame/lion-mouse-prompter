import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "lion-mouse-prompter",
		compatibilityDate: "2026-11-27",
		entrypoint,
		env: {
			// The gemini-gateway Worker holds the shared Gemini keys (Secrets Store) and
			// switches key when one runs out of quota. Dev calls the deployed gateway.
			GEMINI: bindings.worker({
				worker: "gemini-gateway",
				exportName: "Gemini",
				dev: { remote: true },
			}),
		},
	},
});
