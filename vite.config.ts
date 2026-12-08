import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
	plugins: [cloudflare()],
	// the page must run on an iPad Air 2 (Safari / Chrome on iOS 15)
	build: { target: ["safari15", "ios15"], cssTarget: ["safari15", "ios15"] },
	fmt: { useTabs: true },
	lint: {
		options: { typeAware: true, typeCheck: true },
	},
});
