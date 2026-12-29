import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const page = (
	handler: string,
	before = "import * as till from './till.ts';",
) => `import { state } from '@markless/core';
${before}

export default function Page() @{
	let sale = state(0);
	let lines = state<string[]>([]);
	<div>
		<button onClick={() => { ${handler} }}>add</button>
		<output>{sale} {lines.length}</output>
	</div>
}
`;

async function compile(source: string) {
	const result = await compileTsrxModule({
		filename: '/app/pages/page.tsui',
		source,
		symbols: [],
	});
	return {
		result,
		codes: collectTsrxModuleDiagnostics(result).map(({ code }) => code),
	};
}

// A function called on `import * as till` is one the module exports, so its name says nothing about lists.
test.each(['add', 'push', 'set', 'delete', 'sort', 'setTime'])(
	'a module function named %s compiles as one with any other name does',
	async (name) => {
		const named = await compile(page(`sale = till.${name}(sale, 5);`));
		const other = await compile(page('sale = till.total(sale, 5);'));
		expect(named.codes).toEqual(other.codes);
		expect(named.codes).not.toContain('MARKLESS_STATE_UNRESOLVED_WRITE');
		expect(named.result.semanticGraph.stateWrites.map(({ target }) => target)).toEqual([
			'sale',
		]);
		const reads = ({ result }: typeof named) => JSON.stringify(result.semanticGraph.stateReads);
		expect(
			reads(named)
				.replaceAll(`.${name}`, '.total')
				.replaceAll(/"(start|end)":\d+/g, ''),
		).toBe(reads(other).replaceAll(/"(start|end)":\d+/g, ''));
	},
);

test('an optional call and a cast on the module compile too', async () => {
	expect((await compile(page('sale = till.add?.(sale, 5);'))).codes).not.toContain(
		'MARKLESS_STATE_UNRESOLVED_WRITE',
	);
	expect((await compile(page('sale = (till as any).add(sale, 5);'))).codes).not.toContain(
		'MARKLESS_STATE_UNRESOLVED_WRITE',
	);
});

test('a list in state is still changed by push, also beside a module of that name', async () => {
	const { result } = await compile(page("till.push('x'); lines.push('x');"));
	expect(result.semanticGraph.stateWrites).toMatchObject([
		{ target: 'lines', operation: 'call', method: 'push' },
	]);
});

test('a local that hides the module name keeps its own rules', async () => {
	const shadowed = await compile(page("const till = lines; till.push('x');"));
	const plain = await compile(page("const held = lines; held.push('x');"));
	expect(shadowed.codes).toEqual(plain.codes);
	expect(shadowed.result.semanticGraph.stateWrites).toHaveLength(
		plain.result.semanticGraph.stateWrites.length,
	);
});
