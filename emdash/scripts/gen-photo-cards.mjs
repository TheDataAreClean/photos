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

const CREAM = "#f0ece4";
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
	ctx.fillStyle = CREAM;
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
const SMALL_FONT = '400 20px "IBM Plex Sans", sans-serif';

// At most two lines, the second ending in an ellipsis when the title is longer.
function wrapTitle(ctx, text, maxW) {
	ctx.font = TITLE_FONT;
	ctx.letterSpacing = "2px";
	const words = text.split(/\s+/);
	const lines = [];
	let line = "";
	for (let i = 0; i < words.length; i++) {
		const next = line ? `${line} ${words[i]}` : words[i];
		if (ctx.measureText(next).width <= maxW || !line) {
			line = next;
		} else if (lines.length === 0) {
			lines.push(line);
			line = words[i];
		} else {
			line = [line, ...words.slice(i)].join(" ");
			break;
		}
	}
	lines.push(line);
	if (lines.length === 2) {
		let last = lines[1];
		if (ctx.measureText(last).width > maxW) {
			while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1).trimEnd();
			lines[1] = `${last}…`;
		}
	}
	return lines.slice(0, 2);
}

function drawText(ctx, text, col) {
	ctx.textBaseline = "alphabetic";
	const titleLines = wrapTitle(ctx, text.title, col.w);
	const TITLE_LH = 56;
	const SMALL_LH = 24;
	const GAP = 14;
	const blocks = [];
	if (text.eyebrow) blocks.push(SMALL_LH);
	blocks.push(titleLines.length * TITLE_LH);
	if (text.meta) blocks.push(SMALL_LH);
	const total = blocks.reduce((a, b) => a + b, 0) + GAP * (blocks.length - 1);
	let y = 250 - total / 2; // text is centred on the same line on every card

	if (text.eyebrow) {
		ctx.font = SMALL_FONT;
		ctx.letterSpacing = "3px";
		ctx.fillStyle = TAN;
		ctx.globalAlpha = 0.72;
		ctx.fillText(text.eyebrow.toUpperCase(), col.x, y + 18);
		ctx.globalAlpha = 1;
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
	y += GAP;
	if (text.meta) {
		ctx.font = SMALL_FONT;
		ctx.letterSpacing = "3px";
		ctx.fillStyle = TAN;
		ctx.globalAlpha = 0.72;
		ctx.fillText(text.meta, col.x, y + 18);
		ctx.globalAlpha = 1;
	}

	// Handle, bottom right, on the monthly card's baseline.
	ctx.font = '400 38px "Schoolbell", cursive';
	ctx.letterSpacing = "2px";
	ctx.fillStyle = TEXT;
	ctx.globalAlpha = 0.78;
	const handle = "@thedataareclean";
	ctx.fillText(handle, CARD_W - MARGIN - ctx.measureText(handle).width, CARD_H * 0.938);
	ctx.globalAlpha = 1;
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

	const images = new Map();
	const draw = async (layout, text, imgs) => {
		const canvas = createCanvas(CARD_W, CARD_H);
		const ctx = canvas.getContext("2d");
		drawBackground(ctx);
		layout.prints.forEach((r, i) => drawPrint(ctx, imgs[i], r));
		drawVignette(ctx);
		drawText(ctx, text, layout.text);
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
			// Series prints are cropped to fill their frame, so the prints keep a uniform shape.
			const jpeg = await draw(seriesLayout(shown.length), seriesCardText(title, members.length), imgs);
			await fs.writeFile(path.join(OUT, "series", `${slug}.jpg`), jpeg);
			manifest.series[slug] = seriesCardSignature(title, members);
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
