import { expect, test } from 'vitest';
import { pageHint } from '../../src/vite/nitro-dev-page-hint.ts';

test('a component file where a page was meant is named with the page to rename it to', () => {
	expect(pageHint('/shop', ['pages/index.tsui', 'pages/shop.tsx'])).toBe(
		'`pages/shop.tsx` is not a page. Pages end in `.tsui`, `.mdx` or `.md`; rename it to `pages/shop.tsui`.',
	);
	expect(pageHint('/shop/7/', ['pages/shop/[id].jsx'])).toContain('rename it to `pages/shop/[id].tsui`');
	expect(pageHint('/about', ['pages/shop.tsx', 'pages/notes.ts'])).toBeUndefined();
});

test('a page whose capital letters differ from the address says where it answers', () => {
	expect(pageHint('/shop', ['pages/Shop.tsui'])).toBe(
		'`pages/Shop.tsui` answers at `/Shop`. Capital letters count; for `/shop`, rename it to `shop.tsui`.',
	);
	expect(pageHint('/shop/7', ['pages/Shop/[id].tsui'])).toBe(
		'`pages/Shop/[id].tsui` answers at `/Shop/[id]`. Capital letters count; for `/shop/7`, rename it to `pages/shop/[id].tsui`.',
	);
	expect(pageHint('/shop', ['pages/Shop/index.mdx'])).toContain('rename it to `pages/shop/index.mdx`');
	expect(pageHint('/about', ['pages/Shop.tsui', 'pages/404.tsui', 'pages/[broken.tsui'])).toBeUndefined();
});
