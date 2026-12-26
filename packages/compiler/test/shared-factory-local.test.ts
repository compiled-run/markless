import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const CODE = 'MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE';
const BUTTON = '<button onClick={() => t.go()}>{t.at}</button>';

async function errors(input: { locals?: string; members: string; markup?: string; module?: string; more?: string }) {
	const result = await compileTsrxModule({
		filename: 'src/tally.tsui',
		source: `
import { computed, shared, state } from '@markless/core';
${input.module ?? ''}
export const tally = shared(() => {
	const box = state({ at: 1 });
	${input.locals ?? ''}
	return { ...box, ${input.members} };
}, { scope: 'app' });
${input.more ?? ''}
export function Page() @{
	let open = state(true);
	let rows = state([{ id: 1 }]);
	const t = tally();
	<main>
		<i onClick={() => { open = !open; rows = [...rows, { id: 2 }]; }}>more</i>
		${input.markup ?? BUTTON}
	</main>
}`,
		symbols: [],
	});
	return [
		...result.semanticGraph.diagnostics,
		...result.stateLowering.diagnostics,
		...result.symbolModules.diagnostics,
	].filter((diagnostic) => diagnostic.severity === 'error');
}

test.each([
	['a method reading a const', { locals: 'const step = 5;', members: 'go() { box.at = box.at + step; }' }],
	['a method reading a let', { locals: 'let step = 5;', members: 'go() { box.at = step; }' }],
	['a method writing into an object', { locals: 'const step = { n: 5 };', members: 'go() { step.n = 6; }' }],
	['a method reading a const named like a module one', { module: 'const step = 9;\nexport const nine = step;', locals: 'const step = 5;', members: 'go() { box.at = step; }' }],
	['a computed reading a const', { locals: 'const step = 5;\nconst twice = computed(() => box.at * step);', members: 'twice', markup: '<p>{t.twice}</p>' }],
	['a method called in a row', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: `<ul>@for (const row of rows; key row.id) { <li>${BUTTON}</li> }</ul>` }],
	['a method called in an @if', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: `@if (open) { ${BUTTON} }` }],
	['a method called in an @try', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: `@try { ${BUTTON} } @catch { <p>no</p> }` }],
	['a method handed to another component', { locals: 'const step = 5;', members: 'go() { box.at = step; }', more: 'function Key({ onPick }: { onPick: () => void }) @{ <button onClick={() => onPick()}>key</button> }', markup: '<Key onPick={() => t.go()} />' }],
	['a method called by an attach function', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '<p attach={(node: HTMLElement) => { node.onclick = () => t.go(); }}>{t.at}</p>' }],
])('%s of its shared() callback is refused by name', async (_name, input) => {
	const found = await errors(input);
	expect(found.length).toBeGreaterThan(0);
	for (const diagnostic of found) {
		expect(diagnostic.code).toBe(CODE);
		expect(diagnostic.message).toContain('"step", a local of that callback');
		expect(diagnostic.suggestions[0]!.message).toContain('Move "step" to module scope');
	}
});

test.each([
	['reading a module const', { module: 'const step = 5;', members: 'go() { box.at = box.at + step; }' }],
	['with its own local of the same name', { locals: 'const step = 5;\nbox.at = step;', members: 'go() { const step = 3; box.at = step; }' }],
	['that nothing in the browser calls', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '<p>{t.at}</p>' }],
	['reading a cell and another computed', { locals: 'const twice = computed(() => box.at * 2);', members: 'twice, go() { box.at = twice; }' }],
])('a shared() method %s compiles', async (_name, input) => {
	expect(await errors(input)).toEqual([]);
});
