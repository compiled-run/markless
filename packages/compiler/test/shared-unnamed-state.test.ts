import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// shared(() => state(...)) needs no named local: the returned state is the definition's value.

const errors = (result: Parameters<typeof collectTsrxModuleDiagnostics>[0]) =>
	collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');

async function compileUse(factory: string, use: string) {
	const [definitionModule, reader] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/t.tsrx',
			importSource: './t.tsrx',
			source: `import { computed, shared, state } from '@markless/core';\nexport const trophiesState = shared(${factory});\n`,
		},
		{
			filename: 'src/a.tsrx',
			source: `import { trophiesState } from './t.tsrx';\nexport default function A() @{\n\tconst trophies = trophiesState();\n\t${use}\n}\n`,
		},
	]);
	return { definitionModule: definitionModule!, reader: reader! };
}

test('a concise factory returning a list is written and read from another file', async () => {
	const { definitionModule, reader } = await compileUse(
		'() => state<string[]>([])',
		"<button onClick={() => trophies.push('Cool dog')}>Count {trophies.length}</button>",
	);
	expect(errors(definitionModule)).toEqual([]);
	expect(errors(reader)).toEqual([]);
	const handler = reader.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	expect(handler).toContain('shared:src/t.tsrx#trophiesState/state:');
});

test('a block factory returning state of fields is read and written by field', async () => {
	const { definitionModule, reader } = await compileUse(
		"() => { return state({ name: '', count: 0 }); }",
		"<button onClick={() => { trophies.count += 1; trophies.name = 'ada'; }}>{trophies.name} {trophies.count}</button>",
	);
	expect(errors(definitionModule)).toEqual([]);
	expect(errors(reader)).toEqual([]);
	const reads = reader.stateLowering.reads.filter((read) => read.source.startsWith('trophies.'));
	expect(reads.map((read) => read.path)).toEqual(expect.arrayContaining([['name'], ['count']]));
});

test('returning computed() directly is still refused, since nothing names its inputs', async () => {
	const { definitionModule } = await compileUse("() => computed(() => 1)", '<p>x</p>');
	expect(collectTsrxModuleDiagnostics(definitionModule).map((item) => item.code)).toContain(
		'MARKLESS_SHARED_RETURN_UNNAMED',
	);
});

test('a state() returned under a branch is refused, since some calls create no cell', async () => {
	const { definitionModule } = await compileUse(
		'() => { if (globalThis.enabled) return state([1]); }',
		'<p>{trophies.length}</p>',
	);
	expect(collectTsrxModuleDiagnostics(definitionModule).map((item) => item.code)).toContain(
		'MARKLESS_SHARED_RETURN_UNNAMED',
	);
});

test('a dictionary that starts empty is read and written by key from another file', async () => {
	const { definitionModule, reader } = await compileUse(
		'() => state<Record<string, boolean>>({})',
		"<button onClick={() => { trophies.gold = true; }}>{trophies.gold ? 'won' : 'not yet'}</button>",
	);
	expect(errors(definitionModule)).toEqual([]);
	expect(errors(reader)).toEqual([]);
	const handler = reader.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	expect(handler).toContain('shared:src/t.tsrx#trophiesState/state:');
});
