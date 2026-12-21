import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// A state() whose initial value reads an async computed is refused with one author-facing error,
// not the internal error its state-initializer module used to raise.

type Diagnostic = { readonly code: string; readonly severity: string; readonly message: string };

async function errors(source: string): Promise<Diagnostic[]> {
	const result = await compileTsrxModule({ filename: 'src/Page.tsrx', source, symbols: [] });
	return Object.values(result as Record<string, unknown>)
		.flatMap((artifact) =>
			artifact && typeof artifact === 'object' && Array.isArray((artifact as { diagnostics?: unknown }).diagnostics)
				? (artifact as { diagnostics: Diagnostic[] }).diagnostics
				: [],
		)
		.filter((diagnostic) => diagnostic.severity === 'error');
}

const page = (seed: string, options: { readonly inTry: boolean; readonly write: boolean }) => `
import { computed, state } from '@markless/core';

async function loadRows() {
	return [1, 2];
}

export default function Page() @{
	const rows = computed(async () => loadRows());
	let shown = state(${seed});

	<main>
		${options.write ? '<button onClick={() => (shown = [] as never)}>Clear</button>' : ''}
		${options.inTry ? '@try { <p>{String(shown)}</p> } @pending { <p>Loading</p> }' : '<p>{String(shown)}</p>'}
	</main>
}
`;

const shapes = ['rows', 'rows.length', '[...rows]', '{ list: rows }', '(rows as number[]).at(0)'];
const placements = [
	{ inTry: false, write: false },
	{ inTry: true, write: false },
	{ inTry: false, write: true },
	{ inTry: true, write: true },
];

test.each(shapes)('a state() starting from `%s` over an async computed is refused by name', async (seed) => {
	for (const placement of placements) {
		const found = await errors(page(seed, placement));
		expect(found.map((diagnostic) => diagnostic.code)).toEqual(['MARKLESS_STATE_INITIAL_ASYNC_VALUE']);
		expect(found[0]!.message).toContain('state "shown"');
		expect(found[0]!.message).toContain('async computed "rows"');
		expect(found[0]!.message).toContain(`\`${seed}\``);
	}
});

test('the refusal follows a destructured async value and other names', async () => {
	const found = await errors(`
import { computed, state } from '@markless/core';

export function Board({ id }: { readonly id: string }) @{
	const cards = computed(async () => (await fetch(\`/cards/\${id}\`)).json() as Promise<string[]>);
	const { length } = cards;
	let total = state(length + 1);

	<section>
		<button onClick={() => total++}>{total}</button>
	</section>
}
`);
	expect(found.map((diagnostic) => diagnostic.code)).toEqual(['MARKLESS_STATE_INITIAL_ASYNC_VALUE']);
	expect(found[0]!.message).toContain('state "total"');
	expect(found[0]!.message).toContain('async computed "cards"');
});

test('a state() starting from a sync computed over an async computed is refused, naming both', async () => {
	const found = await errors(`
import { computed, state } from '@markless/core';

export default function Page() @{
	const rows = computed(async () => ['a', 'b']);
	const count = computed(() => rows.length);
	let picked = state(count);

	<main>
		<button onClick={() => picked++}>{picked}</button>
		@try {
			<p>{count}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}
`);
	expect(found.map((diagnostic) => diagnostic.code)).toEqual(['MARKLESS_STATE_INITIAL_ASYNC_VALUE']);
	expect(found[0]!.message).toContain('state "picked"');
	expect(found[0]!.message).toContain('the async computed "rows" through the computed "count"');
});

test('a state() starting from a sync computed still compiles', async () => {
	expect(
		await errors(`
import { computed, state } from '@markless/core';

export default function Page() @{
	const rows = computed(() => [1, 2]);
	let shown = state([...rows]);

	<button onClick={() => shown.push(3)}>{shown.length}</button>
}
`),
	).toEqual([]);
});
