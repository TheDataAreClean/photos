/** Where a photo entry's thumbnail is served from (the 800px copy, else the display file). */
import type { ContentItem } from "@emdash-cms/admin";

type Image = { id?: string; meta?: { storageKey?: string; variants?: { thumb?: { storageKey?: string } } } } | null;

export const thumbOf = (item: ContentItem): string | undefined => {
	const image = item.data.image as Image;
	const key = image?.meta?.variants?.thumb?.storageKey ?? image?.meta?.storageKey ?? image?.id;
	return key ? `/_emdash/api/media/file/${encodeURIComponent(key)}` : undefined;
};
