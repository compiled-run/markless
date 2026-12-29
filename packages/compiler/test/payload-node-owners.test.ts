import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import type { PublicRenderModuleInput } from '../src/artifacts.ts';
import { componentOwnedStateNodes } from '../src/passes/public-render/shared.ts';

const filename = 'src/Accordion.tsui';

// Three components declaring one computed name, the accordion Item/Trigger/Content shape.
const source = `
import { computed, state } from '@markless/core';

function AccordionItem({ open }) @{
	const isOpen = computed(() => open === true);
	<div class={isOpen ? 'item open' : 'item'}>Item</div>
}

function AccordionTrigger({ open }) @{
	const isOpen = computed(() => open === true);
	<button aria-expanded={isOpen}>Trigger</button>
}

function AccordionContent({ open }) @{
	const isOpen = computed(() => open === true);
	<section hidden={isOpen}>Content</section>
}

export function App() @{
	let open = state(false);
	<>
		<AccordionItem open={open} />
		<AccordionTrigger open={open} />
		<AccordionContent open={open} />
	</>
}
`;

async function accordionRenderInput(): Promise<PublicRenderModuleInput> {
	const compiled = await compileTsrxModule({ filename, source, symbols: [] });
	return {
		source: { filename, source },
		semanticGraph: compiled.semanticGraph,
		renderData: compiled.renderData,
		publicRenderPlan: compiled.publicRenderPlan,
		symbolResolver: compiled.symbolResolver,
		captureAnalysis: compiled.captureAnalysis,
		protocolState: compiled.protocolState,
		protocolView: compiled.protocolView,
	};
}

function computedOwners(input: PublicRenderModuleInput): Record<string, ReadonlyArray<number>> {
	return Object.fromEntries(
		['AccordionItem', 'AccordionTrigger', 'AccordionContent'].map((componentName) => [
			componentName,
			componentOwnedStateNodes(input, componentName, 'App').computedIndexes,
		]),
	);
}

test('same-module components declaring one computed name each own their own record', async () => {
	const input = await accordionRenderInput();

	expect(input.protocolState.computed.map((computed) => computed.graphNodeId)).toEqual([
		'computed:AccordionItem.isOpen',
		'computed:AccordionTrigger.isOpen',
		'computed:AccordionContent.isOpen',
	]);
	expect(computedOwners(input)).toEqual({
		AccordionItem: [0],
		AccordionTrigger: [1],
		AccordionContent: [2],
	});
});

// Pins the cells and the computed resolving duplicate ids independently: a cell
// spelling an id the computed also spell must not consume the declarations the
// computed pass still needs. One shared queue drained across both passes hands
// every computed record to the wrong component.
test('a cell spelling a shared computed id does not steal the computed records', async () => {
	const input = await accordionRenderInput();
	const servedComputedCell = {
		...input.protocolState.cells[0]!,
		graphNodeId: 'computed:AccordionItem.isOpen',
		name: 'isOpen',
	};
	const spliced: PublicRenderModuleInput = {
		...input,
		protocolState: {
			...input.protocolState,
			cells: [...input.protocolState.cells, servedComputedCell],
		},
	};

	expect(computedOwners(spliced)).toEqual({
		AccordionItem: [0],
		AccordionTrigger: [1],
		AccordionContent: [2],
	});
});

// A joined text derive is read by a DOM update rather than a chunk slot, so its
// record belongs to the component rendering the text; filed under the root, a
// child instance's update subscribed to a derive nothing ever ran.
test('a joined text derive is owned by the component that renders it', async () => {
	const joined = `
import { computed, state } from '@markless/core';

function Chip() @{
	let hits = state(0);
	const twice = computed(() => hits * 2);
	<i onClick={() => hits++}>chip {hits}/{twice}</i>
}

export function App() @{
	let count = state(0);
	<main><p>{count} of {count}</p><Chip /><button onClick={() => count++}>go</button></main>
}
`;
	const compiled = await compileTsrxModule({ filename, source: joined, symbols: [] });
	const input: PublicRenderModuleInput = {
		source: { filename, source: joined },
		semanticGraph: compiled.semanticGraph,
		renderData: compiled.renderData,
		publicRenderPlan: compiled.publicRenderPlan,
		symbolResolver: compiled.symbolResolver,
		captureAnalysis: compiled.captureAnalysis,
		protocolState: compiled.protocolState,
		protocolView: compiled.protocolView,
	};
	const owned = (componentName: string) =>
		componentOwnedStateNodes(input, componentName, 'App').computedIndexes.map(
			(index) => input.protocolState.computed[index]!.graphNodeId,
		);

	expect(owned('Chip')).toEqual(['computed:twice', 'computed:templateExpression:0']);
	expect(owned('App')).toEqual(['computed:templateExpression:1']);
});

// A computed minted for a component-edge prop is read by the edge, not by a
// chunk slot, so it belongs to the component that wrote the edge - not the
// module's first component. Owned by the wrong one, every rendered instance of
// the right one renders it once as a static value and never re-derives it.
test('a computed minted for a component-edge prop belongs to the component writing the edge', async () => {
	const edgeFilename = 'src/Group.tsui';
	const edgeSource = `
import { state } from '@markless/core';

function Box({ on, locked }) @{
	<button disabled={locked}>{on ? 'on' : 'off'}</button>
}

export function Group({ children }) @{
	let picked = state(['a']);
	<section>{children}</section>
}

export function Entry({ name, locked }) @{
	let held = state({ list: ['a'] });
	<Box on={held.list.includes(name)} locked={held.list.length > 1 || locked === true} />
}
`;
	const compiled = await compileTsrxModule({
		filename: edgeFilename,
		source: edgeSource,
		symbols: [],
	});
	const input: PublicRenderModuleInput = {
		source: { filename: edgeFilename, source: edgeSource },
		semanticGraph: compiled.semanticGraph,
		renderData: compiled.renderData,
		publicRenderPlan: compiled.publicRenderPlan,
		symbolResolver: compiled.symbolResolver,
		captureAnalysis: compiled.captureAnalysis,
		protocolState: compiled.protocolState,
		protocolView: compiled.protocolView,
	};
	// Box's own `{on ? 'on' : 'off'}` mints one too; only the two edge expressions are Entry's.
	const edgeIds = new Set(
		compiled.semanticGraph.graphBindings.flatMap((binding) =>
			binding.id.startsWith('computed:templateExpression:') &&
			binding.functionSource?.includes('held.')
				? [binding.id]
				: [],
		),
	);
	const edgeComputed = input.protocolState.computed.flatMap((computed, index) =>
		edgeIds.has(computed.graphNodeId) ? [index] : [],
	);
	expect(edgeComputed.length).toBe(2);
	expect(componentOwnedStateNodes(input, 'Entry', 'Group').computedIndexes).toEqual(edgeComputed);
	expect(componentOwnedStateNodes(input, 'Group', 'Group').computedIndexes).toEqual([]);
});

test('an exported component carries the shared state it shows or its handlers use, wherever it stands in the file', async () => {
	const cartFilename = 'src/Cart.tsui';
	const cartSource = `
import { computed, shared, state } from '@markless/core';
export const cart = shared(() => {
	let saved = state('[]');
	const lines = computed(() => JSON.parse(saved) as string[]);
	return { lines, add(id: string) { saved = JSON.stringify([...lines, id]); }, clear() { saved = '[]'; } };
});
export function Title() @{ <h3>Order</h3> }
export function Buy() @{ <button onClick={() => cart.add('mug')}>Buy</button> }
export function Clear() @{ <button onClick={() => cart.clear()}>Clear</button> }
function Private() @{ <button onClick={() => cart.add('hat')}>Hat</button> }
export function Offer() @{ <div><Private /></div> }
export function Link({ go }) @{ <button onClick={go}>Go</button> }
export function Passes() @{ <Link go={() => cart.add('cap')} /> }
export function Shows() @{ <b>{cart.lines.length}</b> }
`;
	const compiled = await compileTsrxModule({
		filename: cartFilename,
		source: cartSource,
		symbols: [],
	});
	const input: PublicRenderModuleInput = {
		...compiled,
		source: { filename: cartFilename, source: cartSource },
	};
	const carried = (name: string) => {
		const { cellIndexes, computedIndexes } = componentOwnedStateNodes(input, name, 'Title');
		return [cellIndexes.length, computedIndexes.length];
	};
	expect(
		Object.fromEntries(
			['Buy', 'Clear', 'Private', 'Offer', 'Link', 'Passes', 'Shows'].map((name) => [
				name,
				carried(name),
			]),
		),
	).toEqual({
		Buy: [1, 1],
		Clear: [1, 0],
		// The exported component that renders it carries its state.
		Private: [0, 0],
		Offer: [1, 1],
		Link: [0, 0],
		Passes: [1, 1],
		Shows: [1, 1],
	});
});
