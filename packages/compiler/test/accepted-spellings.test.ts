import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const accepted = {
	'a state helper whose own inner function returns something else': `function useCount() {
	let count = state(0);
	const label = () => { let other = 1; return other; };
	return count;
}
export function App() @{ let count = useCount(); <button onClick={() => count++}>{count}</button> }`,
	'a cancel in parentheses': `export function App() @{
	let count = state(0);
	<a href="/next" onClick={(event) => { (event.preventDefault()); count++; }}>{count}</a>
}`,
	'a spread whose computed key only shares its name with a handler': `const onClick = 'title';
export function App() @{
	let count = state(0);
	const props = { [onClick]: 'Add one' };
	<button {...props} onClick={() => count++}>{count}</button>
}`,
};

for (const [name, source] of Object.entries(accepted))
	test(`${name} compiles`, async () => {
		const { semanticGraph } = await compileTsrxModule({
			filename: 'src/app.tsui',
			source: `import { state } from '@markless/core';\n${source}`,
			symbols: [],
		});
		expect(semanticGraph.diagnostics).toEqual([]);
		expect(semanticGraph.graphBindings).toEqual([
			expect.objectContaining({ kind: 'state', initialValue: 0 }),
		]);
		expect(semanticGraph.events).toHaveLength(1);
	});
