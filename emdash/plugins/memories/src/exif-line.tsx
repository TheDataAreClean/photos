/**
 * Folds the photo form's eight camera fields (date taken, camera, lens, focal
 * length x2, aperture, shutter, ISO) into one summary line with an Edit
 * button. The fields stay in the form (they are still saved with it); they are
 * only hidden until Edit is pressed.
 */
import * as React from "react";
import { createPortal } from "react-dom";

import { fieldBlock, whenDomChanges } from "./dom.js";
import { Screen } from "./ui.js";

const IDS = ["date_taken", "camera", "lens", "focal_length", "focal_length_35", "aperture", "shutter_speed", "iso"];

function summary() {
	const v = (id: string) => document.querySelector<HTMLInputElement>(`#field-${id}`)?.value.trim() ?? "";
	return [v("date_taken").slice(0, 10), v("camera"), v("lens"), v("focal_length"), v("aperture"), v("shutter_speed"), v("iso") && `ISO ${v("iso")}`]
		.filter(Boolean)
		.join(" · ");
}

export function ExifLine() {
	const [host, setHost] = React.useState<HTMLElement | null>(null);
	const [open, setOpen] = React.useState(false);
	const [line, setLine] = React.useState("");
	const boxes = React.useRef(new Set<HTMLElement>());
	const openRef = React.useRef(open);
	openRef.current = open;

	React.useEffect(() => {
		let mount: HTMLElement | null = null;
		const refresh = () => setLine(summary());
		const stop = whenDomChanges(() => {
			const found = IDS.map((id) => document.querySelector<HTMLElement>(`#field-${id}`)).filter((e): e is HTMLElement => !!e);
			for (const el of found) {
				const box = fieldBlock(el);
				boxes.current.add(box);
				box.style.display = openRef.current ? "" : "none";
			}
			if (found[0] && !mount?.isConnected) {
				mount = document.createElement("div");
				const first = fieldBlock(found[0]);
				first.parentElement?.insertBefore(mount, first);
				setHost(mount);
			}
			refresh();
		});
		// Typing in a camera field, or a photo choice filling them, updates the line.
		document.addEventListener("input", refresh, true);
		document.addEventListener("change", refresh, true);
		const all = boxes.current;
		return () => {
			stop();
			document.removeEventListener("input", refresh, true);
			document.removeEventListener("change", refresh, true);
			mount?.remove();
			for (const b of all) b.style.display = "";
			all.clear();
		};
	}, []);

	React.useEffect(() => {
		for (const b of boxes.current) b.style.display = open ? "" : "none";
	}, [open]);

	if (!host) return null;
	return createPortal(
		<Screen>
			<div className="m-line" style={{ justifyContent: "space-between", border: "1px solid var(--m-line)", borderRadius: 8, padding: "10px 14px" }}>
				<span>
					<b style={{ fontWeight: 500 }}>Camera details</b> <span className="m-sub">{line || "none yet"}</span>
				</span>
				<button type="button" className="m-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
					{open ? "Done" : "Edit"}
				</button>
			</div>
		</Screen>,
		host,
	);
}
