import { expect, test } from 'vitest';
import { createProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';
import {
	checkAgainstBase,
	findRuleBreaks,
	MAPPER_FILE_ACCESS,
	remainingOf,
} from './source-rules.ts';

async function findings(files: Record<string, string>, hostFile: string | null = null) {
	const graph = await createProjectGraph({
		files: new Map(Object.entries(files)),
		tracked: new Set(Object.keys(files)),
		packages: [],
	});
	return findRuleBreaks(graph, hostFile);
}
const remaining = async (files: Record<string, string>, hostFile?: string) =>
	remainingOf(await findings(files, hostFile));

test('every way to load a Node module counts, with or without node:', async () => {
	expect(
		await remaining({
			'packages/a/src/static.ts':
				"import { join } from 'node:path';\nexport const at = join('a');\n",
			'packages/a/src/bare.ts':
				"import fs from 'fs';\nexport const read = fs.readFileSync;\n",
			'packages/a/src/subpath.ts': "import 'fs/promises';\n",
			'packages/a/src/dynamic.ts': "export const os = () => import('node:os');\n",
			'packages/a/src/required.cjs': "module.exports = require('zlib');\n",
			'packages/a/src/typed.ts':
				"import type { Server } from 'node:http';\nexport type S = Server;\n",
			'packages/a/src/query.ts': "export type Stats = import('node:fs').Stats;\n",
			'packages/a/src/barrel.ts':
				"export { join } from 'node:path';\nexport * from 'node:url';\n",
		}),
	).toEqual({
		'packages/a/src/barrel.ts': { node: ['node:path', 'node:url'] },
		'packages/a/src/bare.ts': { node: ['fs'] },
		'packages/a/src/dynamic.ts': { node: ['node:os'] },
		'packages/a/src/query.ts': { node: ['node:fs'] },
		'packages/a/src/required.cjs': { node: ['zlib'] },
		'packages/a/src/static.ts': { node: ['node:path'] },
		'packages/a/src/subpath.ts': { node: ['fs/promises'] },
		'packages/a/src/typed.ts': { node: ['node:http'] },
	});
});

test("a Node global counts when it is the host's own, however it is reached", async () => {
	expect(
		await remaining({
			'packages/a/src/plain.ts':
				"export const cwd = process.cwd();\nexport const b = Buffer.from('a');\nexport const at = [__dirname, __filename];\n",
			'packages/a/src/guarded.ts': "export const node = typeof process !== 'undefined';\n",
			'packages/a/src/declared.ts':
				'declare const process: { cwd(): string };\nexport const cwd = process.cwd();\n',
			'packages/a/src/member.ts':
				"export const env = (globalThis as { process?: object }).process;\nexport const b = globalThis['Buffer'];\n",
			'packages/a/src/taken.ts':
				'const { process } = globalThis;\nexport const it = process;\n',
		}),
	).toEqual({
		'packages/a/src/declared.ts': { node: ['process'] },
		'packages/a/src/guarded.ts': { node: ['process'] },
		'packages/a/src/member.ts': { node: ['Buffer', 'process'] },
		'packages/a/src/plain.ts': { node: ['Buffer', '__dirname', '__filename', 'process'] },
		'packages/a/src/taken.ts': { node: ['process'] },
	});
});

test("the fs a bundler hands a plugin is Node's, so it counts too", async () => {
	expect(
		await remaining({
			'packages/a/src/plugin.ts':
				'export const plugin = {\n\tbuildStart(this: { fs: object }) { return this.fs; },\n};\n',
			'packages/a/src/taken.ts':
				'export function load(this: { fs: object }) {\n\tconst { fs } = this;\n\treturn fs;\n}\n',
			'packages/a/src/own.ts':
				'export const at = (host: { fs: object }) => host.fs;\nexport function f(this: { fsa: 1 }) { return this.fsa; }\n',
		}),
	).toEqual({
		'packages/a/src/plugin.ts': { node: ['this.fs'] },
		'packages/a/src/taken.ts': { node: ['this.fs'] },
	});
});

test('Record<string, unknown> is the same open shape under another name', async () => {
	expect(
		await remaining({
			'packages/a/src/record.ts': [
				'export type Open = Record<string, unknown>;',
				'export interface Wider extends Record<string, unknown> { type: string }',
				'export const list: ReadonlyArray<Readonly<Record<string, unknown>>> = [];',
				'export type Fine = Record<string, string> | Record<number, unknown>;',
			].join('\n'),
			'packages/a/src/own.ts':
				'type Record<K, V> = readonly [K, V];\nexport type Pair = Record<string, unknown>;\n',
		}),
	).toEqual({ 'packages/a/src/record.ts': { openShape: 3 } });
});

test('a name, a string or a file that only looks like Node does not count', async () => {
	expect(
		await remaining({
			'packages/a/src/own.ts':
				"export function run(process: () => void) { process(); }\nconst Buffer = 1;\nexport const job = { process: Buffer };\nexport const text = 'node:fs process';\n// import 'node:fs'\n",
			'packages/a/src/path.ts': 'export const join = 1;\n',
			'packages/a/src/uses-own-file.ts':
				"import { join } from './path.ts';\nimport { resolve } from 'pathe';\nexport const all = [join, resolve];\n",
		}),
	).toEqual({});
});

test('tests, scripts, create-markless and the host file may use Node; their types still count', async () => {
	const files = {
		'packages/a/test/a.test.ts': "import 'node:fs';\n",
		'packages/a/src/a.test.ts': "import 'node:fs';\nexport let a: any;\n",
		'packages/headless/components/src/b.browser.ts': "import 'node:fs';\n",
		'scripts/x.ts': "import 'node:fs';\n",
		'packages/a/fixtures/app/src/x.ts': "import 'node:fs';\n",
		'packages/cli/src/create.ts': "import 'node:fs';\nexport let a: any;\n",
		'packages/a/src/host.ts': "import 'node:worker_threads';\nexport let a: any;\n",
	};
	expect(await remaining(files, 'packages/a/src/host.ts')).toEqual({
		'packages/a/src/host.ts': { any: 1 },
		'packages/cli/src/create.ts': { any: 1 },
	});
	expect((await remaining(files))['packages/a/src/host.ts']).toEqual({
		node: ['node:worker_threads'],
		any: 1,
	});
});

test('the content mapper may read the disk in its host file, and use no other Node module', async () => {
	const reads = "import 'node:fs';\nimport 'node:fs/promises';\nexport let a: any;\n";
	expect(
		await remaining({
			[MAPPER_FILE_ACCESS.file]: reads,
			'packages/compiler/src/content-mapper/project.ts': reads,
		}),
	).toEqual({
		[MAPPER_FILE_ACCESS.file]: { node: ['node:fs/promises'], any: 1 },
		'packages/compiler/src/content-mapper/project.ts': {
			node: ['node:fs', 'node:fs/promises'],
			any: 1,
		},
	});
});

test('loose types are counted from the syntax tree, a cast with its reason included', async () => {
	expect(
		await remaining({
			'packages/a/src/types.ts': [
				'export let a: any;',
				'export const list: Array<any> = [];',
				'export const one = a as unknown as string; // the host types this wrong',
				'export const two = (a as unknown) as string;',
				'export const three = <string>(<unknown>a);',
				'export type Open = { type?: string; [key: string]: unknown };',
				'export interface AlsoOpen { readonly [name: string]: unknown }',
			].join('\n'),
			'packages/a/src/view.tsui':
				'export function View({ item }: { item: any }) @{\n\t<p>{(item as unknown as { name: string }).name}</p>\n}\n',
			'packages/a/src/fine.ts': [
				"export const any = 'as unknown as any';",
				'export const outside = (value: unknown) => value as string;',
				'export type Known = { [key: string]: number };',
				'export type ById = { [key: number]: unknown };',
				'export type Mapped<T> = { [K in keyof T]: unknown };',
			].join('\n'),
		}),
	).toEqual({
		'packages/a/src/types.ts': { any: 2, asUnknownAs: 3, openShape: 2 },
		'packages/a/src/view.tsui': { any: 1, asUnknownAs: 1 },
	});
});

/** The files a change leaves with more than they may have, given each changed file's source before and after. */
async function worse(before: Record<string, string>, after: Record<string, string>) {
	const had = await remaining(before);
	const all = Object.fromEntries(Object.keys(before).map((path) => [path, had[path] ?? {}]));
	return checkAgainstBase(await findings(after), all).map(({ file, line }) => `${file}:${line}`);
}

test('a changed file may keep what it had; anything more fails', async () => {
	const old = "import 'node:fs';\nexport let a: any;\n";
	expect(await worse({ 'packages/a/src/a.ts': old }, { 'packages/a/src/a.ts': old })).toEqual([]);
	expect(
		await worse(
			{ 'packages/a/src/a.ts': old },
			{ 'packages/a/src/a.ts': `${old}import 'node:os';\nexport let b: any;\n` },
		),
	).toEqual(['packages/a/src/a.ts:3', 'packages/a/src/a.ts:4']);
	expect(
		await worse(
			{ 'packages/a/src/a.ts': '' },
			{ 'packages/a/src/a.ts': 'export let a: any;\n' },
		),
	).toEqual(['packages/a/src/a.ts:1']);
});

test('one kind gone does not pay for another, nor does another file for an old one', async () => {
	expect(
		await worse(
			{ 'packages/a/src/a.ts': 'export let a: any;\n', 'packages/a/src/b.ts': '' },
			{
				'packages/a/src/a.ts': 'export type Open = Record<string, unknown>;\n',
				'packages/a/src/b.ts': 'export let a: any;\n',
			},
		),
	).toEqual(['packages/a/src/a.ts:1', 'packages/a/src/b.ts:1']);
});

test('a file that got better needs nothing else', async () => {
	expect(
		await worse(
			{ 'packages/a/src/a.ts': "import 'node:fs';\nexport let a: any;\n" },
			{ 'packages/a/src/a.ts': 'export let a: string;\n' },
		),
	).toEqual([]);
});

test('a new file starts at zero, but may hold what the change took out of other files', async () => {
	const two = "import 'node:fs';\nexport let a: any;\nexport let b: any;\n";
	const one = "import 'node:fs';\nexport let a: any;\n";
	expect(await worse({}, { 'packages/a/src/new.ts': 'export let a: any;\n' })).toEqual([
		'packages/a/src/new.ts:1',
	]);
	expect(
		await worse(
			{ 'packages/a/src/a.ts': two },
			{ 'packages/a/src/a.ts': 'export let a: any;\n', 'packages/a/src/half.ts': one },
		),
	).toEqual([]);
	expect(
		await worse(
			{ 'packages/a/src/gone.ts': one },
			{ 'packages/a/src/x.ts': one, 'packages/a/src/y.ts': 'export let a: any;\n' },
		),
	).toEqual(['packages/a/src/y.ts:1']);
});
