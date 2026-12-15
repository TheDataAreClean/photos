#!/usr/bin/env node
// Link-preview cards, one per photo and one per series (1200×630), for og:image.
// Like gen-og-image.mjs it needs @napi-rs/canvas, which can't run on Workers, so it
// runs in CI before `astro build` and writes public/og/{photos,series}/<slug>.jpg.
// It also writes src/lib/og-cards.json: each card's signature, so a page uses its
// card only while the photo still matches (see src/lib/card-layout.ts).
//
//   SITE_URL=http://localhost:4321 node scripts/gen-photo-cards.mjs
//
// Never fails the build: with the site unreachable it leaves everything as it is,
// and pages share the photo itself.

import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
	CARD_H,
	CARD_W,
	MARGIN,
	PRINT_BORDER,
	PRINT_COLOR,
	photoCardSignature,
	photoCardText,
	photoLayout,
	seriesCardSignature,
	seriesCardText,
	seriesLayout,
} from "../src/lib/card-layout.ts";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(HERE, "..");
const OUT = path.join(SITE_DIR, "public/og");
const MANIFEST = path.join(SITE_DIR, "src/lib/og-cards.json");
const SITE_URL = (process.env.SITE_URL || "https://photos.thedataareclean.com").replace(/\/$/, "");

// The folder's colours, copied from the tokens in public/styles/base.css (this script can't read CSS).
const INK = "58, 28, 6"; // --ink-paper-rgb: text on the folder
const SEPIA = "100, 55, 10"; // --sepia-rgb: the folder's fold lines
const FOLDER = {
	backLight: "#b8883a", // --folder-back-light
	backDark: "#8e6420", // --folder-back-dark
	faceLight: "#d8b070", // --folder-face-light
	iconLight: "#c89a52", // --folder-icon-light
	faceDark: "#b8883c", // --folder-face-dark
	tabLight: "#c89040", // --folder-tab-light
	tabDark: "#a07028", // --folder-tab-dark
};
const FACE_STOPS = [
	[0, FOLDER.faceLight],
	[0.45, FOLDER.iconLight],
	[1, FOLDER.faceDark],
];
const TEXT = "#e8d5b8";
const TAN = "#c4a882";

async function loadPhotos() {
	const photos = [];
	for (let n = 1; ; n++) {
		const res = await fetch(`${SITE_URL}/data/photos-${n}.json`);
		if (!res.ok) break;
		photos.push(...(await res.json()));
	}
	return photos;
}

const absolute = (u) => (/^https?:\/\//.test(u) ? u : SITE_URL + u);

async function fetchImage(loadImage, photo, cache) {
	const url = absolute(photo.url.thumb);
	if (!cache.has(url)) {
		cache.set(
			url,
			fetch(url)
				.then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status} ${url}`))))
				.then((b) => loadImage(Buffer.from(b))),
		);
	}
	return cache.get(url);
}

function drawBackground(ctx) {
	ctx.fillStyle = "#111";
	ctx.fillRect(0, 0, CARD_W, CARD_H);
}

// Same vignette as the monthly home card.
function drawVignette(ctx) {
	const vig = ctx.createRadialGradient(CARD_W / 2, CARD_H * 0.46, CARD_H * 0.15, CARD_W / 2, CARD_H * 0.46, CARD_W * 0.72);
	vig.addColorStop(0, "rgba(0,0,0,0)");
	vig.addColorStop(1, "rgba(0,0,0,0.72)");
	ctx.fillStyle = vig;
	ctx.fillRect(0, 0, CARD_W, CARD_H);
}

// A cream print, as on the monthly card. `crop` fills the photo area (series
// prints); otherwise the area already has the photo's own proportions.
function drawPrint(ctx, img, r) {
	const ow = r.w + 2 * PRINT_BORDER;
	const oh = r.h + 2 * PRINT_BORDER;
	ctx.save();
	ctx.translate(r.cx, r.cy);
	ctx.rotate((r.rot * Math.PI) / 180);

	ctx.shadowColor = "rgba(0,0,0,0.55)";
	ctx.shadowBlur = 8;
	ctx.shadowOffsetY = 2;
	ctx.fillStyle = PRINT_COLOR;
	ctx.fillRect(-ow / 2, -oh / 2, ow, oh);
	ctx.shadowColor = "rgba(0,0,0,0.42)";
	ctx.shadowBlur = 30;
	ctx.shadowOffsetY = 10;
	ctx.fillRect(-ow / 2, -oh / 2, ow, oh);
	ctx.shadowColor = "transparent";
	ctx.shadowBlur = 0;
	ctx.shadowOffsetY = 0;

	ctx.beginPath();
	ctx.rect(-r.w / 2, -r.h / 2, r.w, r.h);
	ctx.clip();
	const scale = Math.max(r.w / img.width, r.h / img.height);
	const dw = img.width * scale;
	const dh = img.height * scale;
	ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
	ctx.restore();
}

const TITLE_FONT = '500 50px "IBM Plex Sans", sans-serif';
const SMALL_FONT = '400 20px "IBM Plex Sans Regular", sans-serif';
const DESC_FONT = '400 26px "IBM Plex Sans Regular", sans-serif';

// Wraps to `maxLines`, the last ending in an ellipsis when the text is longer.
function wrap(ctx, text, maxW, maxLines, font, spacing) {
	ctx.font = font;
	ctx.letterSpacing = spacing;
	const words = text.split(/\s+/);
	const lines = [];
	let line = "";
	for (let i = 0; i < words.length; i++) {
		const next = line ? `${line} ${words[i]}` : words[i];
		if (ctx.measureText(next).width <= maxW || !line) {
			line = next;
		} else if (lines.length < maxLines - 1) {
			lines.push(line);
			line = words[i];
		} else {
			line = [line, ...words.slice(i)].join(" ");
			break;
		}
	}
	lines.push(line);
	const last = lines.length - 1;
	if (last === maxLines - 1 && ctx.measureText(lines[last]).width > maxW) {
		let t = lines[last];
		while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1).trimEnd();
		lines[last] = `${t}…`;
	}
	return lines;
}

// Eyebrow, title, description, then the date or count: centred on one line on every card.
function drawText(ctx, text, col) {
	ctx.textBaseline = "alphabetic";
	const titleLines = wrap(ctx, text.title, col.w, 2, TITLE_FONT, "2px");
	const descLines = text.description ? wrap(ctx, text.description, col.w, 3, DESC_FONT, "0.3px") : [];
	const TITLE_LH = 56;
	const DESC_LH = 36;
	const SMALL_LH = 24;
	const GAP = 14;
	const GAP_AFTER_TITLE = 20;
	const parts = [];
	if (text.eyebrow) parts.push([SMALL_LH, GAP]);
	parts.push([titleLines.length * TITLE_LH, descLines.length || text.meta ? GAP_AFTER_TITLE : 0]);
	if (descLines.length) parts.push([descLines.length * DESC_LH, text.meta ? GAP_AFTER_TITLE : 0]);
	if (text.meta) parts.push([SMALL_LH, 0]);
	const total = parts.reduce((a, [h, g]) => a + h + g, 0);
	let y = 250 - total / 2;

	const small = (str) => {
		ctx.font = SMALL_FONT;
		ctx.letterSpacing = "3px";
		ctx.fillStyle = TAN;
		ctx.globalAlpha = 0.72;
		// one line: a long series name or camera line must not run into the print
		while (str.length > 1 && ctx.measureText(str).width > col.w) str = `${str.slice(0, -2).trimEnd()}…`;
		ctx.fillText(str, col.x, y + 18);
		ctx.globalAlpha = 1;
	};
	if (text.eyebrow) {
		small(text.eyebrow.toUpperCase());
		y += SMALL_LH + GAP;
	}
	ctx.font = TITLE_FONT;
	ctx.letterSpacing = "2px";
	ctx.fillStyle = TEXT;
	ctx.shadowColor = "rgba(0,0,0,0.8)";
	ctx.shadowBlur = 12;
	ctx.shadowOffsetY = 1;
	for (const l of titleLines) {
		ctx.fillText(l, col.x, y + 42);
		y += TITLE_LH;
	}
	ctx.shadowColor = "transparent";
	ctx.shadowBlur = 0;
	ctx.shadowOffsetY = 0;
	if (descLines.length || text.meta) y += GAP_AFTER_TITLE;
	if (descLines.length) {
		ctx.font = DESC_FONT;
		ctx.letterSpacing = "0.3px";
		ctx.fillStyle = TEXT;
		ctx.globalAlpha = 0.9;
		for (const l of descLines) {
			ctx.fillText(l, col.x, y + 27);
			y += DESC_LH;
		}
		ctx.globalAlpha = 1;
		if (text.meta) y += GAP_AFTER_TITLE;
	}
	if (text.meta) small(text.meta);
}

// Handle, bottom right, on the monthly card's baseline.
function drawHandle(ctx) {
	ctx.font = '400 38px "Schoolbell", cursive';
	ctx.letterSpacing = "2px";
	ctx.fillStyle = TEXT;
	ctx.globalAlpha = 0.78;
	const handle = "@thedataareclean";
	ctx.fillText(handle, CARD_W - MARGIN - ctx.measureText(handle).width, CARD_H * 0.938);
	ctx.globalAlpha = 1;
	ctx.letterSpacing = "0px";
}

// ── The series card: the gallery's folder (public/styles/series.css .series-card) ──

function roundTop(ctx, x, y, w, h, rt, rb) {
	ctx.beginPath();
	ctx.moveTo(x + rt, y);
	ctx.arcTo(x + w, y, x + w, y + h, rt);
	ctx.arcTo(x + w, y + h, x, y + h, rb);
	ctx.arcTo(x, y + h, x, y, rb);
	ctx.arcTo(x, y, x + w, y, rt);
	ctx.closePath();
}

function noisePattern(ctx, createCanvas) {
	const tile = createCanvas(200, 200);
	const t = tile.getContext("2d");
	const data = t.createImageData(200, 200);
	let seed = 7;
	for (let i = 0; i < data.data.length; i += 4) {
		seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
		const v = seed >>> 24;
		data.data[i] = data.data[i + 1] = data.data[i + 2] = v;
		data.data[i + 3] = 20; // 8% grain, as on the site
	}
	t.putImageData(data, 0, 0);
	return ctx.createPattern(tile, "repeat");
}

function linear(ctx, x, y0, y1, stops) {
	const g = ctx.createLinearGradient(x, y0, x, y1);
	for (const [at, c] of stops) g.addColorStop(at, c);
	return g;
}

function drawFolder(ctx, createCanvas, layout, imgs, text) {
	const { x, y, w, h } = layout.folder;
	const faceTop = y + h * 0.3;
	const faceH = y + h - faceTop;
	const BORDER = 5;

	// back of the folder
	ctx.save();
	ctx.shadowColor = "rgba(0,0,0,0.4)";
	ctx.shadowBlur = 8;
	ctx.shadowOffsetY = 2;
	ctx.fillStyle = linear(ctx, x, faceTop, y + h + 8, [[0, FOLDER.backLight], [1, FOLDER.backDark]]);
	roundTop(ctx, x + 4, faceTop, w - 8, faceH + 8, 1, 3);
	ctx.fill();
	ctx.restore();

	// prints peeking out the top; the middle one last
	const ph = h * 0.5;
	const pw = w * 0.36;
	const order = layout.prints.map((_, i) => i).sort((a, b) => (a === 1) - (b === 1));
	for (const i of order) {
		const p = layout.prints[i];
		ctx.save();
		ctx.translate(x + p.left * w + pw / 2, y + ph);
		ctx.rotate((p.rot * Math.PI) / 180);
		ctx.shadowColor = "rgba(0,0,0,0.5)";
		ctx.shadowBlur = 10;
		ctx.shadowOffsetY = 3;
		ctx.fillStyle = PRINT_COLOR;
		ctx.fillRect(-pw / 2, -ph, pw, ph);
		ctx.shadowColor = "transparent";
		ctx.beginPath();
		ctx.rect(-pw / 2 + BORDER, -ph + BORDER, pw - 2 * BORDER, ph - 2 * BORDER);
		ctx.clip();
		const img = imgs[i];
		const iw = pw - 2 * BORDER;
		const ih = ph - 2 * BORDER;
		const scale = Math.max(iw / img.width, ih / img.height);
		ctx.drawImage(img, -(img.width * scale) / 2, -ph + BORDER + (ih - img.height * scale) / 2, img.width * scale, img.height * scale);
		ctx.restore();
	}

	// the face: kraft paper with a grain
	ctx.save();
	ctx.shadowColor = "rgba(0,0,0,0.42)";
	ctx.shadowBlur = 16;
	ctx.shadowOffsetY = 5;
	ctx.fillStyle = linear(ctx, x, faceTop, y + h, FACE_STOPS);
	roundTop(ctx, x, faceTop, w, faceH, 1, 3);
	ctx.fill();
	ctx.restore();
	ctx.fillStyle = noisePattern(ctx, createCanvas);
	roundTop(ctx, x, faceTop, w, faceH, 1, 3);
	ctx.fill();
	ctx.strokeStyle = `rgba(${SEPIA},0.3)`;
	ctx.lineWidth = 1;
	roundTop(ctx, x + 0.5, faceTop + 0.5, w - 1, faceH - 1, 1, 3);
	ctx.stroke();
	ctx.fillStyle = "rgba(255,255,255,0.12)";
	ctx.fillRect(x + 1, faceTop + 1, w - 2, 1);

	// the tab
	ctx.fillStyle = linear(ctx, x, faceTop - 18, faceTop + 6, [[0, FOLDER.tabLight], [1, FOLDER.tabDark]]);
	roundTop(ctx, x, faceTop - 18, 136, 24, 6, 0);
	ctx.fill();
	ctx.fillStyle = "rgba(255,255,255,0.1)";
	ctx.fillRect(x + 4, faceTop - 17, 128, 1);
	ctx.fillStyle = linear(ctx, x, faceTop, y + h, FACE_STOPS);
	ctx.fillRect(x, faceTop + 5, 136, 2); // the face covers the tab's foot

	// fold crease and the dashed line below it
	const mid = Math.round(faceTop + faceH / 2);
	ctx.fillStyle = `rgba(${SEPIA},0.18)`;
	ctx.fillRect(x, mid, w, 1);
	ctx.fillStyle = "rgba(255,255,255,0.08)";
	ctx.fillRect(x, mid + 1, w, 1);
	ctx.strokeStyle = `rgba(${SEPIA},0.25)`;
	ctx.setLineDash([4, 3]);
	ctx.beginPath();
	ctx.moveTo(x, mid + 0.5);
	ctx.lineTo(x + w, mid + 0.5);
	ctx.stroke();
	ctx.setLineDash([]);

	// text on the face: description above the crease, title and count below
	const left = x + 26;
	const maxW = w - 52;
	ctx.textBaseline = "alphabetic";
	if (text.description) {
		const lines = wrap(ctx, text.description, maxW, 3, '400 26px "Schoolbell", cursive', "0px");
		ctx.font = '400 26px "Schoolbell", cursive';
		ctx.letterSpacing = "0px";
		ctx.fillStyle = `rgba(${INK},0.62)`;
		lines.forEach((l, i) => ctx.fillText(l, left, mid - 14 - (lines.length - 1 - i) * 35));
	}
	ctx.font = '400 30px "IBM Plex Sans Regular", sans-serif';
	ctx.letterSpacing = "0.3px";
	ctx.fillStyle = `rgb(${INK})`;
	let title = text.title;
	while (title.length > 1 && ctx.measureText(title).width > maxW) title = `${title.slice(0, -2).trimEnd()}…`;
	ctx.fillText(title, left, y + h - 58);
	ctx.font = '400 26px "VT323", monospace';
	ctx.letterSpacing = "1px";
	ctx.fillStyle = `rgba(${INK},0.55)`;
	ctx.fillText(text.meta ?? "", left, y + h - 26);

	// the "series" badge
	ctx.font = '400 20px "VT323", monospace';
	ctx.letterSpacing = "1.6px";
	const label = (text.eyebrow ?? "series").toUpperCase();
	const bw = ctx.measureText(label).width + 24;
	const bx = x + w - 26 - bw;
	ctx.fillStyle = `rgba(${INK},0.1)`;
	ctx.fillRect(bx, y + h - 46, bw, 26);
	ctx.strokeStyle = `rgba(${INK},0.15)`;
	ctx.strokeRect(bx + 0.5, y + h - 45.5, bw - 1, 25);
	ctx.fillStyle = `rgba(${INK},0.65)`;
	ctx.fillText(label, bx + 12, y + h - 27);
	ctx.letterSpacing = "0px";
}

async function main() {
	const photos = await loadPhotos();
	if (!photos.length) {
		console.warn("  Photo cards: no photos reachable — skipping");
		return;
	}
	process.chdir(SITE_DIR); // fonts are cached under ./.cache
	const { createCanvas, loadImage } = require("@napi-rs/canvas");
	await require(path.join(HERE, "og-image.cjs")).ensureFonts();
	const { GlobalFonts } = require("@napi-rs/canvas");
	for (const family of ["IBM Plex Sans", "IBM Plex Sans Regular", "Schoolbell", "VT323"]) {
		// A card in a system font is worse than no card: the page then shares the photo itself.
		if (!GlobalFonts.families.some((f) => f.family === family)) throw new Error(`font "${family}" is missing`);
	}

	const images = new Map();
	const draw = async (layout, text, imgs) => {
		const canvas = createCanvas(CARD_W, CARD_H);
		const ctx = canvas.getContext("2d");
		drawBackground(ctx);
		layout.prints.forEach((r, i) => drawPrint(ctx, imgs[i], r));
		drawVignette(ctx);
		drawText(ctx, text, layout.text);
		drawHandle(ctx);
		return canvas.encode("jpeg", 88);
	};
	const drawSeries = async (layout, text, imgs) => {
		const canvas = createCanvas(CARD_W, CARD_H);
		const ctx = canvas.getContext("2d");
		drawBackground(ctx);
		drawFolder(ctx, createCanvas, layout, imgs, text);
		drawVignette(ctx);
		drawHandle(ctx);
		return canvas.encode("jpeg", 88);
	};

	await fs.rm(OUT, { recursive: true, force: true });
	await fs.mkdir(path.join(OUT, "photos"), { recursive: true });
	await fs.mkdir(path.join(OUT, "series"), { recursive: true });
	const manifest = { photos: {}, series: {} };
	let failed = 0;

	const jobs = [];
	for (const p of photos) {
		jobs.push(async () => {
			const img = await fetchImage(loadImage, p, images);
			const jpeg = await draw(photoLayout(p.id, p.aspectRatio), photoCardText(p), [img]);
			await fs.writeFile(path.join(OUT, "photos", `${p.id}.jpg`), jpeg);
			manifest.photos[p.id] = photoCardSignature(p);
		});
	}
	const bySeries = new Map();
	for (const p of photos) if (p.series) bySeries.set(p.series, [...(bySeries.get(p.series) ?? []), p]);
	for (const [slug, members] of bySeries) {
		members.sort((a, b) => (a.seriesOrder ?? 9999) - (b.seriesOrder ?? 9999));
		const title = members[0].seriesTitle || slug;
		jobs.push(async () => {
			const shown = members.slice(0, 3);
			const imgs = await Promise.all(shown.map((m) => fetchImage(loadImage, m, images)));
			const description = members[0].seriesDescription ?? null;
			const jpeg = await drawSeries(seriesLayout(shown.length), seriesCardText(title, members.length, description), imgs);
			await fs.writeFile(path.join(OUT, "series", `${slug}.jpg`), jpeg);
			manifest.series[slug] = seriesCardSignature(title, members, description);
		});
	}

	// A few at a time: each one downloads a photo and encodes a JPEG.
	const queue = [...jobs];
	await Promise.all(
		Array.from({ length: 6 }, async () => {
			for (let job = queue.shift(); job; job = queue.shift()) {
				await job().catch((err) => {
					failed++;
					console.warn(`  Photo cards: ${err.message}`);
				});
			}
		}),
	);

	await fs.writeFile(MANIFEST, `${JSON.stringify(manifest, null, "\t")}\n`);
	console.log(
		`  Photo cards: ${Object.keys(manifest.photos).length} photos, ${Object.keys(manifest.series).length} series` +
			(failed ? `, ${failed} failed (those pages share the photo itself)` : ""),
	);
}

try {
	await main();
} catch (err) {
	console.warn(`  Photo cards: skipped — ${err.message}`);
}
