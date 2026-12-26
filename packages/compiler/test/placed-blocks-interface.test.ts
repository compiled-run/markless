import { expect, test } from 'vitest';
import type { ModuleGraphInterfaceArtifact } from '../src/artifacts.ts';
import { compileTsrxModule } from '../src/index.ts';

/**
 * The records of an @if, @switch or @try inside a placed component name that
 * component's own ids, so the page loads the code that gives them their
 * instance. A page that places no such component must not load it.
 */
async function moduleInterface(
	filename: string,
	source: string,
	importedModuleInterfaces: Record<string, ModuleGraphInterfaceArtifact> = {},
) {
	const { moduleGraphInterface } = await compileTsrxModule({
		filename,
		source,
		symbols: [],
		importedModuleInterfaces,
	});
	return moduleGraphInterface;
}

const holding = (graph: ModuleGraphInterfaceArtifact) =>
	graph.render.components.flatMap((component) => (component.blocks ? [component.componentName] : []));

const plain = `export default function Card({ title }: { readonly title: string }) @{
	<h2>{title}</h2>
}
`;

const blocks = {
	'@if': `import { state } from '@markless/core';
export default function Card() @{
	let open = state(false);
	<div>
		<button onClick={() => (open = !open)}>more</button>
		@if (open) { <p>details</p> }
	</div>
}
`,
	'@switch': `import { state } from '@markless/core';
export default function Card() @{
	let step = state('one');
	<div>
		<button onClick={() => (step = 'two')}>next</button>
		@switch (step) {
			@case 'one': { <p>first</p> }
			@default: { <p>rest</p> }
		}
	</div>
}
`,
	'@try': `import { computed } from '@markless/core';
export default function Card() @{
	const name = computed(async () => 'Ada');
	<div>
		@try { <p>{name}</p> } @pending { <p>wait</p> } @catch { <p>failed</p> }
	</div>
}
`,
};

const page = (body: string) => `import { state } from '@markless/core';
import Card from './card.tsui';
export default function Page() @{
	let shown = state(true);
	<main>
		<button onClick={() => (shown = !shown)}>flip</button>
		${body}
	</main>
}
`;

test("a page's own @if beside a component without one does not count as a placed block", async () => {
	const card = await moduleInterface('src/card.tsui', plain);
	expect(holding(card)).toEqual([]);

	const own = await moduleInterface(
		'src/page.tsui',
		page('<Card title="A" /> @if (shown) { <p>shown</p> }'),
		{ './card.tsui': card },
	);
	expect(holding(own)).toEqual(['Page']);
	expect(own).not.toHaveProperty('placedBlocks');
});

test.each(Object.entries(blocks))(
	'a page placing a component with an %s knows it, however deep the component sits',
	async (_, source) => {
		const card = await moduleInterface('src/card.tsui', source);
		expect(holding(card)).toEqual(['Card']);
		expect(card).not.toHaveProperty('placedBlocks');

		const shelf = await moduleInterface(
			'src/shelf.tsui',
			`import { default as Item } from './card.tsui';
export default function Shelf() @{
	<section><Item /></section>
}
`,
			{ './card.tsui': card },
		);
		expect(holding(shelf)).toEqual(['Shelf']);
		expect(shelf.placedBlocks).toBe(true);

		const top = await moduleInterface('src/page.tsui', page('<Card />'), { './card.tsui': shelf });
		expect(top.placedBlocks).toBe(true);
	},
);

test('a component of the same file with an @if is a placed block', async () => {
	const graph = await moduleInterface(
		'src/page.tsui',
		`${blocks['@if'].replace('export default function', 'function')}
export default function Page() @{
	<main><Card /></main>
}
`,
	);
	expect(graph.placedBlocks).toBe(true);
});

test('a component nothing is known of may have a block', async () => {
	const graph = await moduleInterface('src/page.tsui', page('<Card title="A" />'));
	expect(graph.placedBlocks).toBe(true);
	expect(holding(graph)).toEqual(['Page']);
});
