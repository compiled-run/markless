import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../../packages/compiler/src/index.ts';
import { errorIndex } from '../components/docs/errors/errors-index.ts';
import { guides } from '../components/docs/errors/guides.ts';
import { AREA_ORDER, TITLES } from '../components/docs/errors/titles.ts';
import {
	buildErrorData,
	entryProblems,
	orphanGuides,
	readEntryFiles,
	readSourceFiles,
	scanCodes,
	segments,
	writeErrorLists,
	type Highlight,
	type SourceFile,
} from './errors.ts';

const plain: Highlight = async (code) =>
	code.split('\n').map((text, index) => ({
		id: `l${index}`,
		runs: [{ id: 'r0', text, style: '' }],
	}));

function file(rel: string, src: string, pkg = '@markless/compiler'): SourceFile {
	return { rel, pkg, src };
}

describe('scanCodes', () => {
	it('reads a structured diagnostic: severity, message template, why, first suggestion and docs link', () => {
		const [entry] = scanCodes([
			file(
				'packages/compiler/src/passes/rows.ts',
				`export function rowKey(name: string) {
	return {
		code: 'MARKLESS_ROW_KEY_MISSING',
		severity: 'warning',
		title: 'Row has no key',
		message: \`Row \${name} has no key.\`,
		why: 'Rows need identity.',
		suggestions: [{ message: 'Add a key.' }, { message: 'Ignored.' }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_ROW_KEY_MISSING',
	};
}`,
			),
		]);
		expect(entry).toMatchObject({
			code: 'MARKLESS_ROW_KEY_MISSING',
			pkg: '@markless/compiler',
			stage: 'compile',
			severity: 'warning',
			message: 'Row <name> has no key.',
			why: 'Rows need identity.',
			suggestion: 'Add a key.',
			printsDocsLink: true,
			structured: true,
		});
	});

	it('prints every arm of a message chosen by a ternary, each with its own why and suggestion', () => {
		const [entry] = scanCodes([
			file(
				'packages/compiler/src/passes/reads.ts',
				`export function stale(member: string | undefined, place: string) {
	return {
		code: 'MARKLESS_READ_STALE',
		severity: 'warning',
		message: member ? \`\${place} reads into \${member}.\` : \`\${place} reads a value.\`,
		why: member ? 'Props hold plain values.' : 'Composites are not lowered.',
		suggestions: [{ message: member ? 'Call a function.' : 'Use a computed.' }],
		docsUrl: 'https://markless.dev/errors/MARKLESS_READ_STALE',
	};
}`,
			),
		]);
		expect(entry).toMatchObject({
			message: '<place> reads into <member>.',
			why: 'Props hold plain values.',
			suggestion: 'Call a function.',
			variants: [
				{ message: '<place> reads a value.', why: 'Composites are not lowered.', suggestion: 'Use a computed.' },
			],
		});
	});

	it('resolves a code held in a constant and a code expanded from a template', () => {
		const codes = scanCodes([
			file(
				'packages/web/src/rows.ts',
				`const SLOT_CODE = 'MARKLESS_SLOT_TAKEN';
export function fail() {
	throw new Error(\`\${SLOT_CODE}: the slot is taken by another row.\`);
}
export function check(kind: string) {
	const part = kind === 'a' ? 'LEFT' : 'RIGHT';
	throw new Error(\`MARKLESS_\${part}_EDGE: edge is missing.\`);
}`,
				'@markless/web',
			),
		]).map((entry) => [entry.code, entry.stage, entry.message]);
		expect(codes).toEqual([
			['MARKLESS_LEFT_EDGE', 'runtime', 'edge is missing.'],
			['MARKLESS_RIGHT_EDGE', 'runtime', 'edge is missing.'],
			['MARKLESS_SLOT_TAKEN', 'runtime', 'the slot is taken by another row.'],
		]);
	});

	it('marks a code that only appears in a type or a comparison as never raised', () => {
		const [entry] = scanCodes([
			file(
				'packages/core/src/types.ts',
				`type Code = 'MARKLESS_ONLY_NAMED' | 'MARKLESS_OTHER';
export const is = (code: string) => code === 'MARKLESS_ONLY_NAMED';`,
				'@markless/core',
			),
		]);
		expect(entry).toMatchObject({ code: 'MARKLESS_ONLY_NAMED', referenceOnly: true });
	});

	it('renders a class-field template instead of leaving its placeholder markers', () => {
		const [entry] = scanCodes([
			file(
				'packages/core/src/api.ts',
				`export class ApiError extends Error {
	readonly code = 'MARKLESS_API_RAN';
	readonly title = 'API ran';
	readonly why: string;
	constructor(name: string) {
		super(name);
		this.why = \`\${name}() must be compiled.\`;
	}
}`,
				'@markless/core',
			),
		]);
		expect(entry?.title).toBe('API ran');
		expect(JSON.stringify(entry)).not.toMatch(/\uE000/);
	});
});

describe('segments', () => {
	it('splits inline code and links out of a sentence', () => {
		expect(segments('Use `@else`, see [the rules](/start/reading-tsui).')).toEqual([
			{ id: 's0', text: 'Use ' },
			{ id: 's1', text: '@else', code: true },
			{ id: 's2', text: ', see ' },
			{ id: 's3', text: 'the rules', href: '/start/reading-tsui' },
			{ id: 's4', text: '.' },
		]);
	});
});

describe('buildErrorData', () => {
	it('groups codes by area, attaches guides, and offers an allow line for compile warnings only', async () => {
		const scanned = scanCodes([
			file(
				'packages/compiler/src/a.ts',
				`export const a = { code: 'MARKLESS_A_WARN', severity: 'warning', title: 'A', why: 'w', docsUrl: 'https://markless.dev/errors/MARKLESS_A_WARN' };`,
			),
			file(
				'packages/web/src/b.ts',
				`throw new Error('MARKLESS_B_FAIL: b failed.');`,
				'@markless/web',
			),
		]);
		const data = await buildErrorData(scanned, plain, {
			MARKLESS_B_FAIL: {
				summary: 'B failed.',
				what: 'It `failed`.',
				how: 'Retry.',
				example: ['retry();'],
			},
		});
		expect(data.index.groups.map((group) => [group.area, group.codes.map((c) => [c.code, c.title, c.chip, c.guided])])).toEqual([
			['build', [['MARKLESS_B_FAIL', 'B failed', 'error', true]]],
			['internal', [['MARKLESS_A_WARN', 'A', 'warning', false]]],
		]);
		const [warn, fail] = data.entries;
		expect(warn?.allow?.[0]?.runs[0]?.text).toBe(
			'// markless-allow MARKLESS_A_WARN: the reason you accept it',
		);
		expect(fail?.allow).toBeUndefined();
		expect(fail?.printed).toEqual(['MARKLESS_B_FAIL: b failed.']);
		expect(fail?.guide?.example[0]?.runs[0]?.text).toBe('retry();');
		expect(fail?.sources[0]).toEqual({ id: 'f0', file: 'packages/web/src/b.ts' });
	});
});

describe('entries/ and the two lists made from it', () => {
	const scan = (...codes: string[]) =>
		buildErrorData(
			scanCodes(codes.map((code) => file(`packages/web/src/${code}.ts`, `throw new Error('${code}: it failed.');`, '@markless/web'))),
			plain,
			{},
		);

	it('names a missing, a left over, a doubled and an out of date entry', async () => {
		const { entries } = await scan('MARKLESS_A', 'MARKLESS_B', 'MARKLESS_C');
		const [a, b, c] = entries;
		const files = { MARKLESS_A: a, MARKLESS_B: b, MARKLESS_C: c };
		const problems = (changed: Record<string, typeof a>) => entryProblems(new Map(Object.entries(changed)), entries);
		expect(problems(files)).toEqual([]);
		expect(problems({ MARKLESS_A: a, MARKLESS_B: b })).toEqual(['MARKLESS_C has no file in entries/']);
		expect(problems({ ...files, MARKLESS_D: { ...a!, code: 'MARKLESS_D' } })).toEqual(['entries/MARKLESS_D.ts is for a code nothing raises']);
		expect(problems({ ...files, MARKLESS_B: a })).toEqual(['entries/MARKLESS_B.ts holds MARKLESS_A']);
		expect(problems({ ...files, MARKLESS_B: { ...b!, title: 'Old' } })).toEqual(['entries/MARKLESS_B.ts is out of date']);
	});

	it('writes both lists from the entry files, and refuses two files with one code', async () => {
		const dir = mkdtempSync(join(tmpdir(), 'error-lists-'));
		try {
			mkdirSync(join(dir, 'entries'));
			const { entries, index } = await scan('MARKLESS_A', 'MARKLESS_A_B', 'MARKLESS_AB');
			const write = (name: string, entry: unknown) =>
				writeFileSync(join(dir, 'entries', `${name}.ts`), `export const entry = ${JSON.stringify(entry)};`);
			for (const entry of entries) write(entry.code, entry);
			expect(await writeErrorLists(dir)).toBe(true);
			expect(await writeErrorLists(dir)).toBe(false);
			expect((await import(join(dir, 'errors-index.ts'))).errorIndex).toEqual(index);
			expect(Object.keys((await import(join(dir, 'errors-codes.ts'))).errorCodes)).toEqual(entries.map((entry) => entry.code));
			write('MARKLESS_C', entries[0]);
			await expect(writeErrorLists(dir)).rejects.toThrow('entries/MARKLESS_C.ts holds MARKLESS_A');
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});

describe('the committed error data', () => {
	let raisedCodes: ReturnType<typeof scanCodes>;
	beforeAll(() => {
		raisedCodes = scanCodes(readSourceFiles());
	});

	// A child process, because shiki's wasm engine loads under Node but not under Vite's module runner.
	it('matches a fresh scan of packages/*/src, so a new or changed code fails here until it is regenerated', () => {
		const script = new URL('./errors.ts', import.meta.url).pathname;
		expect(execFileSync(process.execPath, [script, '--check'], { encoding: 'utf8' })).toContain(
			'error data is current',
		);
	}, 60_000);

	it('has a raised code behind every hand-written guide', () => {
		expect(orphanGuides(raisedCodes)).toEqual([]);
	});

	it('gives every code a plain title and an area, and names no code that is not raised', async () => {
		const errorEntries = [...(await readEntryFiles()).values()].map((entry) => entry!);
		expect(errorEntries.filter((entry) => entry.title.trim() === '').map((entry) => entry.code)).toEqual([]);
		expect(errorEntries.filter((entry) => !AREA_ORDER.includes(entry.area)).map((entry) => entry.code)).toEqual([]);
		const known = new Set(errorEntries.map((entry) => entry.code));
		expect(Object.keys(TITLES).filter((code) => !known.has(code))).toEqual([]);
		expect(errorIndex.total).toBe(errorEntries.length);
		expect(errorIndex.groups.reduce((n, group) => n + group.codes.length, 0)).toBe(errorIndex.total);
	});

	// A guide's broken example must raise its own code, so the page's Before never lies.
	it('compiles every guide\'s before example to its own code', async () => {
		const withBefore = Object.entries(guides).filter(([, guide]) => guide.before);
		expect(withBefore.length).toBeGreaterThan(4);
		for (const [code, guide] of withBefore) {
			const source = guide.before!.join('\n') + '\n';
			let raised: string[] = [];
			try {
				const compiled = await compileTsrxModule({ filename: '/app/pages/before.tsui', moduleId: '/app/pages/before.tsui', source, buildId: 'errors', resolverId: 'errors', symbols: [] } as never);
				raised = collectTsrxModuleDiagnostics(compiled).map((d) => d.code);
			} catch (error) {
				raised = [String((error as { code?: string }).code ?? (error as Error).message)];
			}
			expect({ code, raised: raised.some((r) => r.includes(code)) }).toEqual({ code, raised: true });
		}
	});

	it('serves every code the diagnostics page links to', () => {
		const known = new Set(raisedCodes.map((entry) => entry.code));
		const page = readFileSync(
			new URL('../pages/tooling/diagnostics.mdx', import.meta.url),
			'utf8',
		);
		const linked = [...page.matchAll(/\(\/errors\/(MARKLESS_[A-Z0-9_]+)\)/g)].map((m) => m[1]);
		expect(linked.length).toBeGreaterThan(0);
		expect(linked.filter((code) => !known.has(code!))).toEqual([]);
	});
});
