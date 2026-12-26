import { describe, expect, test } from 'vitest';
import { reducedStaticDependencies } from '../src/build/bundle-graph.ts';

type Imports = Record<string, string[]>;

function graphOf(imports: Imports) {
	return Object.fromEntries(
		Object.entries(imports).map(([name, deps]) => [name, { imports: deps }] as const),
	);
}

// The definition of a transitive reduction: a→d stays unless d is reachable from another immediate dependency of a.
function expectedReduction(imports: Imports) {
	const reaches = (from: string, to: string) => {
		const seen = new Set<string>();
		const pending = [from];
		for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
			if (name === to) return true;
			if (seen.has(name)) continue;
			seen.add(name);
			pending.push(...imports[name]!);
		}
		return false;
	};
	return Object.fromEntries(
		Object.entries(imports).map(([name, deps]) => [
			name,
			[...new Set(deps)]
				.filter((dep) => !deps.some((other) => other !== dep && reaches(other, dep)))
				.sort(),
		]),
	);
}

function reduced(imports: Imports, onClosure?: (name: string) => void) {
	const result = reducedStaticDependencies(graphOf(imports), onClosure);
	return Object.fromEntries([...result].map(([name, deps]) => [name, [...deps].sort()]));
}

function chain(length: number): Imports {
	return Object.fromEntries(
		Array.from({ length }, (_, index) => [`m${index}`, index + 1 < length ? [`m${index + 1}`] : []]),
	);
}

// Every module imports every later module: the reduction keeps only the next link.
function denseChain(length: number): Imports {
	return Object.fromEntries(
		Array.from({ length }, (_, index) => [
			`m${index}`,
			Array.from({ length: length - index - 1 }, (_, offset) => `m${index + offset + 1}`),
		]),
	);
}

function wideFanOut(width: number): Imports {
	const leaves = Array.from({ length: width }, (_, index) => `leaf${index}`);
	return {
		entry: ['hub', ...leaves, 'shared'],
		hub: [...leaves],
		...Object.fromEntries(leaves.map((leaf) => [leaf, ['shared']])),
		shared: [],
	};
}

function randomDag(seed: number, size: number, density: number): Imports {
	let state = seed;
	const next = () => {
		state = (state * 1103515245 + 12345) % 2147483648;
		return state / 2147483648;
	};
	const names = Array.from({ length: size }, (_, index) => `n${index}`);
	const order = [...names].sort(() => next() - 0.5);
	const imports: Imports = Object.fromEntries(names.map((name) => [name, []]));
	for (let from = 0; from < size; from++) {
		for (let to = from + 1; to < size; to++) {
			if (next() < density) imports[order[from]!]!.push(order[to]!);
		}
	}
	return imports;
}

const dags: Array<[string, Imports]> = [
	['empty', {}],
	['single module', { a: [] }],
	['diamond', { a: ['b', 'c', 'd'], b: ['d'], c: ['d'], d: [] }],
	['nested diamonds', { a: ['b', 'c', 'e'], b: ['d'], c: ['d'], d: ['e', 'f'], e: ['f'], f: [] }],
	['chain', chain(12)],
	['dense chain', denseChain(12)],
	['wide fan-out', wideFanOut(40)],
	['disconnected parts', { a: ['b'], b: [], c: ['d', 'b'], d: ['b'], e: [] }],
	['duplicate imports', { a: ['b', 'b', 'c'], b: ['c'], c: [] }],
	...[1, 2, 3, 4, 5, 6].map(
		(seed) => [`random dag ${seed}`, randomDag(seed, 20, seed / 10)] as [string, Imports],
	),
];

describe('static dependency reduction', () => {
	test.each(dags)('%s: drops exactly the edges another dependency already reaches', (_, imports) => {
		expect(reduced(imports)).toEqual(expectedReduction(imports));
	});

	test.each([
		{ a: ['a'] },
		{ a: ['b', 'c'], b: ['c', 'a'], c: [] },
		{ entry: ['x', 'y'], x: ['y'], y: ['z'], z: ['y'] },
	])('a graph with a cycle keeps every edge: %j', (imports) => {
		expect(reduced(imports)).toEqual(
			Object.fromEntries(
				Object.entries(imports).map(([name, deps]) => [name, [...new Set(deps)].sort()]),
			),
		);
	});

	test('computes each module reach once, not once per import edge', () => {
		for (const imports of [denseChain(14), wideFanOut(30), randomDag(7, 20, 0.4)]) {
			let closures = 0;
			reduced(imports, () => closures++);
			expect(closures).toBe(Object.keys(imports).length);
		}
	});
});
