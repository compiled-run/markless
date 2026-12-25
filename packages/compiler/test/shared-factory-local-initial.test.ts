import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A factory local const that a state() initializer names folds into the starting value, so another file can render it.

const definition = (body: string) => `import { shared, state } from '@markless/core';
export const trophiesState = shared(() => {
	${body}
	return trophies;
});
`;

async function compileReader(body: string) {
	const [definitionModule, reader] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/t.tsrx', importSource: './t.tsrx', source: definition(body) },
		{
			filename: 'src/a.tsrx',
			source: `import { trophiesState } from './t.tsrx';
export default function A() @{
	const trophies = trophiesState();
	<p>{trophies.won.length}</p>
}
`,
		},
	]);
	return { definitionModule: definitionModule!, reader: reader! };
}

const errors = (result: Parameters<typeof collectTsrxModuleDiagnostics>[0]) =>
	collectTsrxModuleDiagnostics(result).filter((item) => item.severity === 'error');

test('a typed factory local becomes the starting value another file renders', async () => {
	const { definitionModule, reader } = await compileReader(
		`const won: string[] = [];\n\tconst trophies = state({ won });`,
	);
	expect(errors(reader)).toEqual([]);
	const binding = definitionModule.semanticGraph.graphBindings.find(
		(item) => item.id === 'shared:src/t.tsrx#trophiesState/state:trophies',
	);
	expect(binding).toMatchObject({ initialValueKnown: true, initialValue: { won: [] } });
});

test('a factory local built from another one folds too', async () => {
	const { definitionModule, reader } = await compileReader(
		`const first = 'Cool dog';\n\tconst won = [first];\n\tconst trophies = state({ won });`,
	);
	expect(errors(reader)).toEqual([]);
	const binding = definitionModule.semanticGraph.graphBindings.find(
		(item) => item.id === 'shared:src/t.tsrx#trophiesState/state:trophies',
	);
	expect(binding).toMatchObject({ initialValue: { won: ['Cool dog'] } });
});
