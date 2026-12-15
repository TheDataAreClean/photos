/**
 * Memories plugin — the photo upload path.
 *
 * - `photo-upload` field widget (admin.tsx): reads EXIF in the browser,
 *   re-encodes through a canvas (drops every metadata block, GPS included),
 *   then uploads the display image, a watermarked download copy and a
 *   thumbnail. The raw file never leaves the browser, so nothing with GPS
 *   reaches the public media store.
 * - `content:beforeSave`: fills empty EXIF fields on a photo from the EXIF
 *   the widget stashed on the image value. Blank means "use the EXIF", the
 *   same rule the sidecars had.
 * - `content:afterPublish`: starts the deploy workflow (deploy.ts) so a new
 *   photo gets its link card. Needs a GitHub token in the plugin settings.
 */
import type { PluginDescriptor } from "emdash";
import { definePlugin } from "emdash";

import { triggerDeploy } from "./deploy.js";
import { fillFromExif } from "./exif.js";

const PLUGIN_ID = "memories";
const PLUGIN_VERSION = "0.1.0";

export function createPlugin() {
	return definePlugin({
		id: PLUGIN_ID,
		version: PLUGIN_VERSION,
		capabilities: ["content:write", "network:request"],
		allowedHosts: ["api.github.com"],
		hooks: {
			"content:beforeSave": async (event) => {
				if (event.collection !== "photos") return;
				return fillFromExif(event.content);
			},
			"content:afterPublish": async (event, ctx) => {
				await triggerDeploy(ctx, event);
			},
		},
		admin: {
			entry: "memories-plugin/admin",
			pages: [
				{ path: "/photos", label: "Photo grid" },
				{ path: "/upload", label: "Upload photos" },
			],
			widgets: [{ id: "latest", title: "Latest uploads", size: "full" }],
			settingsSchema: {
				githubToken: {
					type: "secret",
					label: "GitHub token",
					description:
						"Starts the deploy when a photo or series is published. A fine-grained token for this repository only, with Actions: Read and write. Leave empty to turn this off.",
				},
				githubRepo: { type: "string", label: "Repository", default: "TheDataAreClean/photos" },
				deployWorkflow: { type: "string", label: "Deploy workflow file", default: "emdash-deploy.yml" },
				deployRef: { type: "string", label: "Branch to deploy", default: "main" },
			},
			fieldWidgets: [{ name: "photo-upload", label: "Photo upload", fieldTypes: ["image"] }],
		},
	});
}

export default createPlugin;

export function memoriesPlugin(): PluginDescriptor {
	return {
		id: PLUGIN_ID,
		version: PLUGIN_VERSION,
		format: "native",
		entrypoint: "memories-plugin",
		options: {},
		adminEntry: "memories-plugin/admin",
	};
}
