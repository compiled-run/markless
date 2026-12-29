import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

async function compile(rows: string) {
	const module = await compileTsrxModule({
		filename: 'page.tsui',
		buildId: 'build',
		resolverId: 'resolver',
		symbols: [],
		source: `import { state } from '@markless/core';
export default function Page() @{
	let items = state([{ id: 1, tags: ['a'] }]);
	let extra = state(['x']);
	let picked = state('');
	<main onClick={() => { items = [...items]; extra = [...extra]; }}>
		<p>{picked}</p>
		${rows}
	</main>
}`,
	});
	return {
		codes: collectTsrxModuleDiagnostics(module).map(({ code }) => code),
		inner: module.semanticGraph.keyedRepeats.filter((repeat) => repeat.enclosingRepeatId),
	};
}

const list = (before: string, collection: string, tag = '<b>{tag}</b>') => `
	@for (const item of items; key item.id) {
		${before}
		<li>@for (const tag of ${collection}; key tag) { ${tag} }</li>
	}`;

test.each([
	['a const', 'const tags = item.tags;', 'tags'],
	['a const of a const', 'const all = item; const tags = all.tags;', 'tags'],
	['a destructured const', 'const { tags } = item;', 'tags'],
	['a const it reads further', 'const all = item;', 'all.tags'],
])('a list over %s of its row is the same list as over the item itself', async (_, before, collection) => {
	const { codes, inner } = await compile(list(before, collection));
	expect(codes).toEqual([]);
	expect(inner[0]!.enclosingItemPath).toEqual(['tags']);
});

test('a const that computes the list is written into it', async () => {
	const { codes, inner } = await compile(list('const tags = item.tags.slice(0, 2);', 'tags'));
	expect(codes).toEqual([]);
	expect(inner[0]!.collectionSource).toBe('(item.tags.slice(0, 2))');
	expect(inner[0]!.writtenCollectionSource).toBe('tags');
});

test('a handler in the inner list works as it does over the item itself', async () => {
	const press = '<b onClick={() => { picked = tag; }}>{tag}</b>';
	expect((await compile(list('const tags = item.tags;', 'tags', press))).codes).toEqual([]);
});

test('a const of another row with the same name does not answer for this one', async () => {
	const { inner } = await compile(
		list('const tags = extra;', 'tags') + list('const tags = item.tags;', 'tags'),
	);
	expect(inner[0]!.collectionGraphNodeId).toBe('state:extra');
	expect(inner[1]!.collectionGraphNodeId).toBeUndefined();
	expect(inner[1]!.enclosingItemPath).toEqual(['tags']);
});
