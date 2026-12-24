import type { ViteDevServer } from 'vite';
import { expect, test } from 'vitest';
import { devNitroClosePlugin, devNitroState } from '../../src/vite/nitro-dev-close.ts';

// Nitro's dev environment between a worker that stopped and its replacement: a request is refused at once.
function environmentBetweenWorkers() {
	let started = () => {};
	let failed: (reason: Error) => void = () => {};
	const start = new Promise<void>((resolve, reject) => {
		started = resolve;
		failed = reject;
	});
	const devServer = { ready: false, waitForReady: () => start };
	return {
		hot: { on() {}, off() {}, send() {} },
		devServer,
		dispatchFetch: async (request: Request) => new Response(request.url, { status: devServer.ready ? 200 : 503 }),
		start() {
			devServer.ready = true;
			started();
		},
		giveUp: () => failed(new Error('Runner did not become ready in time')),
	};
}

function served() {
	const nitro = environmentBetweenWorkers();
	const configureServer = devNitroClosePlugin(devNitroState()).configureServer as (server: ViteDevServer) => void;
	configureServer({ environments: { nitro } } as unknown as ViteDevServer);
	return nitro;
}

test('a request made between two dev workers is answered by the next one', async () => {
	const nitro = served();
	const answer = nitro.dispatchFetch(new Request('http://localhost/'));
	nitro.start();
	expect((await answer).status).toBe(200);
});

test("a dev worker that never starts leaves Nitro's own refusal standing", async () => {
	const nitro = served();
	const answer = nitro.dispatchFetch(new Request('http://localhost/'));
	nitro.giveUp();
	expect((await answer).status).toBe(503);
});
