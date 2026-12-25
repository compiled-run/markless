import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

const CODE = 'MARKLESS_HANDLER_READS_RENDER_LOCAL';

const component = (body: string, attach: string) => `
import { state } from '@markless/core';
export function Page({ size }: { size: number }) @{
	let count = state(0);
	${body}
	<div attach={(node: HTMLElement) => { ${attach} }} onClick={() => count++}>{count}</div>
}`;

async function errors(source: string) {
	const result = await compileTsrxModule({ filename: 'src/page.tsrx', source, symbols: [] });
	return [
		...result.semanticGraph.diagnostics,
		...result.stateLowering.diagnostics,
		...result.captureAnalysis.diagnostics,
	].filter((diagnostic) => diagnostic.severity === 'error');
}

test.each([
	['an object it writes', 'const held = { from: 0 };', 'node.onpointermove = (e) => { held.from = e.clientX; };'],
	['a let', 'let held = 1;', 'node.title = String(held);'],
	['a destructured value', 'const { a: held } = { a: 1 };', 'node.title = String(held);'],
	['a const built from a prop', 'const held = size + 1;', 'node.title = String(held);'],
	['a const built from state', 'const held = count + 1;', 'node.title = String(held);'],
])('an inline attach function using %s of the component body is refused by name', async (_name, body, attach) => {
	const found = await errors(component(body, attach));
	expect(found.map(({ code }) => code)).toEqual([CODE]);
	expect(found[0]!.message).toContain('`attach`');
	expect(found[0]!.message).toContain('`held`');
	expect(found[0]!.suggestions[0]!.message).toContain('inside the attach function');
});

test.each([
	['a list row', 'let rows = state([{ id: 1 }]);', '<ul>@for (const row of rows; key row.id) { let held = 1; <li ATTACH>x</li> }</ul>'],
	['an @if', 'let open = state(true);', '<div>@if (open) { let held = 1; <p ATTACH>x</p> }</div>'],
	['an @try', '', '<div>@try { let held = 1; <p ATTACH>x</p> } @catch { <p>no</p> }</div>'],
])('an inline attach function in %s using a local declared there is refused', async (_name, body, markup) => {
	const found = await errors(`
import { state } from '@markless/core';
export function Page() @{
	${body}
	${markup.replace('ATTACH', 'attach={(node: HTMLElement) => { node.title = String(held); }}')}
}`);
	expect(found.map(({ code }) => code)).toEqual([CODE]);
});

test.each([
	['a const of plain data', 'const held = { from: 0 };', 'node.title = String(held.from);'],
	['its own local of the same name', 'const held = { from: 0 };', 'const held = { from: 1 }; held.from = 2; node.title = String(held.from);'],
	['a parameter of the same name', 'let held = 1;', '[2].forEach((held) => { node.title = String(held); });'],
	['a field of the same name', 'let held = 1;', 'node.title = String({ held: 2 }.held);'],
	['only the type of a let', 'let held = 1;', 'const other: typeof held = 2; node.title = String(other);'],
	['a prop and state', '', 'node.title = String(size + count);'],
])('an inline attach function using %s compiles', async (_name, body, attach) => {
	expect(await errors(component(body, attach))).toEqual([]);
});
