import type { APIRoute } from "astro";

import { cacheForVisitors, CHUNK_SIZE, freshGallery, loadGallery } from "../../lib/gallery";

// /data/photos-N.json: the infinite-scroll chunks gallery.js fetches.
export const GET: APIRoute = async ({ params, cache, locals }) => {
	const match = /^photos-(\d+)$/.exec(params.chunk ?? "");
	const n = match ? Number(match[1]) : 0;
	const { photos, cacheHints } = await loadGallery({ fresh: freshGallery(cache, locals.user) });
	const chunk = photos.slice((n - 1) * CHUNK_SIZE, n * CHUNK_SIZE);
	if (n < 1 || chunk.length === 0) return new Response("Not found", { status: 404 });
	cacheForVisitors(cache, locals.user, cacheHints);
	return new Response(JSON.stringify(chunk), {
		headers: { "Content-Type": "application/json; charset=utf-8" },
	});
};
