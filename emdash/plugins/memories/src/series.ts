/** Series membership helpers for the admin: read, add to and remove from a series. */
import { fetchContent, fetchReferenceChildren, fetchReferenceParents, updateContent } from "@emdash-cms/admin";

export const SERIES_RELATION = "series_photos";

/** Ids of a series' photos, in order. Walks every page. */
export async function seriesPhotoIds(seriesId: string): Promise<string[]> {
	const ids: string[] = [];
	let cursor: string | undefined;
	do {
		const page = await fetchReferenceChildren("series", seriesId, SERIES_RELATION, cursor ? { cursor } : {});
		ids.push(...page.children.map((c) => c.id));
		cursor = page.nextCursor;
	} while (cursor);
	return ids;
}

/** The series a photo is in. Needs the photo to be published; returns null when it can't be read. */
export async function seriesOfPhoto(photoId: string) {
	try {
		const out: { id: string; title: string | null }[] = [];
		let cursor: string | undefined;
		do {
			const page = await fetchReferenceParents("photos", photoId, SERIES_RELATION, cursor ? { cursor } : {});
			out.push(...page.parents.map((p) => ({ id: p.id, title: p.title })));
			cursor = page.nextCursor;
		} while (cursor);
		return out;
	} catch {
		return null;
	}
}

/** Replace a series' photo list. Sends the revision token so a concurrent edit is refused, not overwritten. */
async function setPhotos(seriesId: string, ids: string[], before: string[]) {
	const current = await fetchContent("series", seriesId);
	await updateContent("series", seriesId, {
		references: { photos: ids },
		expected: { references: { photos: before } },
		...(current._rev ? { _rev: current._rev } : {}),
	});
}

/** Add photos to the end of a series, skipping any already in it. */
export async function addToSeries(seriesId: string, photoIds: string[]) {
	const before = await seriesPhotoIds(seriesId);
	const fresh = photoIds.filter((id) => !before.includes(id));
	if (fresh.length) await setPhotos(seriesId, [...before, ...fresh], before);
}

export async function removeFromSeries(seriesId: string, photoId: string) {
	const before = await seriesPhotoIds(seriesId);
	await setPhotos(
		seriesId,
		before.filter((id) => id !== photoId),
		before,
	);
}

/** Save a new order for a series' photos (every id must already be in it). */
export async function reorderSeries(seriesId: string, ids: string[]) {
	const before = await seriesPhotoIds(seriesId);
	if (ids.length !== before.length || ids.some((id) => !before.includes(id)))
		throw new Error("The series changed in the meantime. Reload the page and try again.");
	await setPhotos(seriesId, ids, before);
}

/** The photos of a series with titles, in order. */
export async function seriesPhotos(seriesId: string) {
	const out: { id: string; title: string | null }[] = [];
	let cursor: string | undefined;
	do {
		const page = await fetchReferenceChildren("series", seriesId, SERIES_RELATION, cursor ? { cursor } : {});
		out.push(...page.children.map((c) => ({ id: c.id, title: c.title })));
		cursor = page.nextCursor;
	} while (cursor);
	return out;
}
