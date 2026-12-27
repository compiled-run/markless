import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

async function testReads(body: string, condition: string) {
	const { semanticGraph } = await compileTsrxModule({
		filename: 'src/Raid.tsui',
		source: `import { state } from '@markless/core';
import { rate } from './rate.ts';

export function Raid({ extra }: { extra: number }) @{
	let level = state(1);
	let hits = state(0);
	${body}
	<main>
		<button onClick={() => { level++; hits++; }}>Train</button>
		${condition}
	</main>
}
`,
		symbols: [],
	});
	const id = semanticGraph.branchSites[0]!.testComputedGraphNodeId;
	return semanticGraph.graphBindings
		.find((binding) => binding.id === id)
		?.dependencies?.map((read) => read.graphNodeId);
}

const when = (condition: string) => `@if (${condition}) { <p>yes</p> } @else { <p>no</p> }`;

test('a condition over a const of the component body wakes on the state beside it', async () => {
	expect(await testReads('const boss = 4;', when('level >= boss'))).toEqual(['state:level']);
	expect(await testReads('const boss = 2 * 2; const strong = boss + 1;', when('level > strong && hits > 0'))).toEqual(['state:level', 'state:hits']);
	expect(await testReads('const boss = 4;', '@if (level > boss) { <p>a</p> } @else if (hits > boss) { <p>b</p> }')).toEqual(['state:level', 'state:hits']);
	expect(await testReads('const boss = 4;', '@switch (level) { @case boss: { <p>a</p> } @default: { <p>b</p> } }')).toEqual(['state:level']);
});

test('a condition that calls a function of the component body wakes on what the function reads', async () => {
	expect(await testReads('function strong(by: number) { return level > by && hits > 0; }', when('strong(3)'))).toEqual(['state:level', 'state:hits']);
	expect(await testReads('const strong = () => level > 3;', when('!strong()'))).toEqual(['state:level']);
	expect(await testReads('const strong = () => rate(level) > 3;', when('strong()'))).toEqual(['state:level']);
});

test('a condition is left as written when its const holds state or a prop, its function writes, or nothing in it changes', async () => {
	expect(await testReads('const start = level * 2;', when('hits > start'))).toBeUndefined();
	expect(await testReads('const start = extra * 2;', when('hits > start'))).toBeUndefined();
	expect(await testReads('let calls = 0; const strong = () => { calls++; return level > 3; };', when('strong()'))).toBeUndefined();
	expect(await testReads('const boss = 4;', when('boss > 3'))).toBeUndefined();
	expect(await testReads('', when('level'))).toBeUndefined();
});
