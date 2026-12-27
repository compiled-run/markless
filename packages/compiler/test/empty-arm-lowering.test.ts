import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

const compile = (source: string) =>
	compileTsrxModule({ filename: 'src/Shelf.tsui', source, symbols: [] });

const page = (collection: string, rest: string) => `import { state } from '@markless/core';

function Hint({ text }: { readonly text: string }) @{
	let seen = state(0);

	<button onClick={() => seen++}>{text} {seen}</button>
}

export default function Shelf({ extra }: { readonly extra?: string[] }) @{
	let books = state<string[] | undefined>([]);
	let tips = state(['read more']);
	let open = state(false);

	<main>
		<button onClick={() => (books = ['Dune'])}>Add</button>
		<ul>
			@for (const book of ${collection}; key book) {
				<li>{book}</li>
			}${rest}
		</ul>
	</main>
}
`;

test('an @empty arm of plain elements, text and values stays on its list and costs no branch', async () => {
	const result = await compile(page('books', ' @empty {\n\t\t\t\t<li title={tips[0]}>No books, <b>{tips[0]}</b></li>\n\t\t\t}'));
	expect(collectTsrxModuleDiagnostics(result).filter((each) => each.severity === 'error')).toEqual([]);
	expect(result.renderData.branches).toEqual([]);
	expect(result.renderData.repeats).toEqual([expect.objectContaining({ emptyChunkId: expect.any(String) })]);
});

const arms = {
	component: '<li><Hint text="Nothing yet" /></li>',
	branch: '@if (open) { <li>Opened</li> } @else { <li>Closed</li> }',
	list: '<li><ol>@for (const tip of tips; key tip) { <li>{tip}</li> }</ol></li>',
};

for (const [name, arm] of Object.entries(arms))
	for (const collection of ['books', 'books ?? extra'])
		test(`an @empty arm holding ${name} over ${collection} compiles as the @if after the list it stands for`, async () => {
			const lowered = await compile(page(collection, ` @empty {\n\t\t\t\t${arm}\n\t\t\t}`));
			const grouped = collection.includes(' ') ? `(${collection})` : collection;
			const written = await compile(page(collection, `\n\t\t\t@if (!${grouped}?.length) {\n\t\t\t\t${arm}\n\t\t\t}`));
			expect(collectTsrxModuleDiagnostics(lowered).filter((each) => each.severity === 'error')).toEqual([]);
			expect(lowered.protocolView).toEqual(written.protocolView);
			expect(lowered.protocolState).toEqual(written.protocolState);
			expect(lowered.renderData.chunks).toEqual(written.renderData.chunks);
			expect(lowered.symbolModules.modules.map((module) => module.source)).toEqual(
				written.symbolModules.modules.map((module) => module.source),
			);
		});

const wired = {
	'a handler': '<li><button onClick={() => (books = tips)}>None</button></li>',
	'an attach': '<li attach={(li) => li.focus()}>None</li>',
	'a chosen class': "<li class={open ? 'on' : 'off'}>None</li>",
	'a style object': "<li style={{ color: tips[0] }}>None</li>",
};

for (const [name, arm] of Object.entries(wired))
	test(`an @empty arm with ${name} compiles as an @if after the list that counts a Set by its size`, async () => {
		const lowered = await compile(page('books', ` @empty {\n\t\t\t\t${arm}\n\t\t\t}`));
		const written = await compile(
			page('books', `\n\t\t\t@if (!(books?.length ?? books?.size ?? books)) {\n\t\t\t\t${arm}\n\t\t\t}`),
		);
		expect(collectTsrxModuleDiagnostics(lowered).filter((each) => each.severity === 'error')).toEqual([]);
		expect(lowered.protocolView).toEqual(written.protocolView);
		expect(lowered.renderData.branches).toHaveLength(1);
	});

test('an @empty arm holding a spread stays on its list, because an @if cannot rebuild a spread', async () => {
	const result = await compile(
		page('books', ' @empty {\n\t\t\t\t<li {...{ title: tips[0] }}><button onClick={() => (books = tips)}>None</button></li>\n\t\t\t}'),
	);
	expect(collectTsrxModuleDiagnostics(result).filter((each) => each.severity === 'error')).toEqual([]);
	expect(result.renderData.branches).toEqual([]);
});

test('an @empty arm of a list that is a whole @if arm names that placement when it holds a component', async () => {
	const result = await compile(`import { state } from '@markless/core';

function Hint() @{
	<li>Nothing yet</li>
}

export default function Shelf() @{
	let books = state<string[]>([]);
	let open = state(true);

	<ul>
		@if (open) {
			@for (const book of books; key book) { <li>{book}</li> } @empty { <Hint /> }
		}
	</ul>
}
`);
	const errors = collectTsrxModuleDiagnostics(result).filter((each) => each.severity === 'error');
	const construct = errors.find((each) => each.code === 'MARKLESS_PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT');
	expect(construct?.message).toContain('whole content of an @if or @switch arm');
});

test('an @empty arm of a list inside a @try names that placement when it holds a component', async () => {
	const result = await compile(`import { computed } from '@markless/core';

function Hint() @{
	<li>Nothing yet</li>
}

export default function Shelf() @{
	const books = computed(async () => ['Dune']);

	<div>
		@try {
			<ul>
				@for (const book of books; key book) { <li>{book}</li> } @empty { <Hint /> }
			</ul>
		} @pending {
			<p>Loading</p>
		}
	</div>
}
`);
	const construct = collectTsrxModuleDiagnostics(result).find(
		(each) => each.code === 'MARKLESS_PUBLIC_RENDER_UNSUPPORTED_CONSTRUCT',
	);
	expect(construct?.message).toContain('inside a @try');
});

test('an @empty arm joins the side of its list that already holds a construct, so the rows stay placed', async () => {
	const shelf = (rest: string) => `import { state } from '@markless/core';

export default function Shelf() @{
	let books = state<string[]>([]);
	let banner = state(false);

	<ol>
		<li>head</li>
		@if (banner) { <li>notice</li> }
		${rest}
		<li>tail</li>
	</ol>
}
`;
	const arm = '@if (banner) { <li>none yet</li> } @else { <li>none</li> }';
	const lowered = await compile(shelf(`@for (const book of books; key book) { <li>{book}</li> } @empty { ${arm} }`));
	const written = await compile(
		shelf(`@if (!books?.length) { ${arm} }\n\t\t@for (const book of books; key book) { <li>{book}</li> }`),
	);
	expect(collectTsrxModuleDiagnostics(lowered).filter((each) => each.severity === 'error')).toEqual([]);
	expect(lowered.protocolView).toEqual(written.protocolView);
	expect(lowered.renderData.chunks).toEqual(written.renderData.chunks);
});
