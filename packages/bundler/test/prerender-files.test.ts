import { readFile } from 'node:fs/promises';
import { resolve } from 'pathe';
import { expect, test } from 'vitest';
import { prerenderPages } from './helpers/prerender-pages.ts';

const dist = prerenderPages('.markless-prerender-files', [{ page: 'files/Tour.tsui', wake: true }]);

test('a page written at build time shows the folders it and its imports list', async () => {
	const html = await readFile(resolve(await dist('files/Tour.tsui'), 'index.html'), 'utf8');
	expect(html).toMatch(/<h1[^>]*>1<\/h1>/);
	expect(html).toContain('Oslo');
	expect(html).not.toContain('TICKETS SOLD');
});
