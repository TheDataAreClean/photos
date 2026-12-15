import cloudflare from "@astrojs/cloudflare";
import { cacheCloudflare } from "@astrojs/cloudflare/cache";
import react from "@astrojs/react";
import { d1, r2 } from "@emdash-cms/cloudflare";
import { defineConfig } from "astro/config";
import emdash from "emdash/astro";
import { memoriesPlugin } from "memories-plugin";

// Cloudflare Workers + D1 + R2. `npm run dev` runs the same bindings locally
// (state in .wrangler/), so local and deployed behave alike.
export default defineConfig({
	output: "server",
	adapter: cloudflare(),
	// Route caching through the Workers cache (wrangler.jsonc "cache"). EmDash
	// purges the affected tags when content is published or edited.
	cache: { provider: cacheCloudflare() },
	server: { port: 4321 },
	// The admin lives under /_emdash; /admin is the address people try first.
	redirects: { "/admin": "/_emdash/admin" },
	integrations: [
		react(),
		emdash({
			database: d1({ binding: "DB", session: "auto" }),
			storage: r2({ binding: "MEDIA" }),
			plugins: [memoriesPlugin()],
			// English-only admin: the other ~30 translations are ~2 MB of the
			// Worker, which would put it over the Workers Free 3 MB limit.
			admin: {
				locales: ["en"],
				// Features this gallery doesn't use; the pages stay reachable by URL.
				hiddenNavItems: ["calendar", "media", "comments", "menus", "redirects", "widgets", "sections", "bylines", "import"],
			},
		}),
	],
	devToolbar: { enabled: false },
});
