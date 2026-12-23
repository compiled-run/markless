import { expect, test } from 'vitest';
import { recordsOnlyPagesName } from '../src/build/compiled-records.ts';
import { COMPILED_RECORDS_PREFIX } from '../src/served-render-data.ts';

test('records other code imports, or that those records import, are not left to pages alone', () => {
	const id = (name: string) => `${COMPILED_RECORDS_PREFIX}${name}`;
	const modules = new Map([
		['resume', { dependencies: ['runtime'] }],
		['view', { dependencies: [id('menu.tsrx')] }],
		['runtime', { dependencies: [] }],
		[id('page.tsrx'), { dependencies: [id('bar.tsrx'), id('menu.tsrx')] }],
		[id('bar.tsrx'), { dependencies: [] }],
		[id('menu.tsrx'), { dependencies: [id('item.tsrx')] }],
		[id('item.tsrx'), { dependencies: [] }],
	]);
	expect(recordsOnlyPagesName(modules)).toEqual([id('page.tsrx'), id('bar.tsrx')]);
});
