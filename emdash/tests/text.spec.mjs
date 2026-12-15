import assert from "node:assert/strict";
import { test } from "node:test";

import { captionBlocks, isCameraName, parseTags, photoSlug, slugify, titleFrom, titleHint } from "../plugins/memories/src/text.ts";

test("slugify drops accents and punctuation", () => {
	assert.equal(slugify("Café  Déjà-vu!"), "cafe-deja-vu");
	assert.equal(slugify("---"), "");
});

test("titleFrom makes a readable title from a file name", () => {
	assert.equal(titleFrom("IMG_1234-edit.jpg"), "IMG 1234 edit");
	assert.equal(titleFrom("sunset.final.JPG"), "sunset.final");
});

test("photoSlug is date-title when the date is known", () => {
	assert.equal(photoSlug("Blue hour", "2026-03-21T10:00:00.000Z"), "2026-03-21-blue-hour");
	assert.equal(photoSlug("Blue hour"), "blue-hour");
});

test("parseTags splits on commas and newlines, without repeats", () => {
	assert.deepEqual(parseTags("street, Night,\nstreet , ,night"), ["street", "Night"]);
	assert.deepEqual(parseTags("  "), []);
});

test("captionBlocks makes one paragraph per blank line, null when empty", () => {
	const blocks = captionBlocks("One\nstill one\n\nTwo");
	assert.equal(blocks?.length, 2);
	assert.equal(blocks?.[0].children[0].text, "One\nstill one");
	assert.equal(captionBlocks("   "), null);
});

test("camera file names are recognised, so they never become a title", () => {
	for (const n of ["DSCF4412.jpg", "IMG_1234.HEIC", "DSC_0012.jpg", "PXL_20260101_120000.jpg", "20260101_120000.jpg", "P1010101.JPG", "4412.jpg"])
		assert.equal(isCameraName(n), true, n);
	for (const n of ["monsoon-window.jpg", "Hampi 2025 sunset.jpg", "pic-of-cat.jpg"]) assert.equal(isCameraName(n), false, n);
});

test("titleHint gives a readable name, or nothing for a camera name", () => {
	assert.equal(titleHint("monsoon-window.jpg"), "monsoon window");
	assert.equal(titleHint("DSCF4412.jpg"), "");
});
