import { expect, test } from 'vitest';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

const CARDS = `import { computed } from '@markless/core';
type Card = { name: string; onPick?: (name: string) => void };
export function Tests({ name, onPick }: Card) @{
	<p>
		@if (onPick) { <button type="button" onClick={() => onPick?.(name)}>pick</button> } @else { <i>none</i> }
	</p>
}
export function Keeps({ name, onPick }: Card) @{
	const has = Boolean(onPick);
	<button type="button" title={has ? 'on' : 'off'} onClick={() => onPick?.(name)}>pick</button>
}
export function Calls({ name, onPick }: Card) @{
	<button type="button" onClick={() => onPick?.(name)}>{name}</button>
}
export function Counts({ onPick, count }: { onPick?: () => void; count: number }) @{
	const text = computed(() => typeof onPick + ' ' + count);
	<button type="button" onClick={() => onPick?.()}>{text}</button>
}
export function Labels({ name, label }: { name: string; label?: string }) @{
	<p>
		@if (label) { <b>{label}</b> } @else { <i>{name}</i> }
	</p>
}
`;

async function compile(body: string) {
	const [cards, page] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/cards.tsui', source: CARDS, importSource: './cards.tsui' },
		{
			filename: 'src/page.tsui',
			source: `import { Tests, Calls } from './cards.tsui';
type Card = { name: string; onPick?: (name: string) => void };
${body}`,
		},
	]);
	return { cards: cards!, page: page! };
}

const HANDS = (child: string) => `export function Hands(props: Card) @{
	<section>
		<${child} {...props} />
	</section>
}
`;

test('a component says which callbacks it tells from none, and hands that on', async () => {
	const { cards, page } = await compile(HANDS('Tests'));
	const tested = Object.fromEntries(
		[...cards.moduleGraphInterface.render.components, ...page.moduleGraphInterface.render.components].map(
			(component) => [component.componentName, component.testedCallbackProps],
		),
	);

	expect(tested).toEqual({ Tests: ['onPick'], Keeps: ['onPick'], Counts: ['onPick'], Calls: undefined, Labels: undefined, Hands: ['onPick'] });
});

test('a test of a callback reads the id its caller handed over, and one of a value reads the value', async () => {
	const { cards } = await compile(HANDS('Tests'));
	const reads = cards.symbolModules.modules.flatMap(({ source }) => source.match(/graph\.read\("prop:props", \[[^\]]*\]\)/g) ?? []);

	expect(reads).toContain('graph.read("prop:props", ["__marklessSsrCallbacks", "onPick"])');
	expect(reads).toContain('graph.read("prop:props", ["label"])');
	expect(reads).not.toContain('graph.read("prop:props", ["__marklessSsrCallbacks", "label"])');
});

test('only a callback handed on to a component that tests it needs the runtime that withholds one', async () => {
	const tested = (await compile(HANDS('Tests'))).page;
	const called = (await compile(HANDS('Calls'))).page;

	expect(tested.runtimeDemandMap.relayedCallbacks).toBe(true);
	expect(called.runtimeDemandMap.relayedCallbacks).toBeUndefined();
	expect(JSON.stringify(called.semanticGraph.componentEdges)).not.toContain('relays');
});
