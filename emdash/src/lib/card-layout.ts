// Layout and bookkeeping for the per-photo link cards (1200×630), drawn in CI by
// scripts/gen-photo-cards.mjs. Pure, so it is unit-tested with plain Node.
//
// Grid shared by every card (same as the monthly home card, scripts/og-image.cjs):
// 42px side margin, 7px aged-paper print border, text column 458px wide, the handle
// bottom right. Landscape photos sit on the right with the text on the left;
// portrait and square photos may sit on either side.

export const CARD_W = 1200;
export const CARD_H = 630;
export const PRINT_BORDER = 7;
export const PRINT_COLOR = "#ddd6cc"; // --paper-aged, the site's print edge
export const MARGIN = 42;

export interface Rect {
	/** Centre of the print (border included), before rotation. */
	cx: number;
	cy: number;
	/** Photo area inside the border. */
	w: number;
	h: number;
	/** Degrees, clockwise. */
	rot: number;
}

export interface CardLayout {
	prints: Rect[];
	/** Left edge and width of the text column. */
	text: { x: number; w: number };
}

/** FNV-1a, 32-bit, as 8 hex digits. Small enough to run anywhere. */
export function hash(input: string): number {
	let h = 0x811c9dc5;
	for (let i = 0; i < input.length; i++) {
		h ^= input.charCodeAt(i);
		h = Math.imul(h, 0x01000193) >>> 0;
	}
	return h >>> 0;
}

export const hex = (n: number) => n.toString(16).padStart(8, "0");

export type Shape = "landscape" | "portrait" | "square";

export function shapeOf(aspectRatio: number | null | undefined): Shape {
	if (!aspectRatio) return "landscape";
	if (aspectRatio > 1.15) return "landscape";
	if (aspectRatio < 0.87) return "portrait";
	return "square";
}

const BOX_W = 540;
const BOX_H = 430;
const LEFT_CX = 350; // centre of the 42–658 band
const RIGHT_CX = 850; // centre of the 542–1158 band
const PRINT_CY = 278;

/** Photo area that fits the box at the photo's aspect ratio. */
export function fit(aspectRatio: number | null | undefined, boxW = BOX_W, boxH = BOX_H) {
	const ar = aspectRatio && aspectRatio > 0 ? aspectRatio : 1.5;
	const w = Math.min(boxW, boxH * ar);
	return { w: Math.round(w), h: Math.round(w / ar) };
}

const pick = <T>(list: T[], n: number) => list[n % list.length];

/**
 * One print for a photo card. The side and tilt come from a hash of the slug, so a
 * photo keeps the same card until its shape changes.
 *   landscape: print right, text left, tilt 3–5° either way
 *   portrait:  either side, tilt 5–7° either way
 *   square:    print left, tilt 4° either way
 */
export function photoLayout(slug: string, aspectRatio: number | null | undefined): CardLayout {
	const n = hash(slug);
	const shape = shapeOf(aspectRatio);
	const { w, h } = fit(aspectRatio);
	const sign = n & 1 ? 1 : -1;
	let printRight: boolean;
	let rot: number;
	if (shape === "landscape") {
		printRight = true;
		rot = sign * pick([3, 4, 5], n >>> 1);
	} else if (shape === "portrait") {
		printRight = !!((n >>> 3) & 1);
		rot = sign * pick([5, 6, 7], n >>> 1);
	} else {
		printRight = false;
		rot = sign * 4;
	}
	return {
		prints: [{ cx: printRight ? RIGHT_CX : LEFT_CX, cy: PRINT_CY, w, h, rot }],
		text: printRight ? { x: 60, w: 470 } : { x: 700, w: 458 },
	};
}

/** The series card is the gallery's folder, centred: prints peek out of the top, text sits on its face. */
export const FOLDER = { x: 235, y: 40, w: 730, h: 490 };

/** Up to three prints, as fractions of the folder's width. The middle one is drawn last. */
export function seriesLayout(count: number): { folder: typeof FOLDER; prints: { left: number; rot: number }[] } {
	const all = [
		{ left: 0, rot: -8 },
		{ left: 0.32, rot: 0.5 },
		{ left: 0.64, rot: 7 },
	];
	const prints = count >= 3 ? all : count === 2 ? [{ left: 0.12, rot: -6 }, { left: 0.52, rot: 5 }] : [{ left: 0.32, rot: 0.5 }];
	return { folder: FOLDER, prints };
}

// ── What a card says ───────────────────────────────────────────────────────

export interface CardPhoto {
	id: string;
	title: string | null;
	dateTaken: string | null;
	aspectRatio: number | null;
	series: string | null;
	seriesTitle?: string | null;
	seriesOrder?: number | null;
	seriesCount?: number;
	exif: { camera: string | null; aperture: string | null; iso: number | null };
	description?: string | null;
	url: { thumb: string };
}

export interface CardText {
	/** Small line above the title, shown in capitals. */
	eyebrow: string | null;
	title: string;
	/** The caption or series description, under the title. */
	description: string | null;
	/** Small line below the description: the date, or the photo count. */
	meta: string | null;
}

const longDateUTC = (iso: string | null) => {
	if (!iso) return "";
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
};

/** Titled: series / title / description / date. Untitled: series / date / description / camera line. */
export function photoCardText(p: CardPhoto): CardText {
	const date = longDateUTC(p.dateTaken);
	const gear = [p.exif.camera, p.exif.aperture, p.exif.iso ? `ISO ${p.exif.iso}` : null].filter(Boolean).join(" · ");
	const eyebrow = p.seriesTitle || null;
	const description = flat(p.description);
	if (p.title) return { eyebrow, title: p.title, description, meta: date || null };
	return { eyebrow, title: date || "Untitled", description, meta: gear || null };
}

const flat = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim() || null;

export const seriesCardText = (title: string, count: number, description?: string | null): CardText => ({
	eyebrow: "Series",
	title,
	description: flat(description),
	meta: `${count} photo${count === 1 ? "" : "s"}`,
});

// ── Signatures: a card is used only while its inputs are unchanged ─────────

export function photoCardSignature(p: CardPhoto): string {
	const t = photoCardText(p);
	return hex(hash(JSON.stringify([t.eyebrow, t.title, t.description, t.meta, p.aspectRatio, p.url.thumb])));
}

export function seriesCardSignature(title: string, members: CardPhoto[], description?: string | null): string {
	const first = members.slice(0, 3).map((m) => [m.id, m.url.thumb]);
	return hex(hash(JSON.stringify([title, flat(description), members.length, first])));
}

export interface CardManifest {
	photos: Record<string, string>;
	series: Record<string, string>;
}

export interface CardImage {
	url: string;
	width: number;
	height: number;
	alt: string;
	type: "image/jpeg";
}

/**
 * The card for a page, or undefined when none was generated for its current
 * contents (a photo added or edited since the last deploy). The caller then
 * shares the photo itself.
 */
export function cardFor(
	manifest: CardManifest,
	kind: "photos" | "series",
	slug: string,
	signature: string,
	alt: string,
): CardImage | undefined {
	if (manifest[kind]?.[slug] !== signature) return undefined;
	return { url: `/og/${kind}/${slug}.jpg?v=${signature}`, width: CARD_W, height: CARD_H, alt, type: "image/jpeg" };
}
