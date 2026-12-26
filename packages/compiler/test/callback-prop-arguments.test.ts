import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';
import { compileTsrxModulesWithInterfaces } from './multi-module-compile-support.ts';

// A callback prop's parameters are the arguments its caller passed, never a DOM event.
const FAMILY = `import { shared, state } from '@markless/core';
export const pickState = shared(
	() => {
		const pick = state({ value: '' });
		return {
			...pick,
			onPick: undefined as ((value: string) => void) | undefined,
			choose(next: string) {
				pick.value = next;
				pick.onPick?.(next);
			},
		};
	},
	{ scope: 'subtree' },
);
export function PickRoot({ onPick, children }) @{
	const pick = pickState();
	pick.onPick = onPick;
	<div>{children}</div>
}
export function PickOption({ value, children }) @{
	const pick = pickState();
	<button type="button" onClick={() => pick.choose(value)}>{children}</button>
}
`;

const consumer = (root: string) => `import { state } from '@markless/core';
import { PickOption, PickRoot } from './pick.tsui';
function Chooser({ onChoose }) @{
	${root}
		<PickOption value="a">A</PickOption>
	</PickRoot>
}
export default function Page() @{
	let picked = state('');
	<div>
		<Chooser onChoose={(next) => (picked = next)} />
		<output>{picked}</output>
	</div>
}
`;

async function relayModule(root: string) {
	const [, page] = await compileTsrxModulesWithInterfaces([
		{ filename: 'src/pick.tsui', source: FAMILY, importSource: './pick.tsui' },
		{ filename: 'src/Page.tsui', source: consumer(root) },
	]);
	const edge = page!.semanticGraph.componentEdges.find((candidate) => candidate.childComponentName === 'PickRoot')!;
	const relay = page!.symbolResolver.symbols.find(
		(symbol) => symbol.kind === 'callback-prop' && symbol.componentEdgeId === edge.id,
	)!;
	return page!.symbolModules.modules.find((module) => module.symbolId === relay.id)!.source;
}

for (const [shape, root] of [
	['handed straight to a widget root', '<PickRoot onPick={onChoose}>'],
	['wrapped with an untyped parameter', '<PickRoot onPick={(value) => onChoose(value)}>'],
	['wrapped with a typed parameter', '<PickRoot onPick={(value: string) => onChoose(value)}>'],
] as const)
	test(`a received callback ${shape} is called with the value, not the event`, async () => {
		const source = await relayModule(root);
		expect(source).toMatch(/context\.capture\.invoke\("capture-slot:prop:Chooser:onChoose#0", \[value\]\)/);
		expect(source).not.toContain('[context.event]');
	});

test('an event handler still reads its first parameter as the event', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Page.tsui',
		symbols: [],
		source: `function Press({ onPress }) @{
	<button type="button" onClick={(event) => onPress(event)}>p</button>
}
export default function Page() @{
	<Press onPress={(seen) => console.log(seen)} />
}
`,
	});
	const handler = result.symbolModules.modules.find((module) => module.kind === 'event-handler')!;
	expect(handler.source).toContain('[context.event]');
});
