import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const compile = async (body: string, row: string) => {
	const result = await compileTsrxModule({
		filename: 'src/row-condition.tsui',
		symbols: [],
		source: `import { state } from '@markless/core';

export function Rows() @{
	let s = state({ open: true, list: [1, 2] });
	${body}
	<ul>
		@for (const spot of s.list; key spot) {
			<li>${row}</li>
		}
	</ul>
}
`,
	});
	return {
		reads: result.semanticGraph.rowLocalReads?.map(({ name, reads }) => [
			name,
			reads.map(({ graphNodeId, path }) => [graphNodeId, ...path].join('.')),
		]),
		unfollowed: result.semanticGraph.rowLocalReads
			?.filter((entry) => entry.unfollowed)
			.map(({ name }) => name),
		diagnostics: [
			...result.semanticGraph.diagnostics,
			...result.stateLowering.diagnostics,
			...result.symbolModules.diagnostics,
			...result.publicRenderPlan.diagnostics,
			...result.publicRenderModule.diagnostics,
		].map(({ code, severity }) => [code, severity]),
	};
};

test.each([
	'@if (up(spot)) { <b>up</b> } @else { <i>down</i> }',
	'@if (spot > 5) { <b>far</b> } @else if (up(spot)) { <b>up</b> } @else { <i>down</i> }',
	'@switch (up(spot)) { @case true: { <b>up</b> } @default: { <i>down</i> } }',
	'@switch (true) { @case up(spot): { <b>up</b> } @default: { <i>down</i> } }',
])('a row records what the function in its condition reads: %s', async (row) => {
	const { reads, diagnostics } = await compile('const up = (spot: number) => s.open && spot > 1;', row);

	expect(diagnostics).toEqual([]);
	expect(reads).toEqual([['up', ['state:s.open']]]);
});

test.each([
	['a condition', '@if (label > 1) { <b>up</b> }'],
	['a text', '<b>{label + 1}</b>'],
])("a row's own const in %s does not hide what a function of the same name reads", async (_, content) => {
	const { reads } = await compile(
		'const label = (spot: number) => `${s.open} ${spot}`;',
		`<ol>
				@for (const inner of s.list; key inner) {
					const label = inner * 2;
					<li>${content}</li>
				}
			</ol>
			<b>{label(spot)}</b>`,
	);

	expect(reads).toContainEqual(['label', ['state:s.open']]);
});

const two = (first: string, second: string) =>
	[first, second].map((row) => `<ol>@for (const inner of s.list; key inner) { ${row} }</ol>`).join('');
const NO_DEFINITION = '<i>{(label ?? 7) + inner}</i>';
const LOOSE_CONST = 'const label = (limit ?? 7) + inner; <i>{label + 1}</i>';

test.each([
	[two('const label = inner * 2; <i>{label + 1}</i>', NO_DEFINITION)],
	[two(NO_DEFINITION, 'const label = inner * 2; <i>{label + 1}</i>')],
])('a local with no definition stays unfollowed beside a row const of the same name: %s', async (row) => {
	const { unfollowed, diagnostics } = await compile('let label: number | undefined;', row);

	expect(unfollowed).toEqual(['label']);
	expect(diagnostics).toContainEqual(['MARKLESS_ROW_VALUE_LOCAL_UNFOLLOWED', 'warning']);
});

test.each([
	[two(LOOSE_CONST, '<b>{label(inner)}</b>')],
	[two('<b>{label(inner)}</b>', LOOSE_CONST)],
])('a function is followed beside a row const of the same name that cannot be: %s', async (row) => {
	const { reads, unfollowed } = await compile(
		'const label = (spot: number) => `${s.open} ${spot}`;\n\tlet limit: number | undefined;',
		row,
	);

	expect(unfollowed).toEqual(['limit']);
	expect(reads).toContainEqual(['label', ['state:s.open']]);
});

test('a condition that names a local with no definition to follow warns and stays drawable', async () => {
	const { diagnostics } = await compile(
		'let limit: number;\n\tlimit = 1;',
		'@if (spot > limit) { <b>up</b> } @else { <i>down</i> }',
	);

	expect(diagnostics).toEqual([['MARKLESS_ROW_VALUE_LOCAL_UNFOLLOWED', 'warning']]);
});
