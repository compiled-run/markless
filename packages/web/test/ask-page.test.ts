import { afterEach, expect, test, vi } from 'vitest';
import { serializeRuntimeAsyncSnapshots } from '@markless/serializer';
import { marklessAskPage } from '../src/fns/ask-page.ts';
import { PAGE_VALUES_HEADER } from '../src/fns/page-values-protocol.ts';

type Asked = { readonly url: string; readonly headers: Headers; readonly cache: RequestCache | undefined };

function answering(values: Record<string, unknown>, asked: Asked[]) {
	vi.stubGlobal('location', { pathname: '/orders', search: '?page=2' });
	vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
		const headers = new Headers(init.headers);
		asked.push({ url, headers, cache: init.cache });
		const ids = (headers.get(PAGE_VALUES_HEADER) ?? '').split(',').map(decodeURIComponent);
		const records = serializeRuntimeAsyncSnapshots(
			ids
				.filter((id) => id in values)
				.map((graphNodeId) => ({
					graphNodeId,
					async: true,
					snapshot: { status: 'fulfilled', version: 1, key: undefined, value: values[graphNodeId] },
				})) as never,
		);
		return Response.json({ values: records.map(({ graphNodeId, snapshot }) => ({ graphNodeId, snapshot })) });
	});
}

// The running node is the one whose run holds the signal, as the async plane sets it before calling the runner.
function running(graphNodeId: string, controller = new AbortController()) {
	return {
		graph: { asyncPlane: () => ({ nodes: new Map([[graphNodeId, { controller }]]) }) as never },
		signal: controller.signal,
	};
}

afterEach(() => {
	vi.unstubAllGlobals();
});

test('values asked in one turn share one GET of the page address, each settling with its own answer', async () => {
	const asked: Asked[] = [];
	answering({ 'computed:rows': ['a', 'b'], 'i:0/computed:total': { sum: 3 } }, asked);
	const [rows, total] = await Promise.all([
		marklessAskPage(running('computed:rows'), 'computed:rows'),
		marklessAskPage(running('i:0/computed:total'), 'computed:total'),
	]);
	expect(rows).toEqual(['a', 'b']);
	expect(total).toEqual({ sum: 3 });
	expect(asked).toHaveLength(1);
	expect(asked[0]!.url).toBe('/orders?page=2');
	expect(asked[0]!.cache).toBe('no-store');
	expect(asked[0]!.headers.get(PAGE_VALUES_HEADER)).toBe('computed%3Arows,i%3A0%2Fcomputed%3Atotal');
});

test('an ask in a later turn sends its own request', async () => {
	const asked: Asked[] = [];
	answering({ 'computed:rows': 1 }, asked);
	expect(await marklessAskPage(running('computed:rows'), 'computed:rows')).toBe(1);
	expect(await marklessAskPage(running('computed:rows'), 'computed:rows')).toBe(1);
	expect(asked).toHaveLength(2);
});

test('a run superseded while its answer is on the way rejects with its abort reason', async () => {
	const asked: Asked[] = [];
	answering({ 'computed:rows': 1 }, asked);
	const controller = new AbortController();
	const answer = marklessAskPage(running('computed:rows', controller), 'computed:rows');
	controller.abort(new DOMException('superseded', 'AbortError'));
	await expect(answer).rejects.toThrow('superseded');
});

test('a value the page no longer shows rejects, naming it', async () => {
	answering({}, []);
	await expect(marklessAskPage(running('computed:gone'), 'computed:gone')).rejects.toThrow('computed:gone');
});

test('a cached document answered instead of the values rejects, naming the address and what it answered', async () => {
	vi.stubGlobal('location', { pathname: '/orders', search: '' });
	vi.stubGlobal('fetch', async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
	await expect(marklessAskPage(running('computed:rows'), 'computed:rows')).rejects.toThrow('/orders answered 200 text/html');
});
