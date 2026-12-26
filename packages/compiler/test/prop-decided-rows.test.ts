import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A row the browser cannot build only matters when its list can change after load.
const list = (head: string, collection: string) => `import { state } from '@markless/core';
import Chip from './chip.tsui';
const MARKS = [{ key: 'a', on: true }, { key: 'b', on: false }];
export function List(${head}) @{
	let live = state([{ key: 'a', on: true }]);
	<ul onClick={() => live.push({ key: 'c', on: true })}>
		@for (const mark of ${collection}; key mark.key) {
			<li>
				@if (mark.on) {
					<b>on</b>
				}
				<Chip label={mark.key} />
			</li>
		}
	</ul>
}
`;

async function rowWarnings(source: string) {
	const result = await compileTsrxModule({ filename: '/app/list.tsui', source, symbols: [] });
	return collectTsrxModuleDiagnostics(result)
		.filter((diagnostic) =>
			['MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED', 'MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED'].includes(
				diagnostic.code,
			),
		)
		.map((diagnostic) => [diagnostic.code, diagnostic.decidedByProps ?? null]);
}

test('rows over a module constant never change, so they warn about nothing', async () => {
	expect(await rowWarnings(list('', 'MARKS'))).toEqual([]);
});

test('rows over a prop warn, naming the prop the build checks every caller for', async () => {
	const decided = { componentName: 'List', props: ['marks'] };
	expect(await rowWarnings(list('{ marks }', 'marks'))).toEqual([
		['MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED', decided],
		['MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED', decided],
	]);
});

test('rows over state warn with nothing a caller can settle', async () => {
	expect(await rowWarnings(list('', 'live'))).toEqual([
		['MARKLESS_KEYED_REPEAT_ROW_MINT_UNSUPPORTED', null],
		['MARKLESS_ROW_BRANCH_FLIP_UNSUPPORTED', null],
	]);
});

async function staticWarnings(source: string) {
	const result = await compileTsrxModule({ filename: '/app/tag.tsui', source, symbols: [] });
	return collectTsrxModuleDiagnostics(result)
		.filter((diagnostic) => diagnostic.code === 'MARKLESS_TEMPLATE_EXPRESSION_STATIC')
		.map((diagnostic) => diagnostic.decidedByProps ?? null);
}

// An expression the build cannot follow renders its first value; it is right exactly while no caller changes the props it reads.
test('a static expression over props names them for the caller check', async () => {
	expect(
		await staticWarnings(`import { shout } from './shout.ts';
export function Tag({ item }) @{
	<p title={((label) => shout(label))(item.label)}>{((parts) => parts[0] === 'a' ? 'A' : 'B')(item.parts)}</p>
}
`),
	).toEqual([
		{ componentName: 'Tag', props: ['item'] },
		{ componentName: 'Tag', props: ['item'] },
	]);
});

test('a static expression that also reads state is not the callers to settle', async () => {
	expect(
		await staticWarnings(`import { state } from '@markless/core';
export function Tag({ item }) @{
	let shout = state(false);
	<p onClick={() => (shout = true)} title={item.label.toUpperCase() + shout}>x</p>
}
`),
	).not.toContainEqual(expect.objectContaining({ componentName: 'Tag' }));
});
