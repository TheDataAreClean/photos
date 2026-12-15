/** Small pure text helpers shared by the admin screens (and unit-tested). */

/** The slug rule: lower case, accents dropped, runs of anything else become one "-". */
export function slugify(s: string): string {
	return s
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

/** "IMG_1234-edit.jpg" becomes "IMG 1234 edit": a readable starting title, easy to change later. */
export function titleFrom(fileName: string): string {
	return fileName
		.replace(/\.[^.]+$/, "")
		.replace(/[_-]+/g, " ")
		.trim();
}

/** "street, night" becomes ["street", "night"]: no empties, no repeats (any case). */
export function parseTags(text: string): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const raw of text.split(/[,\n]/)) {
		const tag = raw.trim();
		if (tag && !seen.has(tag.toLowerCase())) {
			seen.add(tag.toLowerCase());
			out.push(tag);
		}
	}
	return out;
}

/** Plain text to Portable Text paragraphs (blank line = new paragraph); null when empty. */
export function captionBlocks(text: string) {
	const paragraphs = text
		.trim()
		.split(/\n{2,}/)
		.map((p) => p.trim())
		.filter(Boolean);
	if (!paragraphs.length) return null;
	return paragraphs.map((p) => ({
		_type: "block",
		style: "normal",
		markDefs: [],
		children: [{ _type: "span", text: p, marks: [] }],
	}));
}

/** The slug for a new photo: `YYYY-MM-DD-title` when the date is known (the permalink shape). */
export function photoSlug(title: string, dateTaken?: string): string {
	return [dateTaken?.slice(0, 10), slugify(title)].filter(Boolean).join("-");
}

/** True for a camera's own file name (IMG_1234, DSCF4412, DSC_0012, P1010101, 20260101_120000): never a good title. */
export function isCameraName(fileName: string): boolean {
	const stem = fileName.replace(/\.[^.]+$/, "");
	return /^(img|dscf?|dji|gopr|pxl|mvimg|p)[ _-]?\d{3,}/i.test(stem) || /^\d{8}[ _-]\d{4,6}/.test(stem) || /^\d{4,}$/.test(stem);
}

/** A starting title for a file: its readable name, or "" for a camera's own name. */
export function titleHint(fileName: string): string {
	return isCameraName(fileName) ? "" : titleFrom(fileName);
}
