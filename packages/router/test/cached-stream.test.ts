import { rm, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import { afterEach, expect, test, vi } from 'vitest';

// The fake cache reads the whole body before it answers, stores only what may be stored, and shares one run between
// requests that miss together, as Nitro's does.

type Event = { req: Request; url: URL };
type Handler = (event: Event) => Promise<Response>;

let runs = 0;
let stored: { body: string; headers: Headers } | undefined;
let shared: Promise<{ body: string; headers: Headers }> | undefined;

function fakeCache(handler: (event: Event) => Promise<Response>) {
	return async (event: Event) => {
		if (!stored) {
			shared ??= (async () => {
				const answer = await handler(event);
				const entry = { body: await answer.text(), headers: answer.headers };
				if (!/no-store/.test(answer.headers.get('cache-control') ?? '')) stored = entry;
				return entry;
			})();
		}
		const entry = stored ?? (await shared!);
		return new Response(entry.body, { headers: entry.headers });
	};
}

async function cachedRoute(source: string): Promise<Handler> {
	vi.doMock('nitro', () => ({ defineHandler: (handler: unknown) => handler }));
	vi.doMock('nitro/cache', () => ({ defineCachedHandler: fakeCache }));
	vi.resetModules();
	const file = join(import.meta.dirname, `.cached-stream-${process.pid}-${++runs}.ts`);
	await writeFile(file, source);
	try {
		const route = await import(/* @vite-ignore */ file);
		const { cachedEndpointHandler } = await import('../src/vite/runtime/cached-request-handler.ts');
		return cachedEndpointHandler(route.default, route.cache) as unknown as Handler;
	} finally {
		await rm(file, { force: true });
	}
}

afterEach(() => {
	stored = undefined;
	shared = undefined;
	vi.doUnmock('nitro');
	vi.doUnmock('nitro/cache');
	delete (globalThis as { feed?: unknown }).feed;
});

const own = 'https://jobs.example';
const get = (handler: Handler) => handler({ req: new Request(`${own}/api/feed`), url: new URL(`${own}/api/feed`) });

const streamRoute = `
export const cache = { maxAge: 60 };
export default function feed() {
	const feed = (globalThis.feed ??= { opened: 0, cancelled: 0 });
	feed.opened += 1;
	const body = new ReadableStream({
		start(controller) { controller.enqueue(new TextEncoder().encode(': open\\n\\n')); },
		cancel() { feed.cancelled += 1; },
	});
	return new Response(body, { headers: { 'content-type': 'text/event-stream; charset=utf-8' } });
}
`;

test('a cached route that answers with an event stream hands the live stream to the client and stores nothing', async () => {
	const handler = await cachedRoute(streamRoute);
	const answer = await get(handler);
	expect(answer.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
	const reader = answer.body!.getReader();
	expect(new TextDecoder().decode((await reader.read()).value)).toBe(': open\n\n');
	await reader.cancel();
	expect((globalThis as { feed?: unknown }).feed).toEqual({ opened: 1, cancelled: 1 });
	expect(stored).toBeUndefined();
});

test('two requests that share one cache run each get a stream of their own', async () => {
	const handler = await cachedRoute(streamRoute);
	const answers = await Promise.all([get(handler), get(handler)]);
	for (const answer of answers) expect(answer.headers.get('content-type')).toBe('text/event-stream; charset=utf-8');
	expect(answers.map((answer) => answer.headers.has('x-markless-uncached-stream'))).toEqual([false, false]);
	expect((globalThis as { feed?: { opened: number } }).feed?.opened).toBe(2);
	await Promise.all(answers.map((answer) => answer.body!.cancel()));
});

test('a cached route that answers with JSON is still stored and served from the cache', async () => {
	const handler = await cachedRoute(`
export const cache = { maxAge: 60 };
let reads = 0;
export default function feed() {
	reads += 1;
	return Response.json({ reads });
}
`);
	expect(await (await get(handler)).json()).toEqual({ reads: 1 });
	expect(await (await get(handler)).json()).toEqual({ reads: 1 });
	expect(stored?.body).toBe('{"reads":1}');
});
