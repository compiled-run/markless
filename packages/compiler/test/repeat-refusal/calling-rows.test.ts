import { expect, test } from 'vitest';
import { compileTsrxModule } from '../../src/index.ts';

const page = (body: string, spots: string) => `
import { state } from '@markless/core';

const SPOTS = [1, 2];

export function Spots() @{
	const s = state({ open: true });
	${body}
	<ul>
		@for (const spot of ${spots}; key spot) {
			<li>{read(spot)}</li>
		}
	</ul>
}
`;

const compile = async (body: string, spots = 'SPOTS') =>
	(await compileTsrxModule({ filename: 'src/calling-rows.tsui', source: page(body, spots), symbols: [] }))
		.semanticGraph;

test.each([
	'function read(spot: number) { return `${s.open} ${spot}`; }',
	'const read = (spot: number) => `${s.open} ${spot}`;',
	'const word = () => String(s.open); const read = (spot: number) => word() + spot;',
])('a list over a constant follows the state its rows read through %s', async (body) => {
	const graph = await compile(body);

	expect(graph.diagnostics).toEqual([]);
	expect(graph.keyedRepeats[0]?.collectionGraphNodeId).toMatch(/^computed:/);
});

test('a list over a constant stays off the graph when the called function reads no state', async () => {
	const graph = await compile('const read = (spot: number) => `spot ${spot}`;');

	expect(graph.diagnostics).toEqual([]);
	expect(graph.keyedRepeats[0]?.collectionGraphNodeId).toBeUndefined();
});

test('rows the browser cannot rebuild warn when only a called function reads state', async () => {
	const graph = await compile(
		'let days = [1, 2]; if (!s.open) days = [1]; const read = (spot: number) => `${s.open} ${spot}`;',
		'days',
	);

	expect(graph.diagnostics.filter(({ code }) => code === 'MARKLESS_REPEAT_ROWS_FROZEN')).toEqual([
		expect.objectContaining({
			code: 'MARKLESS_REPEAT_ROWS_FROZEN',
			severity: 'warning',
			message: expect.stringContaining('The row body calls a function that reads `s.open`'),
		}),
	]);
});
