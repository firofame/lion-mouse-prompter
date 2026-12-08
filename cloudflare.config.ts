import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "lion-mouse-prompter",
		compatibilityDate: "2026-11-27",
		entrypoint,
		env: {
			GEMINI_KEY: bindings.secret(),
		},
	},
});
