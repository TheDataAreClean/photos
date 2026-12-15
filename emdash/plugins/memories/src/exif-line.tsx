/**
 * Folds the photo form's eight camera fields (date taken, camera, lens, focal
 * length x2, aperture, shutter, ISO) into one summary line with an Edit
 * button. The fields stay in the form (they are still saved with it); they are
 * only hidden until Edit is pressed.
 */
import * as React from "react";
import { createPortal } from "react-dom";

import { Screen } from "./ui.js";

const IDS = ["date_taken", "camera", "lens", "focal_length", "focal_length_35", "aperture", "shutter_speed", "iso"];

const wrapperOf = (input: HTMLElement) => {
	let box: HTMLElement | null = input;
	while (box?.parentElement && box.parentElement.children.length < 3) box = box.parentElement;
	return box;
};

function summary() {
	const v = (id: string) => document.querySelector<HTMLInputElement>(`#field-${id}`)?.value.trim() ?? "";
	const date = v("date_taken").slice(0, 10);
	return [date, v("camera"), v("lens"), v("focal_length"), v("aperture"), v("shutter_speed"), v("iso") && `ISO ${v("iso")}`].filter(Boolean).join(" · ");
}

export function ExifLine() {
	const [host, setHost] = React.useState<HTMLElement | null>(null);
	const [open, setOpen] = React.useState(false);
	const [line, setLine] = React.useState("");

	React.useEffect(() => {
		let mount: HTMLElement | null = null;
		const boxes = new Set<HTMLElement>();
		const tick = () => {
			const found = IDS.map((id) => document.querySelector<HTMLElement>(`#field-${id}`)).filter((e): e is HTMLElement => !!e);
			for (const el of found) {
				const box = wrapperOf(el);
				if (box) boxes.add(box);
			}
			const first = found[0] && wrapperOf(found[0]);
			if (first && !mount) {
				mount = document.createElement("div");
				first.parentElement?.insertBefore(mount, first);
				setHost(mount);
			}
			setLine(summary());
		};
		tick();
		const timer = window.setInterval(tick, 600);
		(window as unknown as { __memoriesExif?: () => HTMLElement[] }).__memoriesExif = () => [...boxes];
		return () => {
			window.clearInterval(timer);
			mount?.remove();
			for (const b of boxes) b.style.display = "";
		};
	}, []);

	React.useEffect(() => {
		const boxes = (window as unknown as { __memoriesExif?: () => HTMLElement[] }).__memoriesExif?.() ?? [];
		for (const b of boxes) b.style.display = open ? "" : "none";
	}, [open, host, line]);

	if (!host) return null;
	return createPortal(
		<Screen>
			<div className="m-line" style={{ justifyContent: "space-between", border: "1px solid var(--m-line)", borderRadius: 8, padding: "10px 14px" }}>
				<span>
					<b style={{ fontWeight: 500 }}>Camera details</b> <span className="m-sub">{line || "none yet"}</span>
				</span>
				<button type="button" className="m-btn" onClick={() => setOpen(!open)}>
					{open ? "Done" : "Edit"}
				</button>
			</div>
		</Screen>,
		host,
	);
}
