// Pure helpers and types for the gallery data: no EmDash imports, so they
// can be unit-tested with plain Node (tests/).

export const CHUNK_SIZE = 60;

export const site = {
	title: "Memories | TheDataAreClean",
	displayTitle: "Memories",
	description: "My experiments behind the viewfinder.",
	handle: "thedataareclean",
};

interface MediaRef {
	id: string;
	storageKey?: string;
}

interface ImageValue extends MediaRef {
	alt?: string;
	width?: number;
	height?: number;
	meta?: {
		storageKey?: string;
		variants?: { download?: MediaRef; thumb?: MediaRef };
	};
}

export interface PhotoData {
	id: string;
	image?: ImageValue | null;
	title?: string | null;
	caption?: unknown;
	date_taken?: Date | string | null;
	camera?: string | null;
	lens?: string | null;
	focal_length?: string | null;
	focal_length_35?: string | null;
	aperture?: string | null;
	shutter_speed?: string | null;
	iso?: number | null;
	publishedAt?: Date | null;
	updatedAt?: Date | null;
}

export interface GalleryPhoto {
	id: string;
	source: "emdash";
	title: string | null;
	description: string | null;
	altText: string;
	url: {
		full: string;
		display: string;
		download: string;
		thumb: string;
		/** `srcset` of smaller copies made by Cloudflare image transformations; absent when they are off. */
		thumbSet?: string;
		displaySet?: string;
	};
	width: number | null;
	height: number | null;
	aspectRatio: number | null;
	dateTaken: string | null;
	dateAdded: string | null;
	exif: {
		camera: string | null;
		lens: string | null;
		focalLength: string | null;
		focalLength35: string | null;
		aperture: string | null;
		shutterSpeed: string | null;
		iso: number | null;
	};
	tags: string[];
	series: string | null;
	seriesOrder: number | null;
	seriesTitle?: string | null;
	seriesDescription?: string | null;
	seriesCount?: number;
	sidecarUpdatedAt: string | null;
	/** EmDash entry ID, for the edit button and inline editing. */
	entryId: string;
}

export interface SeriesMeta {
	slug: string;
	title: string;
	description: string | null;
	coverPhoto: string | null;
	photos: { id: string; order: number }[];
	entryId: string;
	/** The series entry's last edit, so a changed description resurfaces it in the feed. */
	updatedAt?: string | null;
}

/**
 * Where media files are served from. By default EmDash's own route; set
 * PUBLIC_MEDIA_BASE (e.g. https://media.example.com) to serve straight from a
 * public R2 domain instead, which bypasses the Worker for every image.
 */
export function mediaUrl(ref: MediaRef | undefined | null, base = "/_emdash/api/media/file"): string {
	if (!ref) return "";
	return `${base.replace(/\/$/, "")}/${ref.storageKey ?? ref.id}`;
}

/** Widths Cloudflare resizes to; the stored file is always the largest entry in a srcset. */
export const THUMB_WIDTHS = [400, 600];
export const DISPLAY_WIDTHS = [800, 1200, 1600];
/** The upload widget's grid thumbnail is 800px wide ("@800"). */
const THUMB_WIDTH = 800;

/**
 * A smaller copy of a media file through Cloudflare image transformations
 * (dashboard: Images → Transformations, enabled on the zone). `format=auto`
 * picks AVIF or WebP per browser; `onerror=redirect` falls back to the stored
 * file if a transformation fails or the monthly quota runs out.
 */
export function resizedUrl(src: string, width: number): string {
	return `/cdn-cgi/image/width=${width},fit=scale-down,format=auto,quality=85,onerror=redirect/${src.replace(/^\//, "")}`;
}

/**
 * `srcset` for a media file `own` pixels wide: the resized widths below it,
 * then the file itself. Only for root-relative files, since transformations
 * (and their redirect fallback) work on this zone only.
 */
export function resizedSrcset(src: string, own: number | null, widths: number[]): string | undefined {
	if (!src.startsWith("/") || !own) return undefined;
	const smaller = widths.filter((w) => w < own);
	if (!smaller.length) return undefined;
	return [...smaller.map((w) => `${resizedUrl(src, w)} ${w}w`), `${src} ${own}w`].join(", ");
}

/** Portable Text (or a legacy plain string) → plain text, paragraphs split by a blank line. */
export function plainText(value: unknown): string | null {
	if (typeof value === "string") return value.trim() || null;
	if (!Array.isArray(value)) return null;
	const paragraphs = value
		.map((block) =>
			block && typeof block === "object" && Array.isArray((block as { children?: unknown }).children)
				? (block as { children: { text?: string }[] }).children.map((c) => c.text ?? "").join("")
				: "",
		)
		.filter((p) => p.trim());
	return paragraphs.length ? paragraphs.join("\n\n").trim() : null;
}

export const iso = (d: Date | string | null | undefined) => {
	if (!d) return null;
	const date = d instanceof Date ? d : new Date(d);
	// Sidecars wrote whole seconds without milliseconds; keep that shape.
	return Number.isNaN(date.getTime()) ? null : date.toISOString().replace(".000Z", "Z");
};

export const str = (v: string | null | undefined) => (v === undefined || v === null || v === "" ? null : v);

export function toGalleryPhoto(slug: string, data: PhotoData, mediaBase?: string, resize = false): GalleryPhoto {
	const image = data.image ?? undefined;
	const at = (ref: MediaRef | undefined | null) => mediaUrl(ref, mediaBase);
	const display = at(image?.meta?.storageKey ? { id: image.id, storageKey: image.meta.storageKey } : image);
	const variants = image?.meta?.variants;
	const width = image?.width ?? null;
	const height = image?.height ?? null;
	const title = str(data.title);
	const dateTaken = iso(data.date_taken);
	const thumb = at(variants?.thumb) || display;
	const thumbWidth = thumb === display ? width : width && Math.min(width, THUMB_WIDTH);
	const thumbSet = resize ? resizedSrcset(thumb, thumbWidth, THUMB_WIDTHS) : undefined;
	const displaySet = resize ? resizedSrcset(display, width, DISPLAY_WIDTHS) : undefined;
	return {
		id: slug,
		source: "emdash",
		title,
		description: plainText(data.caption),
		altText: title ?? slug.replace(/-/g, " "),
		url: {
			full: display,
			display,
			download: at(variants?.download) || display,
			thumb,
			...(thumbSet && { thumbSet }),
			...(displaySet && { displaySet }),
		},
		width,
		height,
		aspectRatio: width && height ? Number.parseFloat((width / height).toFixed(4)) : null,
		dateTaken,
		// When it went up on the site, not when it was taken (imported photos
		// carry their capture date as their publish date already).
		dateAdded: iso(data.publishedAt) ?? dateTaken,
		exif: {
			camera: str(data.camera),
			lens: str(data.lens),
			focalLength: str(data.focal_length),
			focalLength35: str(data.focal_length_35),
			aperture: str(data.aperture),
			shutterSpeed: str(data.shutter_speed),
			iso: data.iso ?? null,
		},
		tags: [],
		series: null,
		seriesOrder: null,
		sidecarUpdatedAt: iso(data.updatedAt),
		entryId: data.id,
	};
}


/** One feed entry: a photo on its own, or a whole series. */
export type FeedEntry =
	| { kind: "photo"; photo: GalleryPhoto; published: string; updated: string }
	| {
			kind: "series";
			series: SeriesMeta;
			/** The photo shown: the cover if it is published, else the first published photo. */
			photo: GalleryPhoto;
			/** Published photos in the series. */
			count: number;
			published: string;
			updated: string;
	  };

const EPOCH = "1970-01-01T00:00:00.000Z";
const isoOrEpoch = (d: string | null | undefined) => {
	const t = d ? new Date(d) : null;
	return t && !Number.isNaN(t.getTime()) ? t.toISOString() : EPOCH;
};
const latest = (dates: (string | null | undefined)[]) => dates.map(isoOrEpoch).reduce((a, b) => (a > b ? a : b), EPOCH);

/**
 * The feed's entries, newest published first, so a photo taken long ago but
 * posted today leads. Each series is one entry for as long as any of its
 * photos is published, whichever ones are drafts or deleted: it is published
 * when its earliest photo went up (so adding photos later doesn't move it) and
 * updated by the newest change to the series or any of its published photos.
 */
export function feedEntries(photos: GalleryPhoto[], series: Record<string, SeriesMeta>, limit: number): FeedEntry[] {
	const entries: FeedEntry[] = [];
	const members = new Map<string, GalleryPhoto[]>();
	for (const p of photos) {
		if (p.series && series[p.series]) {
			const list = members.get(p.series) ?? [];
			list.push(p);
			members.set(p.series, list);
		} else {
			entries.push({ kind: "photo", photo: p, published: isoOrEpoch(p.dateAdded), updated: latest([p.dateAdded, p.sidecarUpdatedAt]) });
		}
	}
	for (const [slug, list] of members) {
		const meta = series[slug];
		list.sort((a, b) => (a.seriesOrder ?? 9999) - (b.seriesOrder ?? 9999));
		const published = list.map((p) => isoOrEpoch(p.dateAdded)).reduce((a, b) => (a < b ? a : b));
		entries.push({
			kind: "series",
			series: meta,
			photo: list.find((p) => p.id === meta.coverPhoto) ?? list[0],
			count: list.length,
			published,
			updated: latest([published, meta.updatedAt, ...list.flatMap((p) => [p.dateAdded, p.sidecarUpdatedAt])]),
		});
	}
	return entries.sort((a, b) => (a.published < b.published ? 1 : a.published > b.published ? -1 : 0)).slice(0, limit);
}

/** Series photos in their series order. */
export function seriesPhotos(photos: GalleryPhoto[], slug: string): GalleryPhoto[] {
	return photos
		.filter((p) => p.series === slug)
		.sort((a, b) => (a.seriesOrder ?? 9999) - (b.seriesOrder ?? 9999));
}

/** "Monday, January 1, 2024". */
export function longDate(isoDate: string | null): string {
	if (!isoDate) return "";
	const d = new Date(isoDate);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

/** JSON safe to drop inside a <script> element. */
export function scriptJson(value: unknown): string {
	return JSON.stringify(value).replace(/</g, "\\u003c");
}

// ── Page meta tags ──────────────────────────────────────────────────────────
// Built here, not in the templates, so they can be unit-tested. Only the safe
// EXIF subset the gallery already shows (camera, lens, exposure) ever goes in a
// tag: there is no location field, and GPS never reaches the media library.

export interface MetaImage {
	url: string;
	width: number | null;
	height: number | null;
	alt: string;
	type: string | null;
}

export interface PageMeta {
	title: string;
	description: string | null;
	type: "website" | "article";
	image?: MetaImage;
	/** Open Graph article:* values, for photo pages. */
	article?: { published: string | null; modified: string | null; section: string | null; tags: string[] };
}

/** Whitespace collapsed, cut at a word boundary to about `max` characters. */
export function summary(text: string | null | undefined, max = 200): string | null {
	const flat = (text ?? "").replace(/\s+/g, " ").trim();
	if (!flat) return null;
	if (flat.length <= max) return flat;
	const cut = flat.slice(0, max - 1);
	const space = cut.lastIndexOf(" ");
	return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}

/** "March 21, 2026". */
export function shortDate(isoDate: string | null): string {
	if (!isoDate) return "";
	const d = new Date(isoDate);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

const IMAGE_TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };
export function imageType(url: string): string | null {
	const ext = url.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
	return (ext && IMAGE_TYPES[ext]) || null;
}

/** "Fujifilm X-T50 · XF 27mm F2.8 · 41mm · f/2.8 · 1/250s · ISO 320", from what is set. */
export function exposureLine(exif: GalleryPhoto["exif"]): string | null {
	const parts = [
		exif.camera,
		exif.lens,
		exif.focalLength35 || exif.focalLength,
		exif.aperture,
		exif.shutterSpeed,
		exif.iso ? `ISO ${exif.iso}` : null,
	].filter(Boolean);
	return parts.length ? parts.join(" · ") : null;
}

/** The image a photo is shared with: the clean display file, at its real size. */
export function photoImage(photo: GalleryPhoto): MetaImage | undefined {
	const url = photo.url.display;
	if (!url) return undefined;
	return { url, width: photo.width, height: photo.height, alt: photo.altText, type: imageType(url) };
}

/**
 * Meta for /photos/<slug>/. An SEO title or description set in the admin's
 * SEO panel wins; otherwise the title, caption, date, series and camera.
 */
export function photoPageMeta(
	photo: GalleryPhoto,
	opts: {
		seriesTitle?: string | null;
		publishedAt?: string | null;
		seo?: { title?: string | null; description?: string | null } | null;
		/** The generated link card (src/lib/card-layout.ts), when one matches this photo. */
		card?: MetaImage;
	} = {},
): PageMeta {
	const date = shortDate(photo.dateTaken);
	const title = str(opts.seo?.title) ?? photo.title ?? (date || photo.altText);
	let description = summary(opts.seo?.description) ?? summary(photo.description);
	if (!description) {
		const lead = [photo.title, date].filter(Boolean).join(", ");
		const series = opts.seriesTitle ? `From the series “${opts.seriesTitle}”.` : "";
		const gear = exposureLine(photo.exif);
		description = summary([lead && `${lead}.`, series, gear && `Shot on ${gear}.`].filter(Boolean).join(" "));
	}
	return {
		title,
		description,
		type: "article",
		image: opts.card ?? photoImage(photo),
		article: {
			published: opts.publishedAt ?? photo.dateAdded,
			modified: photo.sidecarUpdatedAt,
			section: opts.seriesTitle ?? null,
			tags: photo.tags,
		},
	};
}

/** Meta for /series/<slug>/: shared with its cover photo (else its first). */
export function seriesPageMeta(sp: SeriesMeta, members: GalleryPhoto[], card?: MetaImage): PageMeta {
	const cover = members.find((p) => p.id === sp.coverPhoto) ?? members[0];
	const count = `${members.length} photo${members.length === 1 ? "" : "s"}`;
	const image = card ?? (cover ? photoImage(cover) : undefined);
	if (image && !card) image.alt = `${sp.title}: ${cover.altText}`;
	return {
		title: sp.title,
		description: summary(sp.description) ?? `A series of ${count}.`,
		type: "website",
		image,
	};
}
