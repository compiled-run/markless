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
	const stopListeners = new Set<() => void>();
	const devServer = {
		ready: false,
		waitForReady: () => start,
		onClose: (listener: () => void) => void stopListeners.add(listener),
		offClose: (listener: () => void) => void stopListeners.delete(listener),
	};
	let refusing = false;
	const sent: string[] = [];
	return {
		hot: { on() {}, off() {}, send() {} },
		devServer,
		sent,
		dispatchFetch: async (request: Request) => {
			sent.push(request.method);
			if (refusing) throw Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
			return new Response(request.url, { status: devServer.ready ? 200 : 503 });
		},
		start() {
			devServer.ready = true;
			refusing = false;
			started();
		},
		/** The worker takes no more connections, and Nitro has not heard of it yet. */
		dies() {
			devServer.ready = true;
			refusing = true;
		},
		stops() {
			devServer.ready = false;
			for (const listener of stopListeners) listener();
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

test('a request a dying dev worker refuses is answered by the next one', async () => {
	const nitro = served();
	nitro.dies();
	const answer = nitro.dispatchFetch(new Request('http://localhost/'));
	await expect.poll(() => nitro.sent).toEqual(['GET']);
	nitro.stops();
	nitro.start();
	expect((await answer).status).toBe(200);
	expect(nitro.sent).toEqual(['GET', 'GET']);
});

test('a refused request with a body is not sent twice', async () => {
	const nitro = served();
	nitro.dies();
	await expect(
		nitro.dispatchFetch(new Request('http://localhost/', { method: 'POST', body: 'saved' })),
	).rejects.toThrow('ECONNREFUSED');
	expect(nitro.sent).toEqual(['POST']);
});
