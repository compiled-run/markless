import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const family = `import { shared, state } from '@markless/core';

export const picksState = shared(
	() => {
		const picks = state({ chosen: [] as string[] });

		return { ...picks };
	},
	{ scope: 'subtree' },
);

export function PicksRoot({ chosen = [], children }: { readonly chosen?: string[]; readonly children?: unknown }) @{
	const picks = picksState();
	picks.chosen = chosen;

	<div>{children}</div>
}

export function PicksItem({ value }: { readonly value: string }) @{
	const picks = picksState();

	<span>{picks.chosen.includes(value) ? 'on' : 'off'}</span>
}
`;

const wrapped = `import { PicksItem, PicksRoot } from './picks.tsui';

function Inner() @{
	<PicksRoot chosen={['one']}><PicksItem value="one" /></PicksRoot>
}

export function Picked() @{
	<section><Inner /></section>
}
`;

const page = (body: string) => `import { computed, state } from '@markless/core';
import { PicksItem, PicksRoot } from './picks.tsui';
import { Picked } from './wrapped.tsui';

function Note() @{
	let hits = state(0);
	<button type="button" onClick={() => hits++}>{hits}</button>
}

export function Page() @{
	let shown = state(false);
	let rows = state(['a']);
	const later = computed(async () => (shown ? 'late' : 'later'));

	<main>
		<button type="button" onClick={() => (shown = !shown)}>Show</button>
		<button type="button" onClick={() => rows.push('b')}>Add</button>
		${body}
	</main>
}
`;

type Interfaces = NonNullable<Parameters<typeof compileTsrxModule>[0]['importedModuleInterfaces']>;

const compile = (filename: string, source: string, importedModuleInterfaces: Interfaces = {}) =>
	compileTsrxModule({ filename, source, symbols: [], importedModuleInterfaces });

const picks = compile('src/picks.tsui', family);
const picked = picks.then(({ moduleGraphInterface }) =>
	compile('src/wrapped.tsui', wrapped, { './picks.tsui': moduleGraphInterface }),
);

async function demand(body: string) {
	const compiled = await compile('src/page.tsui', page(body), {
		'./picks.tsui': (await picks).moduleGraphInterface,
		'./wrapped.tsui': (await picked).moduleGraphInterface,
	});
	return compiled.runtimeDemandMaps['plain-ssr'].freshSharedSeeds;
}

const seeding = async (compiled: typeof picks) =>
	(await compiled).moduleGraphInterface.render.components.flatMap((component) =>
		component.sharedSeeds ? [component.componentName] : [],
	);

test('a component that seeds a shared() instance says so, as does each one that renders it, and a part that only reads it does not', async () => {
	expect(await seeding(picks)).toEqual(['PicksRoot']);
	expect(await seeding(picked)).toEqual(['Inner', 'Picked']);
});

test.each([
	['an @if', '@if (shown) { <PicksRoot chosen={[]} /> }'],
	['an @if, through what its component renders', '@if (shown) { <Picked /> }'],
	['a @switch', '@switch (shown) { @case true: { <PicksRoot chosen={[]} /> } @default: { <p>none</p> } }'],
	['the rows of an @if', "@if (shown) { <ul>@for (const each of rows; key each) { <li><Picked /></li> }</ul> }"],
	['an @if inside a @try', '@try { <div><p>{later}</p>@if (shown) { <Picked /> }</div> } @pending { <p>wait</p> }'],
	['a @try', '@try { <div><p>{later}</p><Picked /></div> } @pending { <p>wait</p> }'],
])('%s holding a component that seeds a shared() instance needs the fresh seed read', async (_, body) => {
	expect(await demand(body)).toBe(true);
});

test.each([
	['a seeded widget outside every arm', '<PicksRoot chosen={[]} />'],
	['a seeded widget beside an @if holding another component', '<PicksRoot chosen={[]} />@if (shown) { <Note /> }'],
	['a seeded widget beside a @try', '<Picked />@try { <div><p>{later}</p><Note /></div> } @pending { <p>wait</p> }'],
	['a part in an @if inside its widget', '<PicksRoot chosen={[]}>@if (shown) { <PicksItem value="one" /> }</PicksRoot>'],
])('%s does not', async (_, body) => {
	expect(await demand(body)).toBeUndefined();
});
