/** Tags and captions applied to several photos at once. */
import { apiFetch, createTerm, fetchContent, fetchTerms, parseApiResponse, publishContent, updateContent } from "@emdash-cms/admin";

const slugify = (s: string) =>
	s
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");

/** "street, night" → ["street", "night"], no empties or repeats. */
export const parseTags = (text: string) => [...new Set(text.split(/[,\n]/).map((t) => t.trim()).filter(Boolean))];

/** Add tags to photos, creating any that don't exist. Existing tags on a photo are kept. */
export async function addTags(photoIds: string[], labels: string[]) {
	if (!labels.length || !photoIds.length) return;
	const known = await fetchTerms("tag");
	const flat = (list: typeof known): typeof known => list.flatMap((t) => [t, ...flat(t.children ?? [])]);
	const byKey = new Map(flat(known).map((t) => [t.label.toLowerCase(), t.id]));
	const ids: string[] = [];
	for (const label of labels) {
		let id = byKey.get(label.toLowerCase());
		if (!id) {
			id = (await createTerm("tag", { label, slug: slugify(label) })).id;
			byKey.set(label.toLowerCase(), id);
		}
		ids.push(id);
	}
	for (const photo of photoIds) {
		const url = `/_emdash/api/content/photos/${photo}/terms/tag`;
		const current = await parseApiResponse<{ terms?: { id: string }[] }>(await apiFetch(url), "Couldn't read the photo's tags");
		const have = (current.terms ?? []).map((t) => t.id);
		const res = await apiFetch(url, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ termIds: [...new Set([...have, ...ids])] }),
		});
		if (!res.ok) throw new Error(`Couldn't save the tags (${res.status}).`);
	}
}

/** Set the same caption on several photos; re-publishes the ones that were live. */
export async function setCaption(photoIds: string[], text: string) {
	const caption = text.trim()
		? text
				.trim()
				.split(/\n{2,}/)
				.map((p) => ({ _type: "block", style: "normal", markDefs: [], children: [{ _type: "span", text: p.trim(), marks: [] }] }))
		: null;
	for (const id of photoIds) {
		const before = await fetchContent("photos", id);
		await updateContent("photos", id, { data: { caption }, ...(before._rev ? { _rev: before._rev } : {}) });
		if (before.status === "published") await publishContent("photos", id);
	}
}
