import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

async function compile(body: string, row: string) {
	const module = await compileTsrxModule({
		filename: 'page.tsui',
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
		source: `import { state } from '@markless/core';
import { make } from './make.ts';
export default function Page({ label }: { label: string }) @{
	let name = state('p');
	let items = state([{ id: 1 }]);
	${body}
	<main onClick={() => { name = 'q'; items = [...items]; }}>${row}</main>
}`,
	});
	return {
		codes: collectTsrxModuleDiagnostics(module).map(({ code }) => code),
		reads: Object.fromEntries(
			(module.semanticGraph.rowLocalReads ?? []).map((entry) => [
				entry.name,
				entry.reads.map((read) => read.source),
			]),
		),
	};
}

const list = (row: string) => `@for (const item of items; key item.id) { ${row} }`;

test('a function a row const calls has its own reads recorded', async () => {
	const { codes, reads } = await compile(
		'const both = () => label + name;',
		list('const said = both(); <li>{said}</li>'),
	);
	expect(codes).toEqual([]);
	expect(reads.both).toEqual(['label', 'name']);
});

test('also when another row has a const with the same name', async () => {
	const { reads } = await compile(
		'const both = () => label + name; const one = () => label;',
		list('const said = one(); <li>{said}</li>') + list('const said = both(); <li>{said}</li>'),
	);
	expect(reads.one).toEqual(['label']);
	expect(reads.both).toEqual(['label', 'name']);
});

test('a function that calls itself ends', async () => {
	const { reads } = await compile(
		'',
		list('const walk = (n: number): string => (n ? walk(n - 1) : name); <li>{walk(2)}</li>'),
	);
	expect(reads.walk).toEqual(['name']);
});
