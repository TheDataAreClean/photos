import assert from "node:assert/strict";
import { test } from "node:test";

import {
	cardFor,
	fit,
	FOLDER,
	PRINT_BORDER,
	hash,
	photoCardSignature,
	photoCardText,
	photoLayout,
	seriesCardSignature,
	seriesCardText,
	seriesLayout,
	shapeOf,
} from "../src/lib/card-layout.ts";

const photo = (extra = {}) => ({
	id: "2026-03-21-imitate",
	title: "Imitate",
	dateTaken: "2026-03-21T10:00:00Z",
	aspectRatio: 1.5,
	series: "wires",
	seriesTitle: "Wires",
	exif: { camera: "Fujifilm X-T50", aperture: "f/4", iso: 200 },
	url: { thumb: "/t.webp" },
	...extra,
});

test("shape comes from the aspect ratio", () => {
	assert.equal(shapeOf(1.5), "landscape");
	assert.equal(shapeOf(0.67), "portrait");
	assert.equal(shapeOf(1), "square");
	assert.equal(shapeOf(null), "landscape");
});

test("a photo always gets the same layout", () => {
	assert.deepEqual(photoLayout("a-slug", 1.5), photoLayout("a-slug", 1.5));
	assert.equal(hash("a"), hash("a"));
});

test("landscape: print on the right, text on the left, tilt 3 to 5 degrees", () => {
	for (const slug of ["a", "b", "c", "d", "e", "f"]) {
		const { prints, text } = photoLayout(slug, 1.5);
		assert.equal(prints[0].cx, 850);
		assert.equal(text.x, 60);
		assert.ok(Math.abs(prints[0].rot) >= 3 && Math.abs(prints[0].rot) <= 5, String(prints[0].rot));
	}
});

test("portrait goes on either side across slugs; square stays left", () => {
	const sides = new Set();
	for (let i = 0; i < 40; i++) sides.add(photoLayout(`p${i}`, 0.67).prints[0].cx);
	assert.deepEqual([...sides].sort(), [350, 850]);
	assert.equal(photoLayout("x", 1).prints[0].cx, 350);
	assert.equal(photoLayout("x", 1).text.x, 700);
});

test("the print keeps its aspect ratio and stays on the canvas, clear of the text", () => {
	for (const ar of [3, 1.5, 1, 0.67, 0.4]) {
		const { w, h } = fit(ar);
		assert.ok(Math.abs(w / h - ar) < 0.02, `${ar}: ${w}x${h}`);
		for (let i = 0; i < 30; i++) {
			const { prints, text } = photoLayout(`s${i}`, ar);
			const p = prints[0];
			const rad = (Math.abs(p.rot) * Math.PI) / 180;
			const ow = p.w + 2 * PRINT_BORDER;
			const oh = p.h + 2 * PRINT_BORDER;
			const bw = ow * Math.cos(rad) + oh * Math.sin(rad);
			const bh = oh * Math.cos(rad) + ow * Math.sin(rad);
			assert.ok(p.cx - bw / 2 >= 0 && p.cx + bw / 2 <= 1200, `x ${ar} ${i}`);
			assert.ok(p.cy - bh / 2 >= 0 && p.cy + bh / 2 <= 560, `y ${ar} ${i}`);
			const textRight = text.x + text.w;
			if (text.x < p.cx) assert.ok(p.cx - bw / 2 >= textRight, `overlap ${ar} ${i}`);
			else assert.ok(p.cx + bw / 2 <= text.x || p.cx < text.x, `overlap ${ar} ${i}`);
		}
	}
});

test("series: the folder, with up to three prints peeking out of it", () => {
	assert.equal(seriesLayout(12).prints.length, 3);
	assert.equal(seriesLayout(2).prints.length, 2);
	assert.equal(seriesLayout(1).prints.length, 1);
	assert.deepEqual(seriesLayout(3).folder, FOLDER);
	assert.ok(FOLDER.x >= 0 && FOLDER.x + FOLDER.w <= 1200 && FOLDER.y >= 0 && FOLDER.y + FOLDER.h <= 560);
});

test("card text: titled and untitled photos, and series", () => {
	assert.deepEqual(photoCardText(photo()), { eyebrow: "Wires", title: "Imitate", description: null, meta: "March 21, 2026" });
	assert.deepEqual(photoCardText(photo({ title: null, series: null, seriesTitle: null })), {
		eyebrow: null,
		title: "March 21, 2026",
		description: null,
		meta: "Fujifilm X-T50 · f/4 · ISO 200",
	});
	assert.deepEqual(seriesCardText("Wires", 1), { eyebrow: "Series", title: "Wires", description: null, meta: "1 photo" });
	assert.equal(seriesCardText("Wires", 12).meta, "12 photos");
});

test("the description goes on the card as one line of text, and changes the card", () => {
	const caption = "Place them by\nyour favourite   books.";
	assert.equal(photoCardText(photo({ description: caption })).description, "Place them by your favourite books.");
	assert.equal(seriesCardText("Wires", 3, "  A shrine\nfor cats ").description, "A shrine for cats");
	assert.notEqual(photoCardSignature(photo()), photoCardSignature(photo({ description: "New" })));
	const m = [photo({ id: "a" })];
	assert.notEqual(seriesCardSignature("Wires", m), seriesCardSignature("Wires", m, "A shrine"));
	assert.equal(seriesCardSignature("Wires", m, "A  shrine"), seriesCardSignature("Wires", m, "A shrine"));
});

test("a card is used only while its photo is unchanged", () => {
	const sig = photoCardSignature(photo());
	const manifest = { photos: { "2026-03-21-imitate": sig }, series: {} };
	const card = cardFor(manifest, "photos", "2026-03-21-imitate", sig, "Imitate");
	assert.equal(card.url, `/og/photos/2026-03-21-imitate.jpg?v=${sig}`);
	assert.deepEqual([card.width, card.height], [1200, 630]);
	// renamed since the cards were made
	assert.equal(cardFor(manifest, "photos", "2026-03-21-imitate", photoCardSignature(photo({ title: "New" })), "x"), undefined);
	// added since the cards were made
	assert.equal(cardFor(manifest, "photos", "other", sig, "x"), undefined);
	assert.equal(cardFor({ photos: {}, series: {} }, "series", "wires", "abc", "x"), undefined);
});

test("a series card changes when its first photos or size change", () => {
	const a = photo({ id: "a" });
	const b = photo({ id: "b" });
	assert.notEqual(seriesCardSignature("Wires", [a]), seriesCardSignature("Wires", [a, b]));
	assert.notEqual(seriesCardSignature("Wires", [a, b]), seriesCardSignature("Wires", [b, a]));
	assert.equal(seriesCardSignature("Wires", [a, b]), seriesCardSignature("Wires", [a, b]));
});
