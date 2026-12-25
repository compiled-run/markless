import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIRST_SECTION } from './first-screen.ts';
import { slugify } from './tooling/highlight-mdx.ts';

describe('the element a page waits for before its first paint', () => {
	// A missing id would make Chrome hold the first paint until the whole document is parsed.
	it('the home page waits for the mug beside its headline', () => {
		expect(readFileSync(new URL('./public/favicon-mug.svg', import.meta.url), 'utf8')).toContain(`id="${FIRST_SECTION['/']}"`);
	});

	it.each(Object.entries(FIRST_SECTION).filter(([pathname]) => pathname !== '/'))('%s has its first section heading %s', (pathname, id) => {
		const file = new URL(`./pages${pathname}.mdx`, import.meta.url);
		const page = readFileSync(existsSync(file) ? file : new URL(`./pages${pathname}/index.mdx`, import.meta.url), 'utf8');
		const first = page.split('\n').find((line) => line.startsWith('## '));
		expect(first).toBeDefined();
		expect(slugify(first!.slice(3).replaceAll('`', ''))).toBe(id);
	});
});
