import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import {
	importedFunctionWrites,
	missingFunctionWriteSources,
} from '../src/hooks/function-writes.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';
import { createModuleSources } from '../src/module-sources.ts';
import { runtimeHost } from '../src/runtime-host.ts';

const dir = mkdtempSync(join(tmpdir(), 'markless-function-writes-'));
const helperFile = join(dir, 'shelf.ts');
writeFileSync(
	helperFile,
	`export function shelve(book: { place: string; tags: string[] }, place: string) {
	book.place = place;
	book.tags.push(place);
}
`,
);
const packageFile = join(dir, 'node_modules', 'pkg', 'index.js');
mkdirSync(join(dir, 'node_modules', 'pkg'), { recursive: true });
writeFileSync(packageFile, `export function shelve(book) { book.place = 'x'; }\n`);

const watched: string[] = [];
const context = {
	resolve: async (specifier: string) =>
		specifier === './shelf.ts' ? helperFile : specifier === 'pkg' ? packageFile : null,
	addWatchFile: (file: string) => watched.push(file),
} as unknown as LinkResolveContext;

test('a project module is read for what each export writes, and a package or unresolved import is not', async () => {
	const writes = await importedFunctionWrites(
		context,
		createModuleSources(runtimeHost),
		join(dir, 'Page.tsui'),
		['./shelf.ts', 'pkg', './missing.ts'],
		['./shelf.ts', 'pkg', './missing.ts'].map((source) => ({ source, localName: 'shelve', kind: 'named', importedName: 'shelve' }) as const),
	);

	expect(writes).toEqual({
		'./shelf.ts': { shelve: { parameters: [[{ path: ['place'] }, { path: ['tags'] }], []] } },
		pkg: {},
		'./missing.ts': {},
	});
	expect(watched).toEqual([helperFile]);
	expect(missingFunctionWriteSources(['./shelf.ts', './other.ts'], writes)).toEqual([
		'./other.ts',
	]);
});

const files = {
	'things.ts': `export const hi = () => 'Ada';
export class Point { x = 1; move() { this.x++; } }
export const user = { name: 'Ada' };
export default function main() { return 'Main'; }`,
	'star.ts': `export * from './things.ts';`,
	'named.ts': `export { hi as greet, default as main } from './things.ts';`,
	'whole.ts': `export * as things from './things.ts';`,
	'imported.ts': `import { hi } from './things.ts';
import * as things from './star.ts';
export { hi };
export const again = hi;
export const tools = { hi, name: 'Ada', deep: [things.Point] };
export const user = { user: things.user };
export default { hi };`,
	'here.ts': `export * from './there.ts';
export const here = () => 1;`,
	'there.ts': `import { here } from './here.ts';
export * from './here.ts';
export const there = { here };`,
	'lost.ts': `export { loop } from './lost.ts';
export * as self from './lost.ts';`,
	'hides.ts': `export * from './things.ts';
export const hi = 'Ada';`,
	'types.ts': `export type { Point } from './things.ts';`,
	'packed.ts': `export { shelve } from 'pkg';`,
};
for (const [name, source] of Object.entries(files)) writeFileSync(join(dir, name), source);
const siblings = {
	resolve: async (specifier: string) =>
		specifier === 'pkg' ? packageFile : join(dir, specifier),
} as unknown as LinkResolveContext;

const HI = { parameters: [] };
const POINT = {
	parameters: [],
	rest: [{ path: [], assumed: true }],
	changingMethods: ['move'],
};

test.each([
	['export *', './star.ts', ['hi', 'Point', 'user', 'default'], { hi: HI, Point: POINT }],
	['a name of its own', './named.ts', ['greet', 'main', 'hi'], { greet: HI, main: HI }],
	['export * as', './whole.ts', ['things'], { things: { members: { hi: HI, Point: POINT, default: HI } } }],
	['an import', './imported.ts', ['hi', 'again', 'user'], { hi: HI, again: HI }],
	[
		'an object',
		'./imported.ts',
		['tools', 'default'],
		{
			tools: { members: { hi: HI, deep: { members: { 0: POINT } } } },
			default: { members: { hi: HI } },
		},
	],
	['files that import each other', './there.ts', ['here', 'there'], { here: HI, there: { members: { here: HI } } }],
	['a file that passes on its own names', './lost.ts', ['loop'], {}],
	['a name of the file that hides one', './hides.ts', ['Point'], { Point: POINT }],
	['a type', './types.ts', ['Point'], {}],
	['a package', './packed.ts', ['shelve'], {}],
])('a function or class is found through %s', async (_, source, names, found) => {
	const writes = await importedFunctionWrites(
		siblings,
		createModuleSources(runtimeHost),
		join(dir, 'Page.tsui'),
		[source],
		names.map((importedName) => ({ source, localName: importedName, kind: 'named', importedName })),
	);
	expect(writes[source]).toEqual(found);
});

test('a namespace import is told of every function and class, also those passed on', async () => {
	const writes = await importedFunctionWrites(
		siblings,
		createModuleSources(runtimeHost),
		join(dir, 'Page.tsui'),
		['./star.ts', './here.ts'],
		['./star.ts', './here.ts'].map((source) => ({ source, localName: 'all', kind: 'namespace' })),
	);
	expect(writes).toEqual({
		'./star.ts': { hi: HI, Point: POINT },
		'./here.ts': { here: HI, there: { members: { here: HI } } },
	});
});

test('only the files a used name leads through are read', async () => {
	const read: string[] = [];
	await importedFunctionWrites(
		{ ...siblings, addWatchFile: (file: string) => read.push(file) } as LinkResolveContext,
		createModuleSources(runtimeHost),
		join(dir, 'Page.tsui'),
		['./hides.ts'],
		[{ source: './hides.ts', localName: 'gone', kind: 'named', importedName: 'gone', typeOnly: true }],
	);
	expect(read).toEqual([]);
});
