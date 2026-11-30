import { expect, test } from 'vitest';
import {
	isPageParts,
	PAGE_PARTS_HEADER,
	sharedValuesBody,
	sharedValuesOf,
} from '../src/vite/runtime/page-parts.ts';

const parts = {
	version: '1.0.0',
	base: '/cart/',
	importMap: { imports: { '@markless/c/a': '/cart/build/a.js' } },
	head: '',
	html: '<aside></aside>',
	data: [],
	run: [],
	locators: [],
};

test('an answer is page parts only when it holds every part a joining page reads', () => {
	expect(isPageParts(parts)).toBe(true);
	for (const key of Object.keys(parts)) {
		const { [key as keyof typeof parts]: _, ...missing } = parts;
		expect(isPageParts(missing)).toBe(false);
	}
	expect(isPageParts({ ...parts, importMap: { imports: { a: 1 } } })).toBe(false);
	expect(isPageParts({ ...parts, locators: [null] })).toBe(false);
	expect(isPageParts({ ...parts, containerId: 123 })).toBe(false);
	expect(isPageParts({ ...parts, locators: [{ index: 2, hostNodeId: 'h1', tagName: 'p' }] })).toBe(true);
	expect(isPageParts(null)).toBe(false);
});

const post = (body: string) =>
	new Request('http://app.test/', { method: 'POST', headers: { [PAGE_PARTS_HEADER]: '1' }, body });

test('shared() values cross as served state cells do, and come back as the values sent', async () => {
	const values = new Map<string, unknown>([['shared:s#cart/state:c', { count: 3, at: new Date(0) }]]);
	expect(await sharedValuesOf(post(sharedValuesBody(values)))).toEqual(values);
	expect(await sharedValuesOf(post(''))).toBeUndefined();
});

test('values that are not served state are refused before any is decoded', async () => {
	const forged = { version: 1, root: { $ref: 0 }, records: [{ id: 0, type: 'array-buffer', bytes: { length: 1e9 } }] };
	await expect(sharedValuesOf(post(JSON.stringify({ shared: [['id', forged]] })))).rejects.toThrow();
	await expect(sharedValuesOf(post(JSON.stringify({ shared: 'all' })))).rejects.toThrow();
	await expect(sharedValuesOf(post(' '.repeat((1 << 20) + 1)))).rejects.toThrow(/exceed/);
});
