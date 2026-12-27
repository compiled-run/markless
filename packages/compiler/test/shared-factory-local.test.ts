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
	['a method reading what a call returned', { locals: 'const step = Math.random();', members: 'go() { box.at = box.at + step; }' }],
	['a method writing into an object of the callback', { locals: 'const step = { n: 5 };', members: 'go() { step.n = 6; }' }],
	['a method reading what a call returned, named like a module one', { module: 'const step = 9;\nexport const nine = step;', locals: 'const step = Math.random();', members: 'go() { box.at = step; }' }],
	['a computed reading what a call returned', { locals: 'const step = Math.random();\nconst twice = computed(() => box.at * step);', members: 'twice', markup: '<p>{t.twice}</p>' }],
	['a method reading a list handed to code the build cannot read', { module: "import { sortInPlace } from 'lists';", locals: 'const step = [1];', members: 'go() { sortInPlace(step); box.at = step[0]; }' }],
	['a method called in a row', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: `<ul>@for (const row of rows; key row.id) { <li>${BUTTON}</li> }</ul>` }],
	['a method called in an @if', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: `@if (open) { ${BUTTON} }` }],
	['a method called in an @try', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: `@try { ${BUTTON} } @catch { <p>no</p> }` }],
	['a method handed to another component', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', more: 'function Key({ onPick }: { onPick: () => void }) @{ <button onClick={() => onPick()}>key</button> }', markup: '<Key onPick={() => t.go()} />' }],
	['a method called by an attach function', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: '<p attach={(node: HTMLElement) => { node.onclick = () => t.go(); }}>{t.at}</p>' }],
	['a method called after a handler local of that name', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: '<button onClick={() => { const step = 3; t.go(); console.log(step); }}>{t.at}</button>' }],
	['a method called where the handler parameter has that name', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: '<button onClick={(step: MouseEvent) => { t.go(); console.log(step); }}>{t.at}</button>' }],
	['a method called in a row, after a handler local of that name', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: '<ul>@for (const row of rows; key row.id) { <li><button onClick={() => { const step = row.id; t.go(); console.log(step); }}>{t.at}</button></li> }</ul>' }],
	['a method called in an @if, after a handler local of that name', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: '@if (open) { <button onClick={() => { const step = 3; t.go(); console.log(step); }}>{t.at}</button> }' }],
	['a method called in an @try, after a handler local of that name', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: '@try { <button onClick={() => { const step = 3; t.go(); console.log(step); }}>{t.at}</button> } @catch { <p>no</p> }' }],
	['a method called by an attach function with a local of that name', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', markup: '<p attach={(node: HTMLElement) => { const step = 3; node.onclick = () => t.go(); node.title = String(step); }}>{t.at}</p>' }],
	['a method handed on by a callback with a local of that name', { locals: 'const step = Math.random();', members: 'go() { box.at = step; }', more: 'function Key({ onPick }: { onPick: () => void }) @{ <button onClick={() => onPick()}>key</button> }', markup: '<Key onPick={() => { const step = 3; t.go(); console.log(step); }} />' }],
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
	['a method called after a handler local of that name', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '<button onClick={() => { const step = 3; t.go(); console.log(step); }}>{t.at}</button>' }],
	['a method called where the handler parameter has that name', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '<button onClick={(step: MouseEvent) => { t.go(); console.log(step); }}>{t.at}</button>' }],
	['a method called in a row, after a handler local of that name', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '<ul>@for (const row of rows; key row.id) { <li><button onClick={() => { const step = row.id; t.go(); console.log(step); }}>{t.at}</button></li> }</ul>' }],
	['a method called in an @if, after a handler local of that name', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '@if (open) { <button onClick={() => { const step = 3; t.go(); console.log(step); }}>{t.at}</button> }' }],
	['a method called in an @try, after a handler local of that name', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '@try { <button onClick={() => { const step = 3; t.go(); console.log(step); }}>{t.at}</button> } @catch { <p>no</p> }' }],
	['a method called by an attach function with a local of that name', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '<p attach={(node: HTMLElement) => { const step = 3; node.onclick = () => t.go(); node.title = String(step); }}>{t.at}</p>' }],
	['a method handed on by a callback with a local of that name', { locals: 'const step = 5;', members: 'go() { box.at = step; }', more: 'function Key({ onPick }: { onPick: () => void }) @{ <button onClick={() => onPick()}>key</button> }', markup: '<Key onPick={() => { const step = 3; t.go(); console.log(step); }} />' }],
])('%s compiles when the local is a fixed value', async (_name, input) => {
	expect(await errors(input)).toEqual([]);
});

test.each([
	['reading a module const', { module: 'const step = 5;', members: 'go() { box.at = box.at + step; }' }],
	['reading a const of the callback', { locals: 'const step = 5;', members: 'go() { box.at = box.at + step; }' }],
	['handing on one entry of a fixed list', { module: "import { send } from 'lists';", locals: 'const step = [1, 2];', members: 'go() { const next = step[step.indexOf(box.at) + 1]; send(step[0]); box.at = next; }' }],
	['with its own local of the same name', { locals: 'const step = 5;\nbox.at = step;', members: 'go() { const step = 3; box.at = step; }' }],
	['that nothing in the browser calls', { locals: 'const step = 5;', members: 'go() { box.at = step; }', markup: '<p>{t.at}</p>' }],
	['reading a cell and another computed', { locals: 'const twice = computed(() => box.at * 2);', members: 'twice, go() { box.at = twice; }' }],
	['reading its own state, called after a handler local of its callback local\'s name', { locals: 'const step = 5;\nbox.at = step;', members: 'go() { box.at = 1; }', markup: '<button onClick={() => { const step = 3; t.go(); console.log(step); }}>{t.at}</button>' }],
])('a shared() method %s compiles', async (_name, input) => {
	expect(await errors(input)).toEqual([]);
});

test.each([
	['a method reading a let that is written again', { locals: 'let step = 5;\nstep = 6;', members: 'go() { box.at = step; }' }],
	['a method adding to a list', { locals: 'const step = [1];', members: 'go() { step.push(2); box.at = step.length; }' }],
	['a method reading a list its callback added to', { locals: 'const step = [1];\nstep.push(2);', members: 'go() { box.at = step.length; }' }],
	['a method whose helper adds to a list', { locals: 'const step = [1];\nconst add = () => { step.push(2); };', members: 'go() { add(); box.at = step.length; }' }],
])('%s is refused by name, beside the write itself', async (_name, input) => {
	const found = (await errors(input)).filter(({ code }) => code === CODE);
	expect(found).toHaveLength(1);
	expect(found[0]!.message).toContain('"step", a local of that callback');
});

async function startErrors(callback: string, module = '') {
	const result = await compileTsrxModule({
		filename: 'src/tally.tsui',
		source: `
import { shared, state } from '@markless/core';
${module}
export const tally = shared(() => { ${callback} return { ...box, go() { box.at = 1; } }; }, { scope: 'app' });
export function Page() @{ const t = tally(); ${BUTTON} }`,
		symbols: [],
	});
	return result.symbolModules.diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
}

test.each([
	['a const', 'const step = 5; const box = state({ at: step });', ''],
	['a let', 'let step = 5; const box = state({ at: step + 1 });', ''],
	['a const named like a module one', 'const step = 5; const box = state({ at: step });', 'const step = 9;'],
])('a start value of shared() state reading %s of the callback is refused by name', async (_name, callback, module) => {
	const found = await startErrors(callback, module);
	expect(found.map(({ code }) => code)).toEqual([CODE]);
	expect(found[0]!.title).toBe('A shared() start value reads "step", a local of the shared() callback');
	expect(found[0]!.suggestions[0]!.message).toContain('Move "step" to module scope');
});

test.each([
	['a module const', 'const box = state({ at: step });', 'const step = 5;'],
	['a call of a module function', 'const box = state({ at: first() });', 'const first = () => Date.now();'],
	['a type of the callback', 'type Step = { at: number }; const box = state<Step>({ at: Date.now() });', ''],
])('a start value of shared() state reading %s compiles', async (_name, callback, module) => {
	expect(await startErrors(callback, module)).toEqual([]);
});
