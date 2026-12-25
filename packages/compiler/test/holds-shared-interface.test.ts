import { expect, test } from 'vitest';
import type { ModuleGraphInterfaceArtifact } from '../src/artifacts.ts';
import { compileTsrxModule } from '../src/index.ts';

/**
 * A module's records carry every shared() definition it knows, and a page's
 * records those of each component it renders. Only such a page may load the
 * graph's shared() code, and each such page must.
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

const page = (name: string, body: string) => `import { state } from '@markless/core';
import { default as Item } from './item.tsrx';
export default function ${name}() @{
	let shown = state(true);
	<main>
		<button onClick={() => (shown = !shown)}>flip</button>
		${body}
	</main>
}
`;

const plain = `export default function Item() @{
	<h2>plain</h2>
}
`;

const counter = (scope: string) => `import { shared, state } from '@markless/core';
const useCount = shared(() => {
	let count = state(0);
	return { get count() { return count; }, add() { count++; } };
}${scope});
export default function Item() @{
	const store = useCount();
	<button onClick={() => store.add()}>{store.count}</button>
}
`;

test('a page whose components have no shared() definition holds none', async () => {
	const item = await moduleInterface('src/item.tsrx', plain);
	expect(item).not.toHaveProperty('holdsShared');
	const top = await moduleInterface('src/page.tsrx', page('Page', '<Item />'), { './item.tsrx': item });
	expect(top).not.toHaveProperty('holdsShared');
	expect(top.render.components.some((component) => component.holdsShared)).toBe(false);
});

test.each([
	['the whole app shares', ''],
	['one part of a page shares', ", { scope: 'subtree' }"],
])('a page rendering a component with a definition %s holds it, however deep and inside an @if', async (_, scope) => {
	const item = await moduleInterface('src/item.tsrx', counter(scope));
	expect(item.holdsShared).toBe(true);
	const shelf = await moduleInterface('src/shelf.tsrx', page('Shelf', '@if (shown) { <Item /> }'), {
		'./item.tsrx': item,
	});
	expect(shelf.holdsShared).toBe(true);
	const top = await moduleInterface('src/page.tsrx', page('Page', '<Item />'), { './item.tsrx': shelf });
	expect(top.holdsShared).toBe(true);
});

test('a page rendering a component nothing is known of may hold one', async () => {
	const top = await moduleInterface('src/page.tsrx', page('Page', '<Item />'));
	expect(top.holdsShared).toBe(true);
});
