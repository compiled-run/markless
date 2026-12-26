import { expect, test } from 'vitest';
import { adoptStreamedArmPatches } from '../src/resume-stream-patches.ts';

type Definition = { readonly id: string; readonly name: string; readonly graphNodeIds: string[] };
type Seed = {
	readonly graphNodeId: string;
	readonly deriveSymbolId: string;
	readonly dependencies: [];
};

const definition = (id: string): Definition => ({
	id,
	name: id,
	graphNodeIds: [`${id}/state:value`],
});
const seed = (graphNodeId: string): Seed => ({
	graphNodeId,
	deriveSymbolId: `${graphNodeId}:derive`,
	dependencies: [],
});

function adopt(
	shell: { readonly sharedDefinitions?: Definition[]; readonly sharedSeeds?: Seed[] },
	patches: ReadonlyArray<{ readonly runner: string; readonly state: object }>,
) {
	const decoded = {
		state: { version: 1, cells: [], computed: [], ...shell },
		view: {
			version: 1,
			locators: [],
			events: [],
			asyncBoundaries: patches.map((patch, index) => ({
				id: `b:${index}`,
				runnerGraphNodeId: patch.runner,
			})),
		},
	};
	const script = (attribute: string, value: string, content: unknown) => ({
		textContent: JSON.stringify(content),
		getAttribute: (name: string) => (name === attribute ? value : null),
	});
	const scripts = patches.flatMap((patch, index) => [
		script('data-boundary', `b:${index}`, [0, { locators: [], events: [] }]),
		script('data-graph-node', patch.runner, { cells: [], computed: [], ...patch.state }),
	]);
	const root = {
		ownerDocument: {
			querySelectorAll: (selector: string) =>
				selector.startsWith('template') ? [] : scripts,
		},
	};
	return adoptStreamedArmPatches(decoded as never, root as never).state as {
		readonly sharedDefinitions?: Definition[];
		readonly sharedSeeds?: Seed[];
	};
}

// A shared family first rendered inside a streamed arm reaches the page only through that arm's patch.
test('the shared families a streamed arm first used join the ones the shell served', () => {
	const state = adopt({ sharedDefinitions: [definition('shared:menu')] }, [
		{
			runner: 'computed:choices',
			state: { sharedDefinitions: [definition('shared:listbox')] },
		},
	]);

	expect(state.sharedDefinitions?.map((entry) => entry.id)).toEqual([
		'shared:menu',
		'shared:listbox',
	]);
});

test('two streamed arms that both first used a family and seeded nodes add each once', () => {
	const state = adopt({}, [
		{
			runner: 'computed:rows',
			state: {
				sharedDefinitions: [definition('shared:tally')],
				sharedSeeds: [seed('r:a:tally/state:value')],
			},
		},
		{
			runner: 'computed:totals',
			state: {
				sharedDefinitions: [definition('shared:tally'), definition('shared:badge')],
				sharedSeeds: [seed('r:b:tally/state:value')],
			},
		},
	]);

	expect(state.sharedDefinitions?.map((entry) => entry.id)).toEqual([
		'shared:tally',
		'shared:badge',
	]);
	expect(state.sharedSeeds?.map((entry) => entry.graphNodeId)).toEqual([
		'r:a:tally/state:value',
		'r:b:tally/state:value',
	]);
});

test('two streamed arms that show one value each bring their own shared families', () => {
	const state = adopt({}, [
		{ runner: 'computed:user', state: { sharedDefinitions: [definition('shared:menu')] } },
		{ runner: 'computed:user', state: { sharedDefinitions: [definition('shared:listbox')] } },
	]);
	expect(state.sharedDefinitions?.map(({ id }) => id)).toEqual(['shared:menu', 'shared:listbox']);
});
