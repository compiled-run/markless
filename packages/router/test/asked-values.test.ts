import { expect, test } from 'vitest';
import { IN_PLACE_LOCATION_HEADER } from '@markless/web/fns/in-place-headers';
import { PAGE_VALUES_HEADER } from '@markless/web/fns/page-values-protocol';
import { answerAskedValues, asksForValues } from '../src/vite/runtime/asked-values.ts';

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

test('only a GET that carries the header asks for values', () => {
	const headers = { [PAGE_VALUES_HEADER]: 'computed%3Arows' };
	expect(asksForValues(new Request(page, { headers }))).toBe(true);
	expect(asksForValues(new Request(page, { method: 'POST', headers }))).toBe(false);
	expect(asksForValues(new Request(page))).toBe(false);
	expect(asksForValues(undefined)).toBe(false);
});
