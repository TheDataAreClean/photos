/**
 * Photo upload widget. Replaces the editor for the photos `image` field.
 *
 * Pick a photo → EXIF read here → canvas re-encodes (no metadata survives a
 * canvas, so GPS is gone) → upload. Three files:
 * the 2400px display image, a watermarked copy for the Download button
 * (18% width, bottom-right, 1.8% margin), and an 800px
 * thumbnail. The image value is the display file; the other two ride along
 * in `meta.variants`, and the safe EXIF subset in `meta.exif`, which the
 * plugin's save hook copies into blank fields.
 */
import * as React from "react";

import { BulkUploadPage } from "./bulk.js";
import { LatestUploadsWidget } from "./latest-widget.js";
import { ExifLine } from "./exif-line.js";
import { PhotoGridPage } from "./grid.js";
import { SeriesStrip } from "./series-strip.js";
import { Screen } from "./ui.js";
import { SeriesPanel } from "./series-panel.js";
import { EXIF_KEYS, type PhotoExif } from "./exif.js";
import { slugify, titleHint } from "./text.js";
import { type ImageValue, explain, uploadPhoto } from "./upload.js";

interface FieldWidgetProps {
	value: unknown;
	onChange: (value: unknown) => void;
	label: string;
	id: string;
	required?: boolean;
}

function previewUrl(v: ImageValue) {
	const key = typeof v.meta?.storageKey === "string" ? v.meta.storageKey : v.id;
	return `/_emdash/api/media/file/${encodeURIComponent(key)}`;
}

/** The slug box in the settings sidebar, found by its "Slug" label. */
function findSlugInput(): HTMLInputElement | null {
	for (const label of document.querySelectorAll("label")) {
		if (label.textContent?.trim() !== "Slug") continue;
		const control = label.htmlFor ? document.getElementById(label.htmlFor) : label.querySelector("input");
		if (control instanceof HTMLInputElement) return control;
	}
	return null;
}

/**
 * Keep a new photo's slug as `YYYY-MM-DD-title` (the old permalink shape)
 * while the slug is still auto-generated. Stops as soon as someone types
 * their own slug. Best effort: the slug box lives in the settings sidebar.
 */
function useDateSlug(dateTaken: string | undefined) {
	const last = React.useRef<string | null>(null);
	React.useEffect(() => {
		if (!dateTaken) return;
		const date = dateTaken.slice(0, 10);
		const apply = () => {
			const title = document.querySelector<HTMLInputElement>("#field-title");
			const slug = findSlugInput();
			if (!title || !slug || !title.value) return;
			const auto = slugify(title.value);
			const isAuto = slug.value === "" || slug.value === auto || slug.value === last.current;
			const want = `${date}-${auto}`;
			if (!isAuto || slug.value === want) return;
			last.current = want;
			const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
			setter?.call(slug, want);
			slug.dispatchEvent(new Event("input", { bubbles: true }));
		};
		// After React has applied the title's own auto-slug.
		const onInput = (e: Event) => {
			if ((e.target as HTMLElement | null)?.id === "field-title") setTimeout(apply, 0);
		};
		document.addEventListener("input", onInput);
		apply();
		return () => document.removeEventListener("input", onInput);
	}, [dateTaken]);
}

/**
 * Fill the form's still-blank fields from the new photo right away, so the
 * editor sees the title and camera details before pressing Save (the save hook
 * fills the same blanks again as a safety net). Never overwrites typed text.
 */
function prefillForm(file: File, exif: PhotoExif) {
	const set = (field: string, value: string | number | undefined) => {
		if (value === undefined || value === "") return;
		const el = document.querySelector<HTMLInputElement>(`#field-${field}`);
		if (!el || el.value) return;
		const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
		setter?.call(el, String(value));
		el.dispatchEvent(new Event("input", { bubbles: true }));
		el.dispatchEvent(new Event("change", { bubbles: true }));
	};
	set("title", titleHint(file.name));
	for (const key of EXIF_KEYS) {
		if (key === "date_taken") {
			const el = document.querySelector<HTMLInputElement>("#field-date_taken");
			if (el?.type === "datetime-local" && exif.date_taken) set(key, exif.date_taken.slice(0, 16));
		} else set(key, exif[key]);
	}
}

function PhotoUpload({ value, onChange, label, id, required }: FieldWidgetProps) {
	const current = value && typeof value === "object" ? (value as ImageValue) : undefined;
	const [busy, setBusy] = React.useState<string>();
	const [error, setError] = React.useState<string>();
	const input = React.useRef<HTMLInputElement>(null);

	useDateSlug(current?.meta?.exif?.date_taken);

	const pick = async (file: File | undefined) => {
		if (!file) return;
		setError(undefined);
		const say: Record<string, string> = {
			exif: "Reading EXIF…",
			process: "Removing location, adding watermark…",
			upload: "Uploading…",
		};
		try {
			const { value, exif } = await uploadPhoto(file, {
				alt: current?.alt,
				onStep: (step) => setBusy(say[step]),
			});
			onChange(value);
			prefillForm(file, exif);
		} catch (cause) {
			setError(explain(cause));
		} finally {
			setBusy(undefined);
			if (input.current) input.current.value = "";
		}
	};

	const exif = current?.meta?.exif;
	const facts = exif
		? [exif.camera, exif.lens, exif.focal_length, exif.aperture, exif.shutter_speed, exif.iso && `ISO ${exif.iso}`]
				.filter(Boolean)
				.join(" · ")
		: "";

	return (
		<div className="grid gap-2" data-memories-photo>
			<label htmlFor={id} className="text-base font-medium">
				{label}
				{required ? " *" : ""}
			</label>
			<div
				className="grid gap-3 rounded-lg border border-dashed border-kumo-line p-3"
				onDragOver={(e) => e.preventDefault()}
				onDrop={(e) => {
					e.preventDefault();
					void pick(e.dataTransfer.files[0]);
				}}
			>
				{current?.id ? (
					<img
						src={previewUrl(current)}
						alt={current.alt ?? ""}
						className="max-h-80 w-full rounded object-contain"
					/>
				) : null}
				<div className="flex flex-wrap items-center gap-3">
					<input
						ref={input}
						id={id}
						type="file"
						accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
						disabled={!!busy}
						onChange={(e) => void pick(e.target.files?.[0])}
						className="text-sm"
					/>
					{current?.id ? (
						<button
							type="button"
							className="text-sm text-kumo-danger underline"
							onClick={() => onChange(null)}
							disabled={!!busy}
						>
							Remove
						</button>
					) : null}
				</div>
				<p className="text-xs text-kumo-subtle" role="status">
					{busy ??
						(current?.id
							? [`${current.width}×${current.height}`, facts].filter(Boolean).join(" · ")
							: "Drop a photo or choose one. Location data is removed before upload; the download copy gets the watermark.")}
				</p>
				{error ? (
					<p role="alert" className="text-sm text-kumo-danger">
						{error}
					</p>
				) : null}
			</div>
			<ExifLine />
			{/\/new\/?$/.test(window.location.pathname) ? (
				<Screen>
					<div className="m-stack" style={{ gap: 6 }}>
						<span style={{ fontWeight: 500 }}>Series</span>
						<SeriesPanel collection="photos" entry={{ id: "" } as never} />
					</div>
				</Screen>
			) : null}
		</div>
	);
}

export const fields = {
	"photo-upload": PhotoUpload,
};

export const pages = {
	"/upload": BulkUploadPage,
	"/photos": PhotoGridPage,
};

export const contentEditorPanels = [
	{ id: "series", title: "Series", component: SeriesPanel, collections: ["photos"], order: 1 },
	{ id: "photos", title: "Photos", component: SeriesStrip, collections: ["series"], order: 1 },
];

export const widgets = {
	latest: LatestUploadsWidget,
};
