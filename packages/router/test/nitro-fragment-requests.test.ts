import { expect, test } from 'vitest';
import { PAGE_VALUES_HEADER, pageValuesPath } from '@markless/web/fns/page-values-protocol';
import { fragmentRequestModule } from '../src/vite/nitro-fragment-requests.ts';

type Rules = Record<string, { isr?: unknown; cache?: unknown }>;
type Event = { url: URL; req: Request & { ip?: string; runtime?: unknown }; res: { headers: Headers } };
type Hook = (...input: never[]) => void;

async function setUp(preset?: string, routeRules?: Rules, baseURL?: string) {
	const options = {
		baseURL,
		virtual: {} as Record<string, string>,
		preset,
		routeRules,
		plugins: [] as string[],
	};
	fragmentRequestModule().setup({ options });
	const hooks: Record<string, Hook[]> = {};
	const source = options.virtual[options.plugins[0]!]!;
	const plugin = (await import(`data:text/javascript,${encodeURIComponent(source)}`)) as {
		default: (app: object) => void;
	};
	plugin.default({
		hooks: { hook: (name: string, hook: Hook) => (hooks[name] ??= []).push(hook) },
	});
	return {
		options,
		run: (name: 'request' | 'response', ...input: unknown[]) =>
			hooks[name]!.forEach((hook) => hook(...(input as never[]))),
	};
}

const valuesOf = (path: string) => `https://shop.example${pageValuesPath(['computed:rows'], path)}`;
const eventOf = (req: Request): Event => ({
	url: new URL(req.url),
	req,
	res: { headers: new Headers() },
});

test('a values request is guarded as its page, and skips the route-rule cache with or without the header', async () => {
	const { run } = await setUp();
	for (const headers of [{ [PAGE_VALUES_HEADER]: '1' }, {}]) {
		const event = eventOf(new Request(valuesOf('/orders?page=2'), { headers }));
		run('request', event);
		expect(event.url.href).toBe('https://shop.example/orders?page=2');
		expect(event.req.headers.has('range')).toBe(true);
	}
	const page = eventOf(
		new Request('https://shop.example/orders', { headers: { [PAGE_VALUES_HEADER]: '1' } }),
	);
	run('request', page);
	expect(page.req.headers.has('range')).toBe(false);
});

test("a request whose headers cannot be written, as on Cloudflare, is replaced and keeps its platform bindings and the visitor's address", async () => {
	const { run } = await setUp();
	const sent = new Request(valuesOf('/orders'), {
		headers: { [PAGE_VALUES_HEADER]: '1', cookie: 'a=1' },
	});
	const headers = new Headers(sent.headers);
	headers.set = () => {
		throw new TypeError("Can't modify immutable headers.");
	};
	Object.defineProperty(sent, 'headers', { value: headers });
	const event = eventOf(Object.assign(sent, { ip: '203.0.113.7', runtime: { name: 'cloudflare' } }));
	run('request', event);
	expect(event.req).not.toBe(sent);
	expect(event.req.url).toBe(sent.url);
	expect(event.req.runtime).toEqual({ name: 'cloudflare' });
	expect(event.req.ip).toBe('203.0.113.7');
	expect([...event.req.headers.keys()].toSorted()).toEqual([
		'cookie',
		'range',
		PAGE_VALUES_HEADER,
	]);
});

test('no header of a page lets a cache keep a values answer, while the page keeps its own', async () => {
	const { run } = await setUp();
	const answer = () =>
		new Response('{}', {
			headers: { 'cache-control': 'public, s-maxage=60', 'cdn-cache-control': 'max-age=60' },
		});
	const values = eventOf(
		new Request(valuesOf('/orders'), { headers: { [PAGE_VALUES_HEADER]: '1' } }),
	);
	run('request', values);
	const kept = answer();
	run('response', kept, values);
	expect(kept.headers.get('cache-control')).toBe('no-store');
	expect(kept.headers.has('cdn-cache-control')).toBe(false);
	const page = eventOf(new Request('https://shop.example/orders'));
	run('request', page);
	const untouched = answer();
	run('response', untouched, page);
	expect(untouched.headers.get('cache-control')).toBe('public, s-maxage=60');
});

test('on Vercel, values addresses stay out of a cached route that covers them', async () => {
	const rule = '/_markless/values/**';
	expect((await setUp('vercel', { '/**': { isr: true } })).options.routeRules).toHaveProperty(
		[rule],
		{ isr: false },
	);
	expect((await setUp('vercel', { '/**': {} })).options.routeRules).not.toHaveProperty([rule]);
	expect(
		(await setUp('node-server', { '/**': { isr: true } })).options.routeRules,
	).not.toHaveProperty([rule]);
});

test('under a base, a values request below the folder is guarded as its page, and another folder\'s is not', async () => {
	const { run } = await setUp(undefined, undefined, '/shop/');
	const headers = { [PAGE_VALUES_HEADER]: '1' };
	const ask = (folder: string) =>
		eventOf(new Request(`https://site.example${pageValuesPath(['computed:rows'], '/shop/orders', folder)}`, { headers }));
	const below = ask('/shop');
	run('request', below);
	expect(below.url.pathname).toBe('/shop/orders');
	expect(below.req.headers.has('range')).toBe(true);
	const response = new Response(null, { headers: { 'cache-control': 'max-age=60' } });
	run('response', response, below);
	expect(response.headers.get('cache-control')).toBe('no-store');
	const outside = ask('');
	run('request', outside);
	expect(outside.url.pathname).toContain('/_markless/values/');
});

test("under a base, a fragment request and its redirect stay in the app's folder", async () => {
	const { run } = await setUp(undefined, undefined, '/shop/');
	const event = eventOf(new Request('https://site.example/shop/_markless/fragment/shop/orders?page=2'));
	run('request', event);
	expect(event.url.href).toBe('https://site.example/shop/orders?page=2');
	const response = new Response(null, { status: 303, headers: { location: '/shop/sign-in' } });
	run('response', response, event);
	expect(response.headers.get('location')).toBe(
		'https://site.example/shop/_markless/fragment/shop/sign-in',
	);
});
