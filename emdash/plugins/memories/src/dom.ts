/**
 * Small helpers for the two places the plugin rearranges the admin's own
 * form (the series editor's raw reference fields, the photo form's camera
 * fields). The form is React-owned and re-renders, so they watch for it
 * instead of acting once, but only a frame after changes settle.
 */

/** The block of a form field: from `el` up to the last ancestor that holds only this field. */
export function fieldBlock(el: HTMLElement): HTMLElement {
	let box = el;
	while (box.parentElement && box.parentElement.children.length < 3 && box.parentElement.tagName !== "FORM") box = box.parentElement;
	return box;
}

/** Run `fn` now and after DOM changes, at most once per animation frame. Returns a stop function. */
export function whenDomChanges(fn: () => void): () => void {
	let frame = 0;
	const run = () => {
		frame = 0;
		fn();
	};
	const obs = new MutationObserver(() => {
		if (!frame) frame = requestAnimationFrame(run);
	});
	obs.observe(document.body, { childList: true, subtree: true });
	fn();
	return () => {
		obs.disconnect();
		if (frame) cancelAnimationFrame(frame);
	};
}
