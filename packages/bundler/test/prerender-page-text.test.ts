import { expect, test } from 'vitest';
import { pageInHtml } from '../src/build/prerender.ts';

test('text of the page that means something to String.replace is written as it is', () => {
	const placeholder = '<div id="app"></div>';
	const page = { head: '<title>$& and $$</title>', container: "<div id=\"app\">costs $$5, $' and $`</div>" };
	expect(pageInHtml(`<head></head><body>${placeholder}</body>`, placeholder, page)).toBe(
		`<head>${page.head}</head><body>${page.container}</body>`,
	);
});
