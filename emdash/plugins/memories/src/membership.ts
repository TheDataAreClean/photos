/**
 * One reading of "which photos are in which series", shared by every admin
 * screen (upload, photo grid, photo editor, series editor, dashboard), so they
 * can't disagree. The series holds the list (and the cover); a photo's
 * membership is looked up from there, never stored a second time.
 */
import { fetchContentList, updateContent, fetchContent, publishContent } from "@emdash-cms/admin";

import { addToSeries, removeFromSeries, seriesPhotoIds } from "./series.js";

export interface SeriesRow {
	id: string;
	title: string;
	photoIds: string[];
	coverId: string | null;
	status: string;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** Every series with its ordered photo ids and cover. */
export async function loadSeries(): Promise<SeriesRow[]> {
	const out: SeriesRow[] = [];
	let cursor: string | undefined;
	do {
		const page = await fetchContentList("series", { limit: 100, ...(cursor ? { cursor } : {}) });
		for (const s of page.items) {
			out.push({
				id: s.id,
				title: text(s.data.title) || s.slug || s.id,
				photoIds: await seriesPhotoIds(s.id),
				coverId: null,
				status: s.status,
			});
		}
		cursor = page.nextCursor;
	} while (cursor);
	await Promise.all(
		out.map(async (row) => {
			const full = await fetchContent("series", row.id);
			const cover = (full as { references?: { cover?: { id?: string }[] | string[] } }).references?.cover?.[0];
			row.coverId = typeof cover === "string" ? cover : (cover?.id ?? null);
		}),
	);
	return out;
}

/** photo id -> the series it belongs to. */
export function seriesByPhoto(series: SeriesRow[]): Map<string, SeriesRow[]> {
	const map = new Map<string, SeriesRow[]>();
	for (const s of series) for (const id of s.photoIds) map.set(id, [...(map.get(id) ?? []), s]);
	return map;
}

/** Put photos in a series; the first photo becomes the cover when the series has none. Keeps cover and list in step. */
export async function addPhotos(seriesId: string, photoIds: string[], coverId?: string) {
	await addToSeries(seriesId, photoIds);
	const full = await fetchContent("series", seriesId);
	const cover = (full as { references?: { cover?: { id?: string }[] | string[] } }).references?.cover?.[0];
	const have = typeof cover === "string" ? cover : cover?.id;
	if (coverId || !have) await setCover(seriesId, coverId ?? photoIds[0]);
}

/** Take a photo out of a series; if it was the cover, the next photo takes over. */
export async function removePhoto(seriesId: string, photoId: string) {
	const before = await seriesPhotoIds(seriesId);
	await removeFromSeries(seriesId, photoId);
	const full = await fetchContent("series", seriesId);
	const cover = (full as { references?: { cover?: { id?: string }[] | string[] } }).references?.cover?.[0];
	const have = typeof cover === "string" ? cover : cover?.id;
	if (have === photoId) await setCover(seriesId, before.find((id) => id !== photoId) ?? null);
}

export async function setCover(seriesId: string, photoId: string | null) {
	const current = await fetchContent("series", seriesId);
	await updateContent("series", seriesId, {
		references: { cover: photoId ? [photoId] : [] },
		...(current._rev ? { _rev: current._rev } : {}),
	});
}

/** A series that is a draft stays invisible on the site: say so, and offer to publish. */
export const publishSeries = (id: string) => publishContent("series", id);
