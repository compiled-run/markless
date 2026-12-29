import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { serializeRuntimeAsyncSnapshots } from '@markless/serializer';
import { marklessAskPage } from '../src/fns/ask-page.ts';
import { IN_PLACE_LOCATION_HEADER } from '../src/fns/in-place-headers.ts';
import { PAGE_BUILD_ATTRIBUTE, PAGE_VALUES_HEADER, PAGE_VALUES_PATH_PREFIX } from '../src/fns/page-values-protocol.ts';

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

beforeEach(() => {
	vi.stubGlobal('document', { querySelector: () => null });
	vi.stubGlobal('history', { state: null });
});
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

test('an app in a folder of its site asks below that folder', async () => {
	const asked: string[] = [];
	vi.stubGlobal('__MARKLESS_PAGES_FOLDER__', '/shop');
	vi.stubGlobal('location', at('/shop/orders'));
	vi.stubGlobal('fetch', async (url: string) => {
		asked.push(url);
		return new Response(null, { status: 404 });
	});
	await expect(marklessAskPage(running('computed:rows'), 'computed:rows')).rejects.toThrow('answered 404');
	expect(asked).toEqual([`${shop}/shop${PAGE_VALUES_PATH_PREFIX}/computed~3Arows/shop/orders`]);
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

/** A page of build `own` whose server answers as build `served`, in a session that remembers what it loaded again for. */
function builds(own: string | undefined, served: string | undefined, session = new Map<string, string>()) {
	const here = at('/orders', '?page=2');
	vi.stubGlobal('location', here);
	vi.stubGlobal('document', {
		querySelector: (selector: string) =>
			own !== undefined && selector === `script[${PAGE_BUILD_ATTRIBUTE}]` ? { getAttribute: () => own } : null,
	});
	vi.stubGlobal('sessionStorage', {
		getItem: (key: string) => session.get(key) ?? null,
		setItem: (key: string, value: string) => void session.set(key, value),
	});
	vi.stubGlobal('fetch', async (href: string) => {
		const [record] = serializeRuntimeAsyncSnapshots([
			{ graphNodeId: 'computed:rows', async: true, snapshot: { status: 'fulfilled', version: 1, key: undefined, value: ['new'] } },
		] as never);
		return Response.json({
			address: askOf(href).page,
			build: served,
			values: [{ graphNodeId: 'computed:rows', snapshot: record!.snapshot }],
		});
	});
	return { here, session };
}
const ask = () => marklessAskPage(running('computed:rows'), 'computed:rows');

test("an answer of the page's own build is shown, and so is any answer to a page that names no build", async () => {
	for (const own of ['a1', undefined]) {
		const { here } = builds(own, 'a1');
		expect(await ask()).toEqual(['new']);
		expect(here.replace).not.toHaveBeenCalled();
	}
});

test.each(['b2', undefined])('an answer of another build (%s) loads the page instead of being shown, once for each such build', async (served) => {
	const first = builds('a1', served);
	expect(await settledWithin(ask())).toBe('still running');
	expect(first.here.replace.mock.calls).toEqual([[`${shop}/orders?page=2`]]);
	expect(first.here.reload).not.toHaveBeenCalled();
	// The load brought back the old page, as a cache in front of it can.
	const second = builds('a1', served, first.session);
	expect(await ask()).toEqual(['new']);
	expect(second.here.replace).not.toHaveBeenCalled();
	const third = builds('a1', 'c3', first.session);
	expect(await settledWithin(ask())).toBe('still running');
	expect(third.here.replace).toHaveBeenCalledOnce();
});

test('a browser that keeps no session storage shows the values of another build and loads nothing', async () => {
	const { here } = builds('a1', 'b2');
	vi.stubGlobal('sessionStorage', undefined);
	expect(await ask()).toEqual(['new']);
	expect(here.replace).not.toHaveBeenCalled();
});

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
	// reload() would send a page that answered a form its form again.
	expect(here.reload).not.toHaveBeenCalled();
	expect(here.replace.mock.calls).toEqual([[`${shop}/orders`]]);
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

test.each([
	['is on its way takes the visitor nowhere', performance.timeOrigin, false],
	['was dropped by a reload of the tab is followed', performance.timeOrigin - 1000, true],
])('a redirect answered while a pressed link %s', async (_, by, followed) => {
	const here = at('/orders');
	vi.stubGlobal('location', here);
	// The router's entry for the press: it names the page shown until the next one swaps in.
	vi.stubGlobal('history', { state: { __marklessFragment: { id: 'next', x: 0, y: 0, waiting: { by } } } });
	vi.stubGlobal('fetch', async () => pointing('https://login.example/start'));
	expect(await settledWithin(marklessAskPage(running('computed:rows'), 'computed:rows'))).toBe('still running');
	expect(here.replace).toHaveBeenCalledTimes(followed ? 1 : 0);
});

test('an answer of a new build never takes the visitor back to a query they left', async () => {
	const { here } = builds('a1', 'b2');
	const answered = globalThis.fetch;
	vi.stubGlobal('fetch', async (...args: Parameters<typeof fetch>) => {
		here.search = '?page=3';
		here.href = `${shop}/orders?page=3`;
		return answered(...args);
	});
	await settledWithin(marklessAskPage(running('computed:rows'), 'computed:rows'));
	expect(here.replace).not.toHaveBeenCalled();
});
