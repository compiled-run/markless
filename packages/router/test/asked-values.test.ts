import { expect, test } from 'vitest';
import { IN_PLACE_LOCATION_HEADER } from '@markless/web/fns/in-place-headers';
import { PAGE_VALUES_HEADER, pageValuesPath } from '@markless/web/fns/page-values-protocol';
import { answerAskedValues, askedGraphNodeIds, asksForValues, valuesAddress, visitPage } from '../src/vite/runtime/asked-values.ts';

const page = new URL('https://shop.example/orders');
const redirect = (status: number, location: string) =>
	new Response('{"values":["private"]}', {
		status,
		headers: { location, 'set-cookie': 'session=; Max-Age=0', 'content-length': '22' },
	});

test.each([301, 302, 303, 307, 308])(
	'a %s answered to a page asking for its values names its location, keeps its cookies and drops its body',
	async (status) => {
		const answer = answerAskedValues(page, redirect(status, '/sign-in'));
		expect(answer.status).toBe(200);
		expect(answer.headers.get(IN_PLACE_LOCATION_HEADER)).toBe('/sign-in');
		expect(answer.headers.get('location')).toBeNull();
		expect(answer.headers.getSetCookie()).toEqual(['session=; Max-Age=0']);
		expect(await answer.text()).toBe('');
	},
);

test('any other answer, and a redirect that is not to a web address, is left as it is', () => {
	for (const answer of [new Response('ok'), new Response(null, { status: 401 }), redirect(302, 'javascript:alert(1)'), undefined])
		expect(answerAskedValues(page, answer)).toBe(answer);
});

const asking = (graphNodeIds: readonly string[], page: URL) =>
	new URL(page.origin + pageValuesPath(graphNodeIds, page.pathname) + page.search);

test('only a GET of a values address that carries the header asks for values', () => {
	const headers = { [PAGE_VALUES_HEADER]: '1' };
	const address = asking(['computed:rows'], page);
	expect(asksForValues(new Request(address, { headers }))).toBe(true);
	expect(asksForValues(new Request(address, { method: 'POST', headers }))).toBe(false);
	expect(asksForValues(new Request(address))).toBe(false);
	expect(asksForValues(new Request(page, { headers }))).toBe(false);
	expect(asksForValues(undefined)).toBe(false);
});

test.each([
	[['computed:rows'], '/orders?page=2'],
	[['i:0/computed:total', 'a,b', '50%', '~x', 'é'], '/'],
	[['computed:rows'], '//other.example/orders'],
])('a values address gives back its names %j and its page %s', (ids, path) => {
	const url = asking(ids, new URL(`https://shop.example${path}`));
	expect(url.pathname).not.toContain('%');
	const { page: named, names } = valuesAddress(url)!;
	expect(named.origin + named.pathname + named.search).toBe(`https://shop.example${path}`);
	expect([...askedGraphNodeIds(names)!]).toEqual(ids);
});

test('under a base only an address below its folder asks for values', () => {
	const prefix = '/shop/_markless/values';
	const headers = { [PAGE_VALUES_HEADER]: '1' };
	const below = new URL(page.origin + pageValuesPath(['computed:rows'], '/shop/orders', '/shop'));
	expect(valuesAddress(below, prefix)!.page.pathname).toBe('/shop/orders');
	expect(asksForValues(new Request(below, { headers }), prefix)).toBe(true);
	const outside = asking(['computed:rows'], page);
	expect(valuesAddress(outside, prefix)).toBeUndefined();
	expect(asksForValues(new Request(outside, { headers }), prefix)).toBe(false);
});

test('a page address, and a fragment address, are not values addresses, and a malformed name is refused', () => {
	expect(valuesAddress(page)).toBeUndefined();
	expect(valuesAddress(new URL('https://shop.example/_markless/fragment/orders'))).toBeUndefined();
	expect(valuesAddress(new URL('https://shop.example/_markless/values/a'))!.page.pathname).toBe('/');
	expect(askedGraphNodeIds('~E0~A4~A')).toBeUndefined();
});

test('a visit to a values address goes to its page on the same site', () => {
	expect(visitPage(new URL('https://shop.example/orders?page=2')).headers.get('location')).toBe('/orders?page=2');
	expect(visitPage(new URL('https://shop.example//other.example/x')).headers.get('location')).toBe('/other.example/x');
});
