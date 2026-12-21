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

const page = (arm: boolean) => `import { state } from '@markless/core';
import { PicksRoot } from './picks.tsrx';

export function Page() @{
	let shown = state(${arm ? 'false' : 'true'});

	<main>
		<button type="button" onClick={() => (shown = true)}>Show</button>
		${arm ? '@if (shown) { <PicksRoot chosen={[]} /> }' : '<PicksRoot chosen={[]} />'}
	</main>
}
`;

async function demand(filename: string, source: string) {
	const compiled = await compileTsrxModule({ filename, source, symbols: [] });
	return compiled.runtimeDemandMaps['plain-ssr'];
}

test('a module whose root seeds a shared() instance tells the build so', async () => {
	expect((await demand('src/picks.tsrx', family)).sharedSeeds).toBe(true);
	expect((await demand('src/page.tsrx', page(false))).sharedSeeds).toBeUndefined();
});

test('a module with a component in an @if arm tells the build so, and one without does not', async () => {
	expect((await demand('src/page.tsrx', page(true))).armComponents).toBe(true);
	expect((await demand('src/page.tsrx', page(false))).armComponents).toBeUndefined();
	expect((await demand('src/picks.tsrx', family)).armComponents).toBeUndefined();
});
