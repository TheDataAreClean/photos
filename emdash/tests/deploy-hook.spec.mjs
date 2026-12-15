import assert from "node:assert/strict";
import { test } from "node:test";

import { triggerDeploy } from "../plugins/memories/src/deploy.ts";

const make = (settings, status = 204) => {
	const calls = [];
	const logs = [];
	return {
		calls,
		logs,
		ctx: {
			settings: { get: async (k) => settings[k] ?? null },
			http: { fetch: async (url, init) => (calls.push({ url, init }), new Response(null, { status })) },
			log: { info: (m) => logs.push(m), warn: (m) => logs.push(m) },
		},
	};
};

test("publishing a photo starts the deploy workflow", async () => {
	const { ctx, calls } = make({ githubToken: "tok" });
	await triggerDeploy(ctx, { collection: "photos" });
	assert.equal(calls.length, 1);
	assert.equal(calls[0].url, "https://api.github.com/repos/TheDataAreClean/photos/actions/workflows/emdash-deploy.yml/dispatches");
	assert.equal(calls[0].init.method, "POST");
	assert.equal(calls[0].init.headers.Authorization, "Bearer tok");
	assert.deepEqual(JSON.parse(calls[0].init.body), { ref: "main" });
});

test("a series publish deploys too; other collections do not", async () => {
	const a = make({ githubToken: "tok" });
	await triggerDeploy(a.ctx, { collection: "series" });
	assert.equal(a.calls.length, 1);
	const b = make({ githubToken: "tok" });
	await triggerDeploy(b.ctx, { collection: "pages" });
	assert.equal(b.calls.length, 0);
});

test("with no token it does nothing", async () => {
	const { ctx, calls, logs } = make({});
	await triggerDeploy(ctx, { collection: "photos" });
	assert.equal(calls.length, 0);
	assert.match(logs[0], /off/);
});

test("repository, workflow and branch can be changed in the settings", async () => {
	const { ctx, calls } = make({ githubToken: "t", githubRepo: "me/site", deployWorkflow: "d.yml", deployRef: "live" });
	await triggerDeploy(ctx, { collection: "photos" });
	assert.equal(calls[0].url, "https://api.github.com/repos/me/site/actions/workflows/d.yml/dispatches");
	assert.deepEqual(JSON.parse(calls[0].init.body), { ref: "live" });
});

test("a GitHub error or a network failure never throws", async () => {
	const bad = make({ githubToken: "t" }, 401);
	await triggerDeploy(bad.ctx, { collection: "photos" });
	assert.match(bad.logs.at(-1), /401/);
	const down = make({ githubToken: "t" });
	down.ctx.http.fetch = async () => {
		throw new Error("offline");
	};
	await triggerDeploy(down.ctx, { collection: "photos" });
	assert.match(down.logs.at(-1), /offline/);
});
