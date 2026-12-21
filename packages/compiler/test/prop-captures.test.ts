import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const results = `
import { computed, state } from '@markless/core';

export function Results({ query }: { query: string }) @{
	let attempt = state(0);
	const results = computed(async () => {
		const q = query;
		await null;
		return { q };
	});

	@try {
		<ul aria-busy={results.q !== query || attempt > 0}>{results.q}</ul>
	} @catch {
		<button onClick={() => (attempt = attempt + 1)}>Try again</button>
	}
}
`;

const search = `
export function Search() @{
	let query = state('');

	<>
		<input value={query} onInput={(event) => (query = event.currentTarget.value)} />
		<Results query={query} />
	</>
}
`;

async function definitions(source: string) {
	const result = await compileTsrxModule({ filename: 'src/search.tsrx', source, symbols: [] });
	return result.publicRenderModule.componentDefinitions as ReadonlyArray<{
		readonly name: string;
		readonly propCaptures?: Readonly<Record<string, ReadonlyArray<string>>>;
	}>;
}

test('a child composed in its own module names the prop each derive capture slot reads', async () => {
	const byName = new Map(
		(await definitions(results + search)).map((definition) => [definition.name, definition]),
	);
	expect(byName.get('Results')?.propCaptures).toEqual({
		'capture-slot:prop:Results:query#0': ['query'],
	});
	expect(byName.get('Search')?.propCaptures).toBeUndefined();
});

test('a component its module does not compose carries no prop captures', async () => {
	for (const definition of await definitions(results))
		expect(definition.propCaptures, definition.name).toBeUndefined();
});

test('a component prop computed from a prop two components share a name for reads its own component', async () => {
	const result = await compileTsrxModule({
		filename: 'src/tags.tsrx',
		source: `
function Tag({ id }: { id: string }) @{ <b title={id}>{id}</b> }
function First({ name }: { name: string }) @{ <i><Tag id={name + '-a'} /></i> }
function Second({ name }: { name: string }) @{ <i><Tag id={name + '-b'} /></i> }
export function Tags() @{ <p><First name="one" /><Second name="two" /></p> }
`,
		symbols: [],
	});
	const slots = result.captureAnalysis.extractedSymbols.flatMap((symbol) =>
		symbol.kind === 'sync-computed-derive'
			? symbol.captureSlots.map((slot) => [symbol.source.includes("'-a'") ? 'First' : 'Second', slot.id])
			: [],
	);
	expect(slots).toEqual([
		['First', 'capture-slot:prop:First:name#0'],
		['Second', 'capture-slot:prop:Second:name#0'],
	]);
});
