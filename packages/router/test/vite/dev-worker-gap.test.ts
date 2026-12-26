import type { ViteDevServer } from 'vite';
import { expect, test } from 'vitest';
import { devWorkerGapPlugin } from '../../src/vite/nitro-dev-worker-gap.ts';
import { resolve } from 'pathe';
import { startFixtureDev } from '../support/fixture-dev.ts';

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
	let failing: string | undefined;
	let whileAsked = () => {};
	const sent: string[] = [];
	return {
		devServer,
		sent,
		dispatchFetch: async (request: Request) => {
			sent.push(request.method);
			if (failing) {
				const error = Object.assign(new Error(failing), { code: failing });
				whileAsked();
				throw error;
			}
			return new Response(request.url, { status: devServer.ready ? 200 : 503 });
		},
		start() {
			devServer.ready = true;
			failing = undefined;
			started();
		},
		/** The worker takes no more connections, and Nitro has not heard of it yet. */
		dies(code = 'ECONNREFUSED', meanwhile = () => {}) {
			devServer.ready = true;
			failing = code;
			whileAsked = meanwhile;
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
	const configureServer = devWorkerGapPlugin().configureServer as (server: ViteDevServer) => void;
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

test('a page request a dying dev worker took and never answered is answered by the next one', async () => {
	const nitro = served();
	nitro.dies('ECONNRESET');
	const answer = nitro.dispatchFetch(new Request('http://localhost/'));
	await expect.poll(() => nitro.sent).toEqual(['GET']);
	nitro.stops();
	nitro.start();
	expect((await answer).status).toBe(200);
	expect(nitro.sent).toEqual(['GET', 'GET']);
});

test('a page request dropped by a worker already replaced is asked again at once', async () => {
	const nitro = served();
	nitro.dies('ECONNRESET', () => {
		nitro.stops();
		nitro.start();
	});
	const asked = Date.now();
	expect((await nitro.dispatchFetch(new Request('http://localhost/'))).status).toBe(200);
	expect(Date.now() - asked).toBeLessThan(1_000);
	expect(nitro.sent).toEqual(['GET', 'GET']);
});

test('a dropped request that may have changed something is not sent twice', async () => {
	const nitro = served();
	nitro.dies('ECONNRESET');
	await expect(
		nitro.dispatchFetch(new Request('http://localhost/', { method: 'DELETE' })),
	).rejects.toThrow('ECONNRESET');
	expect(nitro.sent).toEqual(['DELETE']);
});

const root = resolve(import.meta.dirname, '../fixtures/dev-worker-app');

const worker = async (origin: string, ask: 'id' | 'stop') =>
	((await (await fetch(`${origin}/api/worker?ask=${ask}`)).json()) as { thread: number }).thread;

test('requests made after a dev worker stops are answered by the next one', async () => {
	const server = await startFixtureDev(root);
	try {
		expect((await fetch(`${server.origin}/`)).status).toBe(200);
		const stopped = await worker(server.origin, 'stop');
		const until = Date.now() + 3_000;
		const refused: string[] = [];
		let answered = 0;
		while (Date.now() < until) {
			const response = await fetch(`${server.origin}/`);
			const text = await response.text();
			if (response.status === 200 && text.includes('<p>Home</p>')) answered++;
			else refused.push(`${response.status} ${text.slice(0, 2_000)}`);
		}
		expect(refused).toEqual([]);
		expect(answered).toBeGreaterThan(0);
		expect(await worker(server.origin, 'id')).not.toBe(stopped);
	} finally {
		await server.close();
	}
}, 60_000);
