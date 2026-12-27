import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An app ships the check that leaves a new row's closed list to its @if only when a module of it says a row can have one.

const compile = (filename: string, source: string, imported?: Record<string, unknown>) =>
	compileTsrxModule({
		filename,
		source,
		symbols: [],
		...(imported && { importedModuleInterfaces: imported as never }),
	});

const parts = `import { state } from '@markless/core';
import type { Children } from '@markless/core';

export function Panel({ children }: { readonly children?: Children }) @{
	<ul>{children}</ul>
}

export function Order({ id }: { readonly id: string }) @{
	let sizes = state<readonly string[]>([]);
	<section>
		<button type="button" onClick={() => (sizes = ['small'])}>{id}</button>
		@if (sizes.length > 0) { <Panel>@for (const size of sizes; key size) { <li>{size}</li> }</Panel> }
	</section>
}

export function Around({ id }: { readonly id: string }) @{
	<div><Order id={id} /></div>
}

export function Open({ id }: { readonly id: string }) @{
	let sizes = state<readonly string[]>([id]);
	<ul onClick={() => (sizes = [])}>@for (const size of sizes; key size) { <li>{size}</li> }</ul>
}

export function Shut({ id }: { readonly id: string }) @{
	let open = state(false);
	<div onClick={() => (open = true)}>@if (open) { <Panel><b>{id}</b></Panel> }</div>
}

export function Rows({ children }: { readonly children?: Children }) @{
	let ids = state(['a']);
	<div onClick={() => (ids = ['a', 'b'])}>@for (const id of ids; key id) { <p>{id}{children}</p> }</div>
}

export function Beside({ children }: { readonly children?: Children }) @{
	let ids = state(['a']);
	<div onClick={() => (ids = ['a', 'b'])}>@for (const id of ids; key id) { <p>{id}</p> } {children}</div>
}

export function Passes({ children }: { readonly children?: Children }) @{
	<Rows><Panel>{children}</Panel></Rows>
}
`;

const told = async (markup: string) => {
	const imported = await compile('/w/src/parts.tsui', parts);
	const compiled = await compile(
		'/w/src/page.tsui',
		`import { state } from '@markless/core';
import { Around, Beside, Open, Order, Panel, Passes, Rows, Shut } from './parts.tsui';

function Here({ id }: { readonly id: string }) @{
	let sizes = state<readonly string[]>([]);
	<div onClick={() => (sizes = [id])}>@if (sizes.length > 0) { <Panel>@for (const size of sizes; key size) { <li>{size}</li> }</Panel> }</div>
}

export function Page() @{
	let ids = state(['a']);
	<main onClick={() => (ids = ['b'])}>${markup}</main>
}
`,
		{ './parts.tsui': imported.moduleGraphInterface },
	);
	for (const map of Object.values(compiled.runtimeDemandMaps))
		expect(map.closedRowLists).toBe(compiled.moduleGraphInterface.closedRowLists);
	return compiled.moduleGraphInterface.closedRowLists;
};
const row = (markup: string) => `@for (const id of ids; key id) { ${markup} }`;

test.each([
	['an imported component', row('<Order id={id} />')],
	['a component of the same file', row('<Here id={id} />')],
	['a component that renders one', row('<Around id={id} />')],
	['a component passed as children to another', row('<Panel><Order id={id} /></Panel>')],
	['a component passed as children to one that shows them in its rows', '<Rows><Order id="a" /></Rows>'],
	['a component passed as children to one that hands them to rows', '<Passes><Order id="a" /></Passes>'],
])('a row drawn with a list in an @if is told to the build: %s', async (_shape, markup) => {
	expect(await told(markup)).toBe(true);
});

test.each([
	['a component with such a list outside every row', '<Order id="a" />'],
	['a row whose component always shows its list', row('<Open id={id} />')],
	['a row whose component has an @if without a list', row('<Shut id={id} />')],
	['a component passed as children to one that shows them beside its list', '<Beside><Order id="a" /></Beside>'],
	['a component without such a list, handed to one with a list', '<Rows><Shut id="a" /></Rows>'],
])('no other shape is: %s', async (_shape, markup) => {
	expect(await told(markup)).toBeUndefined();
});
