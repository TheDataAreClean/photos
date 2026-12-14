import assert from "node:assert/strict";
import { test } from "node:test";

import { SECURITY_HEADERS, secure } from "../src/lib/headers.ts";

test("secure adds every security header", () => {
	const res = secure(new Response("ok"));
	for (const k of Object.keys(SECURITY_HEADERS)) assert.ok(res.headers.get(k), k);
});

test("secure keeps a header the response already set", () => {
	const res = secure(new Response("ok", { headers: { "Referrer-Policy": "no-referrer" } }));
	assert.equal(res.headers.get("Referrer-Policy"), "no-referrer");
});

test("secure copies a response whose headers are immutable", () => {
	const res = Response.redirect("https://example.com/", 302);
	const out = secure(res);
	assert.equal(out.headers.get("X-Content-Type-Options"), "nosniff");
	assert.equal(out.status, 302);
});
