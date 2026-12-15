// Loads the gallery from EmDash in the shape the front-end scripts read: the
// photo objects served as /data/photos-N.json and the series map in
// window.GallerySeriesMeta.

import { getEmDashCollection, getEmDashEntry, getTermsForEntries } from "emdash";

import {
	CHUNK_SIZE,
	iso,
	plainText,
	str,
	toGalleryPhoto,
	type GalleryPhoto,
	type PhotoData,
	type SeriesMeta,
} from "./shape";

export * from "./shape";
export * from "./visitor-cache.ts";

interface SeriesData {
	id: string;
	title?: string | null;
	description?: unknown;
	updatedAt?: Date | string | null;
}

export interface Gallery {
	photos: GalleryPhoto[];
	series: Record<string, SeriesMeta>;
	cacheHints: unknown[];
}

export const MEDIA_BASE: string | undefined = import.meta.env.PUBLIC_MEDIA_BASE || undefined;
/**
 * Serve smaller copies through Cloudflare image transformations. Set by the
 * deploy workflow from the `IMAGE_RESIZING` repository variable ("on"); turn
 * transformations on for the zone in the dashboard first, or every resized
 * URL 404s.
 */
export const IMAGE_RESIZING: boolean = import.meta.env.PUBLIC_IMAGE_RESIZING === "on";

// A Worker isolate keeps this between requests, so a page view, its
// infinite-scroll chunks and the feed share one load instead of each
// re-reading every photo and series from D1. Signed-in editors bypass it,
// so they see their changes at once; everyone else sees them within the TTL.
const TTL_MS = 30_000;
let cached: { at: number; gallery: Gallery } | undefined;
let inflight: Promise<Gallery> | undefined;

export function loadGallery({ fresh = false } = {}): Promise<Gallery> {
	if (!fresh && cached && Date.now() - cached.at < TTL_MS) return Promise.resolve(cached.gallery);
	if (!fresh && inflight) return inflight;
	const run = readGallery().then((gallery) => {
		if (!fresh) cached = { at: Date.now(), gallery };
		return gallery;
	});
	if (!fresh) inflight = run.finally(() => (inflight = undefined));
	return run;
}

/** Every published photo, newest first, with series membership and tags applied. */
async function readGallery(): Promise<Gallery> {
	const cacheHints: unknown[] = [];
	const photos: GalleryPhoto[] = [];
	let cursor: string | undefined;
	do {
		const page = await getEmDashCollection<PhotoData>("photos", {
			orderBy: { date_taken: "desc" },
			limit: 100,
			...(cursor ? { cursor } : {}),
		});
		if (page.error) throw page.error;
		cacheHints.push(page.cacheHint);
		for (const entry of page.entries) photos.push(toGalleryPhoto(entry.id, entry.data, MEDIA_BASE, IMAGE_RESIZING));
		cursor = page.nextCursor;
	} while (cursor);

	// dateTaken (else dateAdded) descending.
	photos.sort((a, b) => {
		const da = a.dateTaken || a.dateAdded || "";
		const db = b.dateTaken || b.dateAdded || "";
		return da < db ? 1 : da > db ? -1 : 0;
	});

	// Tags, one query for all photos.
	const terms = await getTermsForEntries(
		"photos",
		photos.map((p) => p.entryId),
		"tag",
	).catch(() => new Map<string, { label: string }[]>());
	for (const p of photos) p.tags = (terms.get(p.entryId) ?? []).map((t) => t.label);

	const seriesList = await getEmDashCollection<SeriesData>("series", { limit: 100 });
	if (seriesList.error) throw seriesList.error;
	cacheHints.push(seriesList.cacheHint);
	const entries = await Promise.all(
		seriesList.entries.map((s) =>
			getEmDashEntry<SeriesData>("series", s.id, { references: { cover: true, photos: { limit: 500 } } }),
		),
	);

	const series: Record<string, SeriesMeta> = {};
	const byId = new Map(photos.map((p) => [p.id, p]));
	for (const { entry } of entries) {
		if (!entry) continue;
		const members = entry.references?.photos?.entries ?? [];
		const cover = entry.references?.cover?.entries?.[0];
		const meta: SeriesMeta = {
			slug: entry.id,
			title: str(entry.data.title) ?? entry.id,
			description: plainText(entry.data.description),
			coverPhoto: cover?.id ?? null,
			photos: members.map((m, i) => ({ id: m.id, order: i + 1 })),
			entryId: entry.data.id,
			updatedAt: iso(entry.data.updatedAt),
		};
		series[meta.slug] = meta;
		// Drafts and deleted photos stay in the series' list but aren't in
		// `photos`, so the count is of the published ones.
		const published = meta.photos.filter(({ id }) => byId.has(id)).length;
		for (const { id, order } of meta.photos) {
			const photo = byId.get(id);
			if (!photo) continue;
			photo.series = meta.slug;
			photo.seriesOrder = order;
			photo.seriesTitle = meta.title;
			photo.seriesDescription = meta.description;
			photo.seriesCount = published;
		}
	}

	return { photos, series, cacheHints };
}
