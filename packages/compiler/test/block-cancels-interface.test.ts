import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An app ships the code that finds the cancel of a block not wired yet only when a module of it says a block holds one.

const compile = (filename: string, source: string, imported?: Record<string, unknown>) =>
	compileTsrxModule({
		filename,
		source,
		symbols: [],
		...(imported && { importedModuleInterfaces: imported as never }),
	});

const form = `<form method="post" action="/x" onSubmit={skip}><button type="submit">Send</button></form>`;
const page = (markup: string, imports = '') => `import { state } from '@markless/core';
${imports}
export function Page() @{
	let open = state(false);
	let last = state('');
	let stops = state([{ id: 'a' }]);

	async function skip(event: SubmitEvent) {
		event.preventDefault();
		last = 'skipped';
	}

	function keep(event: KeyboardEvent) {
		if (event.key === 'Enter') event.preventDefault();
	}

	function shut(event: KeyboardEvent) {
		if (event.key === 'Escape') event.preventDefault();
	}

	<main>
		<button type="button" onClick={() => (open = !open)}>{last}</button>
		${markup}
	</main>
}
`;

const parts = `import type { Children } from '@markless/core';

export function Sending() @{
	<form method="post" action="/x" onSubmit={async (event: SubmitEvent) => { event.preventDefault(); }}><button type="submit">Send</button></form>
}

export function Around() @{
	<div><Sending /></div>
}

export function Box({ children }: { readonly children?: Children }) @{
	<div>{children}</div>
}

export function Maybe({ show, children }: { readonly show: boolean; readonly children?: Children }) @{
	<div>@if (show) { <b>{children}</b> }</div>
}

export function Relay({ show, onSubmit }: { readonly show: boolean; readonly onSubmit: (event: SubmitEvent) => void }) @{
	<div>@if (show) { <form onSubmit={onSubmit}><button type="submit">Send</button></form> }</div>
}

export function Closing({ show }: { readonly show: boolean }) @{
	<div>@if (show) { <input onKeyDown={(event: KeyboardEvent) => { if (event.key === 'Enter') event.preventDefault(); }} /> }</div>
}

export function Field({ onKeyDown }: { readonly onKeyDown: (event: KeyboardEvent) => void }) @{
	<label><input name="a" onKeyDown={onKeyDown} /></label>
}

export function SpreadField({ ...rest }: { readonly onKeyDown: (event: KeyboardEvent) => void }) @{
	<label><input name="a" {...rest} /></label>
}

export function Item({ onKeyDown }: { readonly onKeyDown: (event: KeyboardEvent) => void }) @{
	<li tabindex="0" onKeyDown={onKeyDown}>x</li>
}

export function Spread({ show, ...rest }: { readonly show: boolean; readonly onSubmit: (event: SubmitEvent) => void }) @{
	<div>@if (show) { <form {...rest}><button type="submit">Send</button></form> }</div>
}

export function Plain() @{
	<b>plain</b>
}
`;

const holds = async (markup: string) => {
	const imported = await compile('/w/src/parts.tsui', parts);
	const compiled = await compile(
		'/w/src/page.tsui',
		page(markup, `import { Around, Box, Closing, Field, Item, Maybe, Plain, Relay, Sending, Spread, SpreadField } from './parts.tsui';\n`),
		{ './parts.tsui': imported.moduleGraphInterface },
	);
	return compiled.moduleGraphInterface.blockCancels;
};

test.each([
	['in an @if', `@if (open) { ${form} }`],
	['in an @if nested in an @if', `@if (open) { <div>@if (last) { ${form} }</div> }`],
	['in a list row', `@for (const stop of stops; key stop.id) { ${form} }`],
	['in a @try', `@try { ${form} } @catch (error) { <p>{String(error)}</p> }`],
	['of a component in an @if', '@if (open) { <Sending /> }'],
	['two components down in a list row', '@for (const stop of stops; key stop.id) { <Around /> }'],
	['passed as children to a component in an @if', `@if (open) { <Box>${form}</Box> }`],
	['passed as children to a component that shows them in an @if', `<Maybe show={open}>${form}</Maybe>`],
	['handed to a component that puts it on a form in an @if', '<Relay show={open} onSubmit={skip} />'],
	['handed to a component that spreads it on a form in an @if', '<Spread show={open} onSubmit={skip} />'],
])('a handler that cancels %s is told to the build', async (_where, markup) => {
	expect(await holds(markup)).toEqual(['submit']);
});

test.each([
	['no form', '@if (open) { <Plain /> }'],
	['a form outside every block', `${form}@if (open) { <Plain /> }`],
	['a component with a form outside every block', '<Around />@if (open) { <Plain /> }'],
	['a form passed to a component that always shows it', `<Box>${form}</Box>@if (open) { <Plain /> }`],
	['a click handler in every block', `@if (open) { <button type="button" onClick={() => (last = 'x')}>x</button> }@for (const stop of stops; key stop.id) { <button type="button" onClick={() => (last = stop.id)}>x</button> }`],
])('a page with %s says nothing', async (_what, markup) => {
	expect(await holds(markup)).toBeUndefined();
});

test.each([
	['a link in an @if', 'click', `@if (open) { <a href="/x" onClick={(event: MouseEvent) => event.preventDefault()}>x</a> }`],
	[
		'a file dropped in an @if',
		'dragover,drop',
		`@if (open) { <div onDragOver={(event: DragEvent) => event.preventDefault()} onDrop={(event: DragEvent) => event.preventDefault()}>x</div> }`,
	],
])('a handler that cancels %s is told to the build', async (_what, names, markup) => {
	expect((await holds(markup))?.toSorted().join()).toBe(names);
});

test('a page names only the cancelled events that can lose it', async () => {
	expect(await holds(`@if (open) { <section>${form}<ul tabindex="0" onKeyDown={keep}><li>x</li></ul></section> }`)).toEqual(['submit']);
});

// Enter in a field sends its form, so a cancel of it that comes late loses the page.
test.each([
	['on a field in an @if', '@if (open) { <input onKeyDown={keep} /> }'],
	['on a form in a list row', '@for (const stop of stops; key stop.id) { <form onKeyDown={keep}><input name="a" /></form> }'],
	['of every key', '@if (open) { <input onKeyDown={(event: KeyboardEvent) => event.preventDefault()} /> }'],
	['of every key but Escape', `@if (open) { <input onKeyDown={(event: KeyboardEvent) => { if (event.key !== 'Escape') event.preventDefault(); }} /> }`],
	['of Enter among other keys', `@if (open) { <input onKeyDown={(event: KeyboardEvent) => { if (event.key === 'ArrowDown' || event.key === 'Enter') event.preventDefault(); }} /> }`],
	['of a component that shows its field in an @if', '<Closing show={open} />'],
	['handed to a component in an @if that puts it on a field', '@if (open) { <Field onKeyDown={keep} /> }'],
	['handed to a component in a list row that spreads it on a field', '@for (const stop of stops; key stop.id) { <SpreadField onKeyDown={keep} /> }'],
])('a cancel of Enter %s is told to the build', async (_where, markup) => {
	expect(await holds(markup)).toContain('keydown');
});

test.each([
	['Escape on a field', '@if (open) { <input onKeyDown={shut} /> }'],
	['Enter on a list', '@if (open) { <ul tabindex="0" onKeyDown={keep}><li>x</li></ul> }'],
	['Enter in a text area, where it only adds a line', '@if (open) { <textarea onKeyDown={keep} /> }'],
	['Enter on a field outside every block', '<input onKeyDown={keep} />@if (open) { <Plain /> }'],
	['Enter handed to a component that puts it on a list item', '@if (open) { <Item onKeyDown={keep} /> }'],
	['Escape handed to a component that puts it on a field', '@if (open) { <Field onKeyDown={shut} /> }'],
])('a page that cancels %s says nothing', async (_what, markup) => {
	expect(await holds(markup)).toBeUndefined();
});
