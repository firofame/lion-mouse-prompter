import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

// The tests are plain unit tests: they don't need the Worker runtime, and starting it
// (with its remote gemini-gateway binding) kept the test run hanging for 10 s at exit.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env;
const testing = !!env?.VITEST;

export default defineConfig({
	plugins: testing ? [] : [cloudflare()],
	// the page must run on an iPad Air 2 (Safari / Chrome on iOS 15)
	build: { target: ["safari15", "ios15"], cssTarget: ["safari15", "ios15"] },
	fmt: { useTabs: true },
	lint: {
		options: { typeAware: true, typeCheck: true },
	},
});
