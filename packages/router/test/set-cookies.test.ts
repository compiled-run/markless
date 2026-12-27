import { expect, test } from 'vitest';
import { cookieHeaderAfter } from '../src/vite/runtime/set-cookies.ts';

const page = new URL('https://shop.test/orders/7');
const after = (sent: string | null, set: string | string[], to = '/api/cart') =>
	cookieHeaderAfter(sent, [set].flat(), page, new URL(to, page));

test('a cookie that is set joins the ones sent, and replaces one of its name', () => {
	expect(after(null, 'visitor=9; Path=/')).toBe('visitor=9');
	expect(after('theme=dark', 'visitor=9; Path=/; HttpOnly; Secure; SameSite=Lax')).toBe('theme=dark; visitor=9');
	expect(after('visitor=1; theme=dark', 'visitor=9; Path=/')).toBe('theme=dark; visitor=9');
	expect(after(null, ['visitor=8; Path=/', 'visitor=9; Path=/'])).toBe('visitor=9');
	expect(after('theme=dark', [])).toBe('theme=dark');
});

test('values keep their encoding', () => {
	expect(after('a=x%20y', 'b=p%3Bq; Path=/')).toBe('a=x%20y; b=p%3Bq');
});

test('Max-Age=0 or a past date removes the cookie, and Max-Age decides over Expires', () => {
	expect(after('visitor=1; theme=dark', 'visitor=; Path=/; Max-Age=0')).toBe('theme=dark');
	expect(after('visitor=1', 'visitor=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT')).toBeNull();
	expect(after(null, 'visitor=9; Path=/; Max-Age=60; Expires=Thu, 01 Jan 1970 00:00:00 GMT')).toBe('visitor=9');
});

test('a cookie goes only to addresses under its path', () => {
	expect(after(null, 'a=1; Path=/api')).toBe('a=1');
	expect(after(null, 'a=1; Path=/api', '/apiary')).toBeNull();
	expect(after('a=0', 'a=1; Path=/admin')).toBe('a=0');
	expect(after(null, 'a=1', '/orders/list')).toBe('a=1');
	expect(after(null, 'a=1')).toBeNull();
});

test('a cookie for another domain is refused', () => {
	expect(after(null, 'a=1; Path=/; Domain=shop.test')).toBe('a=1');
	expect(after(null, 'a=1; Path=/; Domain=.shop.test')).toBe('a=1');
	expect(after(null, 'a=1; Path=/; Domain=elsewhere.test')).toBeNull();
});
