/**
 * Start the deploy workflow when a photo or series goes live, so its link card
 * (drawn in CI, see scripts/gen-photo-cards.mjs) is ready within minutes instead
 * of at the next monthly deploy.
 *
 * Needs a fine-grained GitHub token (this repo only, "Actions: Read and write")
 * saved in the plugin's settings in the admin. With no token it does nothing.
 * A failure here is logged and never blocks publishing.
 */

export const DEPLOY_COLLECTIONS = new Set(["photos", "series"]);

interface Settings {
	get<T>(key: string): Promise<T | null>;
}

interface DeployContext {
	settings: Settings;
	http?: { fetch(url: string, init?: RequestInit): Promise<Response> };
	log: { info(message: string, data?: unknown): void; warn(message: string, data?: unknown): void };
}

export const DEFAULT_REPO = "TheDataAreClean/photos";
export const DEFAULT_WORKFLOW = "emdash-deploy.yml";
export const DEFAULT_REF = "main";

export async function triggerDeploy(ctx: DeployContext, event: { collection: string }): Promise<void> {
	if (!DEPLOY_COLLECTIONS.has(event.collection)) return;
	try {
		const token = await ctx.settings.get<string>("githubToken");
		if (!token) {
			ctx.log.info("Deploy on publish is off: no GitHub token saved in the Memories plugin settings");
			return;
		}
		if (!ctx.http) {
			ctx.log.warn("Deploy on publish: no network access for the plugin");
			return;
		}
		const repo = (await ctx.settings.get<string>("githubRepo")) || DEFAULT_REPO;
		const workflow = (await ctx.settings.get<string>("deployWorkflow")) || DEFAULT_WORKFLOW;
		const ref = (await ctx.settings.get<string>("deployRef")) || DEFAULT_REF;
		const res = await ctx.http.fetch(`https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`, {
			method: "POST",
			headers: {
				Accept: "application/vnd.github+json",
				Authorization: `Bearer ${token}`,
				"Content-Type": "application/json",
				"User-Agent": "memories-plugin",
				"X-GitHub-Api-Version": "2022-11-28",
			},
			body: JSON.stringify({ ref }),
		});
		if (res.status === 204) ctx.log.info(`Deploy started for a published ${event.collection} entry`);
		else ctx.log.warn(`Deploy on publish: GitHub answered ${res.status}`);
	} catch (err) {
		ctx.log.warn(`Deploy on publish failed: ${err instanceof Error ? err.message : String(err)}`);
	}
}
