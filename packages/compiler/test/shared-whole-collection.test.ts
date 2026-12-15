import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A shared() definition whose whole value is a list or a Set is read and written through the instance, from any file.

const errors = (result: Parameters<typeof collectTsrxModuleDiagnostics>[0]) =>
	collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');

async function compileAward(initial: string, write: string, read: string) {
	const [, award] = await compileTsrxModulesWithInterfaces([
		{
			filename: 'src/t.tsrx',
			importSource: './t.tsrx',
			source: `import { shared, state } from '@markless/core';
export const trophiesState = shared(() => {
	const trophies = state${initial};
	return trophies;
});
`,
		},
		{
			filename: 'src/award.tsrx',
			source: `import { trophiesState } from './t.tsrx';
export function Award() @{
	const trophies = trophiesState();
	<button onClick={() => ${write}}>Award {${read}}</button>
}
`,
		},
	]);
	return award!;
}

test('a list as the whole value is written and read from another file', async () => {
	const award = await compileAward('<string[]>([])', "trophies.push('Cool dog')", 'trophies.length');
	expect(errors(award)).toEqual([]);
	const handler = award.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	expect(handler).toContain('shared:src/t.tsrx#trophiesState/state:trophies');
	expect(award.stateLowering.reads.find((read) => read.source === 'trophies.length')).toMatchObject({
		graphNodeId: 'shared:src/t.tsrx#trophiesState/state:trophies',
		path: ['length'],
	});
});

test('a Set as the whole value is written and read from another file', async () => {
	const award = await compileAward('(new Set<string>())', "trophies.add('Cool dog')", 'trophies.size');
	expect(errors(award)).toEqual([]);
	const handler = award.symbolModules.modules.find((item) => item.kind === 'event-handler')?.source ?? '';
	expect(handler).toContain('shared:src/t.tsrx#trophiesState/state:trophies');
});
