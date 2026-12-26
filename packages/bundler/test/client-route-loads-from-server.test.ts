import { expect, test } from 'vitest';
import { clientRouteLoadsFromServer } from '../src/virtual-ids.ts';

function loaded(address: string, base: string): string | undefined {
	const at = new URL(address);
	let replaced: string | undefined;
	const location = { href: at.href, hash: at.hash, origin: at.origin, replace: (href: string) => (replaced = href) };
	const body = clientRouteLoadsFromServer()
		.replaceAll('import.meta.env.BASE_URL', JSON.stringify(base))
		.replace(/^export default .*$/m, '');
	new Function('location', body)(location);
	return replaced && new URL(replaced).href;
}

test.each([
	['https://shop.test/#/orders?page=2', '/', 'https://shop.test/orders?page=2'],
	['https://shop.test/app/#/orders', '/app/', 'https://shop.test/app/orders'],
	['https://shop.test/app/#/orders', '/app', 'https://shop.test/app/orders'],
	['https://shop.test/#/orders', './', 'https://shop.test/orders'],
	['https://shop.test/#/orders', 'https://files.test/', 'https://shop.test/orders'],
	['https://shop.test/orders', '/', 'https://shop.test/orders'],
])('%s with base %s loads %s', (address, base, expected) => {
	expect(loaded(address, base)).toBe(expected);
});

test.each(['#//orders.test/x', '#/\\orders.test', '#/\\/orders.test/x', '#///orders.test'])('%s loads an address of this app', (hash) => {
	expect(new URL(loaded(`https://shop.test/${hash}`, '/')!).origin).toBe('https://shop.test');
});
