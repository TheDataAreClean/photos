/**
 * The photo upload pipeline, shared by the single-photo field widget
 * (admin.tsx) and the bulk upload page (bulk.tsx). Browser only.
 *
 * Every photo becomes three public media files (display, watermarked
 * download, 800px thumbnail) and one private original. The three public files
 * go into media-library folders, so the library lists photos by themselves
 * and the two derived copies stay out of the way.
 */
import { createMediaFolder, deleteMedia, fetchMediaFolders, uploadMedia } from "@emdash-cms/admin";
import exifr from "exifr";

import { formatExif, type PhotoExif } from "./exif.js";
import watermarkUrl from "./watermark.png?url";

export interface ImageValue {
	id: string;
	provider?: string;
	alt?: string;
	width?: number;
	height?: number;
	filename?: string;
	mimeType?: string;
	meta?: Record<string, unknown> & {
		storageKey?: string;
		exif?: PhotoExif;
		variants?: Record<string, { id: string; storageKey: string }>;
		original?: string;
	};
}

const MAX_WIDTH = 2400;
const QUALITY = 0.85;
const THUMB_WIDTH = 800;

let watermark: Promise<ImageBitmap> | undefined;
function loadWatermark() {
	watermark ??= fetch(watermarkUrl)
		.then((r) => r.blob())
		.then((b) => createImageBitmap(b));
	return watermark;
}

export interface Variant {
	blob: Blob;
	width: number;
	height: number;
	type: string;
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
	return new Promise((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Encode failed"))), type, quality),
	);
}

function draw(src: ImageBitmap | HTMLCanvasElement, width: number) {
	const scale = Math.min(1, width / src.width);
	const canvas = document.createElement("canvas");
	canvas.width = Math.round(src.width * scale);
	canvas.height = Math.round(src.height * scale);
	const ctx = canvas.getContext("2d");
	if (!ctx) throw new Error("Canvas unavailable");
	ctx.imageSmoothingQuality = "high";
	ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
	return { canvas, ctx };
}

/**
 * The three files the gallery serves:
 * display (2400px, clean), download (display + watermark), thumb (800px WebP).
 * Every one is a fresh canvas encode, so none carries EXIF or GPS.
 */
export async function processPhoto(
	file: File,
): Promise<{ display: Variant; download: Variant; thumb: Variant }> {
	const src = await createImageBitmap(file, { imageOrientation: "from-image" });
	try {
		const { canvas, ctx } = draw(src, MAX_WIDTH);
		const { width, height } = canvas;
		const display = { blob: await encode(canvas, "image/jpeg", QUALITY), width, height, type: "image/jpeg" };

		// The thumbnail comes from the already-shrunk display canvas (clean, before the
		// watermark), not from the full-size decode: much less work on 15-20 MB files.
		const small = draw(canvas, THUMB_WIDTH).canvas;
		const thumbBlob = await encode(small, "image/webp", 0.82);
		// Browsers that can't encode WebP hand back PNG; JPEG is smaller then.
		const thumb =
			thumbBlob.type === "image/webp"
				? { blob: thumbBlob, width: small.width, height: small.height, type: "image/webp" }
				: { blob: await encode(small, "image/jpeg", QUALITY), width: small.width, height: small.height, type: "image/jpeg" };

		const wm = await loadWatermark();
		const wmW = Math.round(width * 0.18);
		const wmH = Math.round((wm.height / wm.width) * wmW);
		const margin = Math.round(width * 0.018);
		ctx.drawImage(wm, width - wmW - margin, height - wmH - margin, wmW, wmH);
		const download = { blob: await encode(canvas, "image/jpeg", QUALITY), width, height, type: "image/jpeg" };
		return { display, download, thumb };
	} finally {
		src.close();
	}
}

const safeName = (name: string) => name.replace(/[^\w.@-]+/g, "_").slice(-120) || "original";

/** POST the original file to the site's private-bucket route (/api/originals). */
export async function saveOriginal(mediaId: string, file: File): Promise<void> {
	const res = await fetch(
		`/api/originals?id=${encodeURIComponent(mediaId)}&name=${encodeURIComponent(safeName(file.name))}`,
		{
			method: "POST",
			credentials: "same-origin",
			headers: { "X-EmDash-Request": "1", "Content-Type": file.type || "application/octet-stream" },
			body: file,
		},
	);
	if (!res.ok) throw new Error(`Couldn't save the original (${res.status}). Nothing was uploaded.`);
}


/** Media-library folders the three files of a photo go into. */
export const FOLDER_NAMES = {
	display: "Photos",
	download: "Photos: download copies",
	thumb: "Photos: thumbnails",
} as const;

export type Folders = Record<keyof typeof FOLDER_NAMES, string | null>;

let folders: Promise<Folders> | undefined;

/** Find or create the three folders. Falls back to the library root if folders aren't available. */
export function ensureFolders(): Promise<Folders> {
	folders ??= (async () => {
		const out: Folders = { display: null, download: null, thumb: null };
		try {
			const existing = new Map<string, string>();
			let cursor: string | undefined;
			do {
				const page = await fetchMediaFolders({ limit: 100, ...(cursor ? { cursor } : {}) });
				for (const f of page.items) existing.set(f.name, f.id);
				cursor = page.nextCursor;
			} while (cursor);
			for (const key of Object.keys(FOLDER_NAMES) as (keyof Folders)[]) {
				const name = FOLDER_NAMES[key];
				out[key] = existing.get(name) ?? (await createMediaFolder(name)).id;
			}
		} catch {
			folders = undefined; // try again next time
		}
		return out;
	})();
	return folders;
}

export type Step = "exif" | "process" | "upload";

/**
 * Read EXIF, strip location, watermark, upload the three files and the
 * original. All or nothing: a failure removes whatever was uploaded.
 */
export async function uploadPhoto(
	file: File,
	opts: { alt?: string; onStep?: (step: Step) => void } = {},
): Promise<{ value: ImageValue; exif: PhotoExif }> {
	const step = opts.onStep ?? (() => {});
	step("exif");
	const raw = await exifr.parse(file, { gps: false, iptc: false, xmp: true }).catch(() => null);
	const exif = formatExif(raw);

	step("process");
	const { display, download, thumb } = await processPhoto(file);
	const stem = file.name.replace(/\.[^.]+$/, "");
	const ext = (t: string) => (t === "image/webp" ? "webp" : "jpg");
	const asFile = (v: Variant, suffix: string) => new File([v.blob], `${stem}${suffix}.${ext(v.type)}`, { type: v.type });

	step("upload");
	const where = await ensureFolders();
	// The display file first (the original is filed under its id), then the
	// two copies and the 15-20 MB original together instead of one after another.
	const main = await uploadMedia(asFile(display, ""), { folderId: where.display });
	const rest = await Promise.allSettled([
		uploadMedia(asFile(download, "-download"), { folderId: where.download }),
		uploadMedia(asFile(thumb, "@800"), { folderId: where.thumb }),
		saveOriginal(main.id, file),
	]);
	const copies = rest.slice(0, 2).flatMap((u) => (u.status === "fulfilled" ? [u.value as typeof main] : []));
	const failed = rest.find((u) => u.status === "rejected");
	if (failed) {
		// All or nothing: don't leave stray files in the media library.
		await Promise.allSettled([main, ...copies].map((m) => deleteMedia(m.id)));
		throw (failed as PromiseRejectedResult).reason;
	}
	const [dl, th] = copies;
	const ref = (m: typeof main) => ({ id: m.id, storageKey: m.storageKey });
	const value: ImageValue = {
		id: main.id,
		provider: "local",
		alt: opts.alt ?? "",
		width: main.width ?? display.width,
		height: main.height ?? display.height,
		filename: main.filename,
		mimeType: main.mimeType,
		meta: {
			...main.meta,
			storageKey: main.storageKey,
			exif,
			variants: { download: ref(dl), thumb: ref(th) },
			original: `originals/${main.id}/${safeName(file.name)}`,
		},
	};
	return { value, exif };
}

/** Why a photo failed, in words an editor can act on. */
export function explain(cause: unknown): string {
	if (cause instanceof Error && /decode|source image/i.test(cause.message))
		return "This browser can't read that file. Export it as JPEG first (HEIC works in Safari).";
	return cause instanceof Error ? cause.message : String(cause);
}
