import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { analyzeModule as analyze, findAll } from '../../packages/compiler/src/js-ast.ts';
import { PAGES_DIR, shippedPages } from './docs-pages.ts';
import { HTML_ELEMENTS, SVG_ELEMENTS } from './html-elements.ts';
import { createQuickInfoService, readableSignature, recordQuickInfoInputs } from './twoslash-quickinfo.ts';

const fences = (file: string) =>
	[
		...readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(
			/^```tsui\n([\s\S]*?)^```/gm,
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
		'tsui',
	);
	coldMs = performance.now() - start;
}, 60_000);

afterAll(() => recordQuickInfoInputs(undefined));

const doesNotReuse = async (prior: string) => {
	const service = createQuickInfoService();
	expect((await service.queryFence(prior, 'tsui')).length).toBeGreaterThan(0);
	const first = await service.queryFence(multiple, 'tsui');
	expect(first).toEqual([]);
	expect(await service.queryFence(wrap, 'tsui')).toEqual([]);
	expect(await service.queryFence(multiple, 'tsui')).toBe(first);
};

test('incomplete fences do not reuse the preceding document', () => doesNotReuse(cups));

// The server keeps only the types the open fence imports: coming back to `@markless/ui` loads them again, up to 5.5 s on CI.
describe('fences that import @markless/ui', () => {
	beforeAll(async () => {
		await createQuickInfoService().queryFence("import { gridlist } from '@markless/ui';\nexport const warm = gridlist;", 'tsui');
	}, 60_000);

	test('incomplete fences do not reuse the preceding document', () => doesNotReuse(files));

	test('valid imported property documentation and source spans remain available', async () => {
		const service = createQuickInfoService();
		const infos = await service.queryFence(files, 'tsui');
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

	test('a hover shows the doc without its tags, and no path of the build machine', async () => {
		const source = `import { gridlist } from '@markless/ui';
/**
 * How long tea steeps.
 *
 * @returns minutes
 */
export function steep() { return gridlist ? 4 : 5; }`;
		const infos = await createQuickInfoService().queryFence(source, 'tsui');
		const at = (word: string) => infos.find((info) => info.start === source.indexOf(word));
		expect(at('gridlist')?.signature).toBe('import gridlist');
		expect(at('steep()')).toMatchObject({
			signature: 'function steep(): 4 | 5',
			doc: 'How long tea steeps.',
		});
	});
});

test('different incomplete tags and two callers keep their own fence results', async () => {
	const first = createQuickInfoService(),
		second = createQuickInfoService();
	const source = `import { state as cell } from '@markless/core';
export default function Thermometer() @{
 let temperature=cell(23);
 <output>{temperature}</output>
}`;
	const expected = await first.queryFence(source, 'tsui');
	expect(expected.some((info) => info.signature.includes('Thermometer'))).toBe(true);
	expect(await second.queryFence('<weather.reading degrees={temperature}>', 'tsui')).toEqual([]);
	expect(await first.queryFence(source, 'tsui')).toEqual(expected);
	expect(await second.queryFence(source, 'tsui')).toEqual(expected);
});

test('examples asked for together get the tips each gets alone, also around one that needs none', async () => {
	const lamp = `import { state } from '@markless/core';
export default function Lamp() @{
	let lit = state(false);
	<button>{lit}</button>
}`;
	const alone = createQuickInfoService(),
		together = createQuickInfoService();
	const expected = [await alone.queryFence(cups, 'tsui'), [], await alone.queryFence(lamp, 'tsui')];
	const asked = [cups, '<weather.reading degrees={temperature}>', lamp];
	expect(await Promise.all(asked.map((code) => together.queryFence(code, 'tsui')))).toEqual(expected);
});

test('an example that stops half way renders, though no name in it has a type', async () => {
	const infos = await createQuickInfoService().queryFence('@for (const item of items; index i; key i) {', 'tsui');
	expect(infos.every((info) => info.length > 0)).toBe(true);
});

test('a previous synthetic root cannot supply a global to another fence', async () => {
	const first = createQuickInfoService(),
		second = createQuickInfoService();
	await first.queryFence('const priorFenceOnly = 73;', 'tsui');
	const infos = await second.queryFence('priorFenceOnly;', 'tsui');
	expect(infos.some((info) => info.signature.includes('73'))).toBe(false);
	expect(infos.some((info) => info.signature.includes('const priorFenceOnly'))).toBe(false);
});

test('explicit global declarations remain isolated to their fence', async () => {
	const service = createQuickInfoService();
	const original = await service.queryFence(
		'export {}; declare global { var declaredFenceValue: "fence-only"; } declaredFenceValue;',
		'tsui',
	);
	expect(original.some((info) => info.signature.includes('fence-only'))).toBe(true);
	const next = await service.queryFence('declaredFenceValue;', 'tsui');
	expect(next.some((info) => info.signature.includes('fence-only'))).toBe(false);
});

test('switching fences keeps the imported types loaded', async () => {
	const service = createQuickInfoService();
	await service.queryFence('const unrelatedValue = 10;', 'tsui');
	expect(reads.some((path) => path.includes('packages/core/'))).toBe(true);
	const before = reads.length;
	const start = performance.now();
	const infos = await service.queryFence(
		"import { state } from '@markless/core';\nexport const temperature = state(3);",
		'tsui',
	);
	expect(infos.some((info) => info.signature.includes('temperature'))).toBe(true);
	expect(reads.length - before).toBeLessThan(10);
	expect(performance.now() - start).toBeLessThan(coldMs / 2);
});

const OPENERS: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

/** Every bracket closes, and the line does not stop on something that needs more after it. */
function isWholeType(signature: string): boolean {
	const open: string[] = [];
	for (const char of signature.replaceAll('=>', '')) {
		if (char === '(' || char === '[' || char === '{') open.push(char);
		else if (char in OPENERS && open.pop() !== OPENERS[char]) return false;
	}
	return open.length === 0 && !/[{<(&|,]$/.test(signature.trimEnd());
}

const elements = `import { state } from '@markless/core';

export default function Visitor() @{
	let user = state({ name: 'Ada', visits: 0, address: { street: 'Main', city: 'Bath' } });

	<section>
		<p>{user.name}</p>
		<button onClick={(event) => user.visits++}>Visits: {user.visits}</button>
		<input onInput={(event) => (user.name = event.currentTarget.value)} />
		<svg viewBox="0 0 4 4"><circle r="2" /><clipPath id="c" /></svg>
	</section>
}`;

test('every hover is a whole type, and a tag hover names the element instead of its attribute type', async () => {
	const infos = await createQuickInfoService().queryFence(elements, 'tsui');
	const byText = (text: string) =>
		infos.filter((info) => elements.slice(info.start, info.start + info.length) === text);
	for (const info of infos) expect(isWholeType(info.signature), info.signature).toBe(true);
	expect(byText('section')[0]).toMatchObject({
		signature: '<section>',
		kind: 'HTML element',
		doc: HTML_ELEMENTS.section,
	});
	expect(byText('button').map((info) => info.signature)).toEqual(['<button>', '<button>']);
	expect(byText('circle')[0]).toMatchObject({ signature: '<circle>', kind: 'SVG element' });
	expect(byText('clipPath')[0]?.doc).toBe(SVG_ELEMENTS.clipPath);
	expect(byText('user')[0]?.signature).toMatch(/^let user: \{ .* \}$/);
	expect(byText('state')[0]?.signature).toBe('(alias) function state<T>(initial: T): T');
});

test('a long type folds its largest object body and stays whole', () => {
	const long = `let user: { name: string; visits: number; address: { street: string; city: string; postcode: string; country: string; }; }`;
	const folded = readableSignature(long);
	expect(folded.length).toBeLessThan(long.length);
	expect(isWholeType(folded)).toBe(true);
	expect(folded).toContain('{ … }');
	expect(readableSignature('let count: number')).toBe('let count: number');
});

test('every tag written in a site code sample has an element line', () => {
	const pages = shippedPages().map((page) => readFileSync(join(PAGES_DIR, page), 'utf8'));
	const known = { ...HTML_ELEMENTS, ...SVG_ELEMENTS } as Readonly<Record<string, string>>;
	for (const page of pages)
		for (const fence of page.matchAll(/^```tsui[^\n]*\n([\s\S]*?)^```/gm))
			for (const element of findAll(analyze(fence[1]!).program, 'JSXOpeningElement') as unknown as Array<{ name: { type: string; name?: string } }>) {
				const tag = element.name.type === 'JSXIdentifier' ? element.name.name! : '';
				if (/^[a-z][A-Za-z0-9]*$/.test(tag)) expect(known, tag).toHaveProperty(tag);
			}
});

test('a fragment that leaves out its @markless/core import still gets real types', async () => {
	const code = "let birthday = state(new Date('2026-11-05T00:00'));\n<p>{birthday.toDateString()}</p>\n";
	const infos = await createQuickInfoService().queryFence(code, 'tsui');
	const signatureOf = (word: string): string | undefined =>
		infos.find((info) => code.slice(info.start, info.start + info.length) === word)?.signature;
	expect(signatureOf('birthday')).toBe('let birthday: Date');
	expect(signatureOf('toDateString')).toBe('(method) Date.toDateString(): string');
	expect(infos.every((info) => info.start + info.length <= code.length)).toBe(true);
});

const processes = () =>
	execFileSync('ps', ['-A', '-o', 'pid=,ppid=,command='], { encoding: 'utf8' })
		.split('\n')
		.map((line) => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(line))
		.filter((match) => match !== null)
		.map(([, pid, parent, command]) => ({ command, parent: Number(parent), pid: Number(pid) }));

/** The content mappers this test's own language server and input reader run. */
function contentMappers(): readonly number[] {
	const all = processes();
	const below = new Set([process.pid]);
	for (let size = 0; size !== below.size; ) {
		size = below.size;
		for (const { parent, pid } of all) if (below.has(parent)) below.add(pid);
	}
	return all
		.filter(({ command, pid }) => below.has(pid) && command.includes('compiler/content-mapper'))
		.map(({ pid }) => pid);
}

test.skipIf(process.platform === 'win32')(
	'a fence keeps its types and its recorded inputs after the content mapper died',
	async () => {
		const mappers = contentMappers();
		expect(mappers.length).toBeGreaterThan(1);
		for (const pid of mappers) process.kill(pid, 'SIGKILL');
		reads.length = 0;
		const code = `import { state } from '@markless/core';
export default function Lamp() @{
	let lit = state(false);
	<button>{lit}</button>
}`;
		const infos = await createQuickInfoService().queryFence(code, 'tsui');
		expect(infos.map((info) => info.signature)).toContain('let lit: boolean');
		expect(reads.some((path) => path.includes('/packages/core/'))).toBe(true);
	},
	60_000,
);
