import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// What the compiler works out ahead of time has to be what the page would work out itself.
async function graphOf(source: string) {
	const { semanticGraph } = await compileTsrxModule({
		filename: 'src/form.tsui',
		source: `import { shared, state } from '@markless/core';\nconst field = 'name';\n${source}`,
		symbols: [],
	});
	return semanticGraph;
}

async function policyOf(constant: string, handler: string) {
	const graph = await graphOf(`${constant}
export function App() @{
	let count = state(0);
	<button onClick={(event) => { ${handler} }}>{count}</button>
}`);
	return {
		policy: graph.events[0]?.syncPolicy,
		codes: graph.diagnostics.map(({ code }) => code),
	};
}

for (const initial of ['{ [field]: 1, other: 2 }', '[1, , 3]', '{ list: [, 1] }'])
	test(`state(${initial}) starts as the expression, not as a value read off its spelling`, async () => {
		const graph = await graphOf(
			`export function App() @{ let form = state(${initial}); <p>{form.name}</p> }`,
		);
		expect(graph.graphBindings).toEqual([
			expect.objectContaining({ name: 'form', initializerSource: initial }),
		]);
		expect(graph.graphBindings[0]).not.toHaveProperty('initialValue');
	});

test('a computed destructuring key is not the field spelled like its variable', async () => {
	const graph = await graphOf(`export function App() @{
	let form = state({ name: 'a', field: 'b', nested: { field: 'c' } });
	const { [field]: value, ['name']: known, nested: { [field]: inner } } = form;
	<p>{value}{known}{inner}</p>
}`);
	expect(graph.aliases.map(({ name, target }) => [name, target])).toEqual([
		['known', 'form.name'],
	]);
});

test('a shared definition publishes no field under the variable a computed key reads', async () => {
	const graph = await graphOf(`export const useForm = shared(() => {
	let first = state(1);
	return { [field]: first, kept: first };
});`);
	expect(graph.sharedDefinitions[0]!.returnProperties?.map(({ name }) => name)).toEqual(['kept']);
});

for (const [constant, guard] of [
	['const flags = { [field]: true };', 'flags.field'],
	['const flags = { field: true };', 'flags[field]'],
	['', "event[field] === 'Enter'"],
] as const)
	test(`a guard on ${guard} is refused when a key is known only as the page runs`, async () => {
		const { policy, codes } = await policyOf(constant, `if (${guard}) event.preventDefault();`);
		expect(policy).toBeUndefined();
		expect(codes).toEqual(['MARKLESS_SYNC_POLICY_UNEXTRACTABLE']);
	});

for (const [comparison, value] of [
	["1 == '1'", true],
	["1 != '1'", false],
	["'apple' < 'pear'", true],
	["'b' >= 'a'", true],
	['2 > 10', false],
] as const)
	test(`a constant written ${comparison} guards as ${value}`, async () => {
		const { policy } = await policyOf(
			`const same = ${comparison};`,
			'if (same) event.preventDefault();',
		);
		expect(policy).toEqual({
			when: { type: 'constant-truthy', value },
			actions: ['preventDefault'],
		});
	});

test('a cancel in parentheses is the event’s own', async () => {
	const { policy, codes } = await policyOf('', '(event.preventDefault()); count++;');
	expect(policy).toEqual({
		when: { type: 'constant-truthy', value: true },
		actions: ['preventDefault'],
	});
	expect(codes).toEqual([]);
});
