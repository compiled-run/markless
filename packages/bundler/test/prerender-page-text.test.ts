import { expect, test } from 'vitest';
import { pageInHtml } from '../src/build/prerender.ts';

test('text of the page that means something to String.replace is written as it is', () => {
	const placeholder = '<div id="app"></div>';
	const page = { head: '<title>$& and $$</title>', container: "<div id=\"app\">costs $$5, $' and $`</div>" };
	expect(pageInHtml(`<head></head><body>${placeholder}</body>`, placeholder, page)).toBe(
		`<head>${page.head}</head><body>${page.container}</body>`,
	);
});

test('an index.html without a head tag keeps what the page puts in the head, right before the page', () => {
	const placeholder = '<div id="app"></div>';
	expect(
		pageInHtml(`<!doctype html><title>Shop</title>${placeholder}`, placeholder, {
			head: '<script>saved</script>',
			container: '<main>Shop</main>',
		}),
	).toBe('<!doctype html><title>Shop</title><script>saved</script><main>Shop</main>');
});
