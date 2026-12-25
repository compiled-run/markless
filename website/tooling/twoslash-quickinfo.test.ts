import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { createQuickInfoService, recordQuickInfoInputs } from './twoslash-quickinfo.ts';

const fences = (file: string) =>
	[
		...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(
			/^```tsrx\n([\s\S]*?)^```/gm,
		),
	].map((match) => match[1]!.replace(/\n+$/, ''));
const cups = fences('./fixtures/state-cups.mdx').find((text) => text.includes('function Cups()'))!;
const gridlist = fences('./fixtures/gridlist.mdx');
const files = gridlist.find((text) => text.includes('function Files()'))!;
const multiple = gridlist.find((text) => text.startsWith('<gridlist.root multiple'))!;
const wrap = gridlist.find((text) => text.startsWith('<gridlist.root wrap'))!;

const reads: string[] = [];
let coldMs = 0;

// The language server is shared and loads each package's types once (1.3 to 6 s on an M-series laptop): pay that here.
beforeAll(async () => {
	recordQuickInfoInputs({
		read: (path) => reads.push(path),
		fileExists() {},
		directoryExists() {},
		realpath() {},
		unrepeatable() {},
	});
	const start = performance.now();
	await createQuickInfoService().queryFence(
		"import { state } from '@markless/core';\nimport { gridlist } from '@markless/ui';\nexport const warm = [state, gridlist];",
		'tsrx',
	);
	coldMs = performance.now() - start;
}, 60_000);

afterAll(() => recordQuickInfoInputs(undefined));

test.each([cups, files])('incomplete fences do not reuse the preceding document: %s', async (prior) => {
	const service = createQuickInfoService();
	expect((await service.queryFence(prior, 'tsrx')).length).toBeGreaterThan(0);
	const first = await service.queryFence(multiple, 'tsrx');
	expect(first).toEqual([]);
	expect(await service.queryFence(wrap, 'tsrx')).toEqual([]);
	expect(await service.queryFence(multiple, 'tsrx')).toBe(first);
});

test('different incomplete tags and two callers keep their own fence results', async () => {
	const first = createQuickInfoService(),
		second = createQuickInfoService();
	const source = `import { state as cell } from '@markless/core';
export default function Thermometer() @{
 let temperature=cell(23);
 <output>{temperature}</output>
}`;
	const expected = await first.queryFence(source, 'tsrx');
	expect(expected.some((info) => info.signature.includes('Thermometer'))).toBe(true);
	expect(await second.queryFence('<weather.reading degrees={temperature}>', 'tsrx')).toEqual([]);
	expect(await first.queryFence(source, 'tsrx')).toEqual(expected);
	expect(await second.queryFence(source, 'tsrx')).toEqual(expected);
});

test('valid imported property documentation and source spans remain available', async () => {
	const service = createQuickInfoService();
	const infos = await service.queryFence(files, 'tsrx');
	const info = infos.find(
		(entry) => files.slice(entry.start, entry.start + entry.length) === 'multiple',
	);
	expect(info?.signature).toContain('boolean');
	expect(info?.doc).toBe(
		'Several rows can be picked at once. Writing it also makes the list selectable.',
	);
	for (const entry of infos) {
		expect(entry.start).toBeGreaterThanOrEqual(0);
		expect(entry.start + entry.length).toBeLessThanOrEqual(files.length);
	}
	expect(await service.queryFence('unknownIdentifier;', 'unsupported')).toEqual([]);
});

test('a previous synthetic root cannot supply a global to another fence', async () => {
	const first = createQuickInfoService(),
		second = createQuickInfoService();
	await first.queryFence('const priorFenceOnly = 73;', 'tsrx');
	const infos = await second.queryFence('priorFenceOnly;', 'tsrx');
	expect(infos.some((info) => info.signature.includes('73'))).toBe(false);
	expect(infos.some((info) => info.signature.includes('const priorFenceOnly'))).toBe(false);
});

test('explicit global declarations remain isolated to their fence', async () => {
	const service = createQuickInfoService();
	const original = await service.queryFence(
		'export {}; declare global { var declaredFenceValue: "fence-only"; } declaredFenceValue;',
		'tsrx',
	);
	expect(original.some((info) => info.signature.includes('fence-only'))).toBe(true);
	const next = await service.queryFence('declaredFenceValue;', 'tsrx');
	expect(next.some((info) => info.signature.includes('fence-only'))).toBe(false);
});

test('switching fences keeps the imported types loaded', async () => {
	const service = createQuickInfoService();
	await service.queryFence('const unrelatedValue = 10;', 'tsrx');
	expect(reads.some((path) => path.includes('packages/core/'))).toBe(true);
	const before = reads.length;
	const start = performance.now();
	const infos = await service.queryFence(
		"import { state } from '@markless/core';\nexport const temperature = state(3);",
		'tsrx',
	);
	expect(infos.some((info) => info.signature.includes('temperature'))).toBe(true);
	expect(reads.length - before).toBeLessThan(10);
	expect(performance.now() - start).toBeLessThan(coldMs / 2);
});

test('a hover shows the doc without its tags, and no path of the build machine', async () => {
	const source = `import { gridlist } from '@markless/ui';
/**
 * How long tea steeps.
 *
 * @returns minutes
 */
export function steep() { return gridlist ? 4 : 5; }`;
	const infos = await createQuickInfoService().queryFence(source, 'tsrx');
	const at = (word: string) => infos.find((info) => info.start === source.indexOf(word));
	expect(at('gridlist')?.signature).toBe('import gridlist');
	expect(at('steep()')).toMatchObject({
		signature: 'function steep(): 4 | 5',
		doc: 'How long tea steeps.',
	});
});
