import { AsyncLocalStorage } from 'node:async_hooks';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import { pageFetch, renderWithPageFetch } from '../src/vite/runtime/page-fetch.ts';

// Which addresses this server answers for a page it renders, and whose headers go along.

const asked: { url: string; headers: Record<string, string> }[] = [];
const host = {
	pages: new AsyncLocalStorage<
		{ request: Request; url: URL; setCookies: readonly string[] } | undefined
	>(),
	serverFetch: async (url: string, init: RequestInit) => {
		asked.push({ url, headers: Object.fromEntries(new Headers(init.headers)) });
		if (url.endsWith('/nested'))
			return new Response(
				await pageFetch('/api/x').then(
					() => 'answered',
					() => 'refused',
				),
			);
		if (url.endsWith('/away')) return Response.redirect('https://elsewhere.test/landed');
		return new Response('own');
	},
};

const network = vi.fn(
	async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('network'),
);
const nodeFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
	typeof input === 'string' && !URL.canParse(input)
		? nodeFetch(input, init)
		: network(input, init)) as typeof fetch;

afterAll(() => {
	globalThis.fetch = nodeFetch;
});
beforeEach(() => {
	asked.length = 0;
	network.mockClear();
});

const page = new URL('https://shop.test/orders/7');
const request = new Request(page, { headers: { cookie: 'visitor=ann', 'x-internal': 'secret' } });
const fromPage = async (address: string, init?: RequestInit, setCookies: string[] = []) =>
	(
		await renderWithPageFetch(host, request, page, setCookies, () => pageFetch(address, init))
	).text();

test('a relative address is asked of this server with the visitor cookie and no other header of theirs', async () => {
	expect(await fromPage('/api/todos')).toBe('own');
	expect(await fromPage('items?all=1')).toBe('own');
	expect(asked).toEqual([
		{
			url: 'https://shop.test/api/todos',
			headers: { cookie: 'visitor=ann', 'sec-fetch-site': 'same-origin' },
		},
		{
			url: 'https://shop.test/orders/items?all=1',
			headers: { cookie: 'visitor=ann', 'sec-fetch-site': 'same-origin' },
		},
	]);
});

test("credentials: 'omit' and a header the author set are kept", async () => {
	await fromPage('/api/todos', { credentials: 'omit' });
	await fromPage('/api/todos', { headers: { cookie: 'visitor=bo' } });
	expect(asked.map(({ headers }) => headers.cookie)).toEqual([undefined, 'visitor=bo']);
});

test('another origin gets an ordinary request without the visitor headers', async () => {
	expect(await fromPage('https://elsewhere.test/data')).toBe('network');
	expect(await fromPage('//elsewhere.test/data')).toBe('network');
	expect(await fromPage('/away')).toBe('network');
	expect(asked.map(({ url }) => url)).toEqual(['https://shop.test/away']);
	expect(network.mock.calls.map(([input, init]) => [String(input), init?.headers])).toEqual([
		['https://elsewhere.test/data', undefined],
		['https://elsewhere.test/data', undefined],
		['https://elsewhere.test/landed', undefined],
	]);
});

test('outside a page, in an endpoint too, a relative address is still refused', async () => {
	await expect(pageFetch('/api/todos')).rejects.toThrow('Failed to parse URL');
	expect(await fromPage('/nested')).toBe('refused');
});

test('the cookies middleware set on this answer go along, to this app only', async () => {
	const set = ['cart=9; Path=/; HttpOnly'];
	await fromPage('/api/cart', {}, set);
	await fromPage('/away', {}, set);
	await fromPage('/api/cart', { credentials: 'omit' }, set);
	expect(asked.map(({ headers }) => headers.cookie)).toEqual([
		'visitor=ann; cart=9',
		'visitor=ann; cart=9',
		undefined,
	]);
	expect(network.mock.calls.map(([, init]) => init?.headers)).toEqual([undefined]);
});
