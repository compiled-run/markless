import { afterEach, expect, test, vi } from 'vitest';
import { serializeRuntimeAsyncSnapshots } from '@markless/serializer';
import { marklessAskPage } from '../src/fns/ask-page.ts';
import { IN_PLACE_LOCATION_HEADER } from '../src/fns/in-place-headers.ts';
import { PAGE_VALUES_HEADER, PAGE_VALUES_PATH_PREFIX } from '../src/fns/page-values-protocol.ts';

type Asked = {
	readonly url: string;
	readonly ids: readonly string[];
	readonly headers: Headers;
	readonly cache: RequestCache | undefined;
	readonly redirect: RequestRedirect | undefined;
};
const shop = 'https://shop.example';
// The page address and the names a values address holds.
function askOf(href: string) {
	const [, names, page] = new RegExp(`^${shop}${PAGE_VALUES_PATH_PREFIX}/([^/]+)(/.*)$`).exec(href)!;
	return { page: page!, ids: names!.split(',').map((name) => decodeURIComponent(name.replaceAll('~', '%'))) };
}
const at = (pathname: string, search = '') => ({
	origin: shop,
	href: `${shop}${pathname}${search}`,
	pathname,
	search,
	reload: vi.fn(),
	replace: vi.fn(),
});

function answering(values: Record<string, unknown>, asked: Asked[]) {
	vi.stubGlobal('location', at('/orders', '?page=2'));
	vi.stubGlobal('fetch', async (href: string, init: RequestInit) => {
		const { page: url, ids } = askOf(href);
		const headers = new Headers(init.headers);
		asked.push({ url, ids, headers, cache: init.cache, redirect: init.redirect });
		const records = serializeRuntimeAsyncSnapshots(
			ids
				.filter((id) => id in values)
				.map((graphNodeId) => ({
					graphNodeId,
					async: true,
					snapshot: { status: 'fulfilled', version: 1, key: undefined, value: values[graphNodeId] },
				})) as never,
		);
		return Response.json({ address: url, values: records.map(({ graphNodeId, snapshot }) => ({ graphNodeId, snapshot })) });
	});
}

// The running node is the one whose run holds the signal, as the async plane sets it before calling the runner.
function running(graphNodeId: string, controller = new AbortController(), url?: URL) {
	return {
		graph: { read: () => ({ url }), asyncPlane: () => ({ nodes: new Map([[graphNodeId, { controller }]]) }) as never },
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
	expect(asked[0]!.redirect).toBe('manual');
	expect(asked[0]!.ids).toEqual(['computed:rows', 'i:0/computed:total']);
	expect(asked[0]!.headers.has(PAGE_VALUES_HEADER)).toBe(true);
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

test('a value the page no longer shows rejects, and development logs one error naming it', async () => {
	answering({}, []);
	const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
	await expect(marklessAskPage(running('computed:gone'), 'computed:gone')).rejects.toThrow('computed:gone');
	expect(logged).toHaveBeenCalledOnce();
	expect(logged.mock.calls[0]![0]).toContain('/orders?page=2 was asked for the loaded value "gone" (computed:gone)');
	logged.mockRestore();
});

test('a cached document answered instead of the values rejects, naming the address and what it answered', async () => {
	vi.stubGlobal('location', at('/orders'));
	vi.stubGlobal('fetch', async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
	await expect(marklessAskPage(running('computed:rows'), 'computed:rows')).rejects.toThrow('/orders answered 200 text/html');
});

test('a page whose path starts with two slashes asks its own site', async () => {
	const asked: string[] = [];
	vi.stubGlobal('location', at('//other.example/orders'));
	vi.stubGlobal('fetch', async (url: string) => {
		asked.push(url);
		return new Response(null, { status: 404 });
	});
	await expect(marklessAskPage(running('computed:rows'), 'computed:rows')).rejects.toThrow('answered 404');
	expect(asked).toEqual([`${shop}${PAGE_VALUES_PATH_PREFIX}/computed~3Arows//other.example/orders`]);
});

test('the page asks the address its own url names, also while the address bar already names another page', async () => {
	const asked: Asked[] = [];
	answering({ 'computed:rows': 1 }, asked);
	const shown = running('computed:rows', undefined, new URL('https://shop.example/basket?step=1'));
	expect(await marklessAskPage(shown, 'computed:rows')).toBe(1);
	expect(asked.map(({ url }) => url)).toEqual(['/basket?step=1']);
});

test.each([
	['another page', { address: '/sign-in', values: [{ graphNodeId: 'computed:rows', snapshot: { status: 'fulfilled', value: 1 } }] }],
	['another query of the page', { address: '/orders?page=1', values: [] }],
	['no page', { message: 'maintenance' }],
	['nothing', null],
])('a JSON answer from %s rejects, though it may name the same value', async (_, body) => {
	vi.stubGlobal('location', at('/orders'));
	vi.stubGlobal('fetch', async () => Response.json(body));
	await expect(marklessAskPage(running('computed:rows'), 'computed:rows')).rejects.toThrow('/orders answered 200 application/json');
});

const pointing = (location: string) => new Response(null, { headers: { [IN_PLACE_LOCATION_HEADER]: location } });
const settledWithin = (answer: Promise<unknown>) =>
	Promise.race([
		answer.then(
			() => 'answered',
			() => 'rejected',
		),
		new Promise((resolve) => setTimeout(resolve, 20, 'still running')),
	]);

test('queries of the page that redirect to each other reject instead of going round', async () => {
	const asked: string[] = [];
	vi.stubGlobal('location', at('/orders', '?step=1'));
	vi.stubGlobal('fetch', async (url: string) => {
		asked.push(askOf(url).page);
		return pointing(url.endsWith('1') ? '?step=2' : '/orders?step=1');
	});
	await expect(marklessAskPage(running('computed:rows'), 'computed:rows')).rejects.toThrow('/orders?step=1 redirects back to itself');
	expect(asked).toEqual(['/orders?step=1', '/orders?step=2']);
});

test('a redirect to another site loads it in place of this page, and the value keeps what it shows', async () => {
	const here = at('/orders');
	vi.stubGlobal('location', here);
	vi.stubGlobal('fetch', async () => pointing('https://login.example/start'));
	expect(await settledWithin(marklessAskPage(running('computed:rows'), 'computed:rows'))).toBe('still running');
	expect(here.replace.mock.calls).toEqual([['https://login.example/start']]);
});

test('a redirect only the browser can read loads the page address as a document', async () => {
	const here = at('/orders');
	vi.stubGlobal('location', here);
	vi.stubGlobal('fetch', async () => ({ type: 'opaqueredirect', headers: new Headers(), ok: false, status: 0 }));
	expect(await settledWithin(marklessAskPage(running('computed:rows'), 'computed:rows'))).toBe('still running');
	expect(here.reload).toHaveBeenCalledOnce();
});

test('a redirect answered to a superseded run, or after the visitor left the page, takes them nowhere', async () => {
	const here = at('/orders');
	vi.stubGlobal('location', here);
	const controller = new AbortController();
	vi.stubGlobal('fetch', async () => {
		controller.abort();
		return pointing('https://login.example/start');
	});
	expect(await settledWithin(marklessAskPage(running('computed:rows', controller), 'computed:rows'))).toBe('rejected');
	vi.stubGlobal('fetch', async () => {
		here.pathname = '/basket';
		return pointing('https://login.example/start');
	});
	expect(await settledWithin(marklessAskPage(running('computed:rows'), 'computed:rows'))).toBe('still running');
	expect(here.replace).not.toHaveBeenCalled();
});
