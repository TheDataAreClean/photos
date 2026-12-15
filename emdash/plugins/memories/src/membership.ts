/**
 * One reading of "which photos are in which series", shared by every admin
 * screen (upload, photo grid, photo editor, series editor, dashboard), so they
 * can't disagree. The series holds the list (and the cover); a photo's
 * membership is looked up from there, never stored a second time.
 */
import { fetchContent, fetchContentList, updateContent } from "@emdash-cms/admin";

import { addToSeries, removeFromSeries, seriesPhotoIds } from "./series.js";

export interface SeriesRow {
	id: string;
	title: string;
	photoIds: string[];
	coverId: string | null;
	status: string;
}

type Refs = { references?: Record<string, { children?: { id: string }[] } | undefined> };

/** The first photo a series' `cover` reference points at. */
const coverOf = (series: unknown): string | null => (series as Refs).references?.cover?.children?.[0]?.id ?? null;

/** Every series with its ordered photo ids and cover. */
export async function loadSeries(): Promise<SeriesRow[]> {
	const items = [];
	let cursor: string | undefined;
	do {
		const page = await fetchContentList("series", { limit: 100, ...(cursor ? { cursor } : {}) });
		items.push(...page.items);
		cursor = page.nextCursor;
	} while (cursor);
	return Promise.all(
		items.map(async (s) => {
			const [photoIds, full] = await Promise.all([seriesPhotoIds(s.id), fetchContent("series", s.id)]);
			return {
				id: s.id,
				title: (typeof s.data.title === "string" && s.data.title) || s.slug || s.id,
				photoIds,
				coverId: coverOf(full),
				status: s.status,
			};
		}),
	);
}

/** photo id -> the series it belongs to. */
export function seriesByPhoto(series: SeriesRow[]): Map<string, SeriesRow[]> {
	const map = new Map<string, SeriesRow[]>();
	for (const s of series) for (const id of s.photoIds) map.set(id, [...(map.get(id) ?? []), s]);
	return map;
}

export async function setCover(seriesId: string, photoId: string | null) {
	const current = await fetchContent("series", seriesId);
	await updateContent("series", seriesId, {
		references: { cover: photoId ? [photoId] : [] },
		...(current._rev ? { _rev: current._rev } : {}),
	});
}

/** Put photos in a series. A series with no cover gets its first photo as the cover (or `coverId` when given). */
export async function addPhotos(seriesId: string, photoIds: string[], coverId?: string) {
	await addToSeries(seriesId, photoIds);
	if (coverId || !coverOf(await fetchContent("series", seriesId))) await setCover(seriesId, coverId ?? photoIds[0]);
}

/** Take a photo out of a series; if it was the cover, the next photo takes over. */
export async function removePhoto(seriesId: string, photoId: string) {
	const before = await seriesPhotoIds(seriesId);
	await removeFromSeries(seriesId, photoId);
	if (coverOf(await fetchContent("series", seriesId)) === photoId) await setCover(seriesId, before.find((id) => id !== photoId) ?? null);
}
