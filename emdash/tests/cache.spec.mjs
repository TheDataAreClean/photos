import assert from "node:assert/strict";
import { test } from "node:test";

import { cacheForVisitors, freshGallery, VISITOR_CACHE } from "../src/lib/visitor-cache.ts";

const fake = (enabled = true) => {
	const calls = [];
	return { enabled, set: (x) => calls.push(x), calls };
};

test("visitors get the page's tags and the cache lifetime", () => {
	const c = fake();
	cacheForVisitors(c, undefined, [{ tags: ["photos"] }, { tags: ["series"] }]);
	assert.deepEqual(c.calls, [{ tags: ["photos"] }, { tags: ["series"] }, VISITOR_CACHE]);
});

test("a signed-in editor turns caching off for the response", () => {
	const c = fake();
	cacheForVisitors(c, { id: "u1" }, [{ tags: ["photos"] }]);
	assert.deepEqual(c.calls, [false]);
});

test("nothing happens when route caching isn't configured (dev)", () => {
	const c = fake(false);
	cacheForVisitors(c, undefined, [{ tags: ["photos"] }]);
	assert.deepEqual(c.calls, []);
	cacheForVisitors(undefined, undefined, []);
});

test("a cached render never reads the per-isolate gallery copy", () => {
	assert.equal(freshGallery(fake(true), undefined), true);
	assert.equal(freshGallery(fake(false), undefined), false);
	assert.equal(freshGallery(fake(false), { id: "u1" }), true);
});
