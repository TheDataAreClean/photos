// Route caching for public pages: Cloudflare keeps them for signed-out visitors only.

/**
 * How long Cloudflare keeps a public page for signed-out visitors: an hour,
 * then served while a fresh copy renders for a day more. Publishing or editing
 * in the admin purges the affected pages by tag (EmDash does this through the
 * route cache), so a change shows at once. Editors are never served from it.
 */
export const VISITOR_CACHE = { maxAge: 3600, swr: 86400 };

type RouteCache = { enabled: boolean; set(input: unknown): void } | undefined;

/** Cache a public response at Cloudflare for visitors only, tagged with the content it shows. */
export function cacheForVisitors(cache: RouteCache, user: unknown, hints: unknown[]): void {
	if (!cache?.enabled) return;
	if (user) return cache.set(false);
	for (const hint of hints) cache.set(hint);
	cache.set(VISITOR_CACHE);
}

/**
 * Whether a render should skip the per-isolate gallery cache below: always
 * for editors, and whenever Cloudflare caches the result, so a page rendered
 * just after a purge never keeps 30-second-old content for an hour.
 */
export const freshGallery = (cache: RouteCache, user: unknown): boolean => !!user || !!cache?.enabled;
