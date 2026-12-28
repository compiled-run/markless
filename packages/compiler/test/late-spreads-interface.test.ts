import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An app ships the records of a rest handed on to an element drawn later only when a module of it has such an element.

const parts = `import { state } from '@markless/core';
import type { PropsOf } from '@markless/core';

export function Press({ children, ...rest }: PropsOf<'button'>) @{
	<button {...rest}>{children}</button>
}

export function Fold({ ...rest }: PropsOf<'button'>) @{
	let open = state(false);
	<div onClick={() => (open = true)}>@if (open) { <Press {...rest}>send</Press> }</div>
}

export function Shut({ ...rest }: PropsOf<'button'>) @{
	let open = state(false);
	<div onClick={() => (open = true)}><Press {...rest}>send</Press>@if (open) { <b>open</b> }</div>
}
`;

const compile = (filename: string, source: string, imported?: Awaited<ReturnType<typeof compileTsrxModule>>) =>
	compileTsrxModule({
		filename,
		source,
		symbols: [],
		...(imported && { importedModuleInterfaces: { './parts.tsui': imported.moduleGraphInterface } }),
	});

const told = async (component: string) => {
	const compiled = await compile(
		'/w/src/page.tsui',
		`import { state } from '@markless/core';
import type { PropsOf } from '@markless/core';
import { Fold, Press, Shut } from './parts.tsui';

${component}
`,
		await compile('/w/src/parts.tsui', parts),
	);
	for (const map of Object.values(compiled.runtimeDemandMaps))
		expect(map.lateSpreads).toBe(compiled.moduleGraphInterface.lateSpreads);
	return compiled.moduleGraphInterface.lateSpreads;
};
const block = (markup: string) => `export function Page({ ...rest }: PropsOf<'button'>) @{
	let open = state(false);
	<main onClick={() => (open = true)}>${markup}</main>
}`;

test.each([
	['in an @if', block('@if (open) { <Press {...rest}>send</Press> }')],
	['in a block of the component it is handed to', block('<Fold {...rest} />')],
])('a rest handed on to an element drawn later is told to the build: %s', async (_shape, component) => {
	expect(await told(component)).toBe(true);
});

test.each([
	['a rest handed on to a part that is always there', block('<Press {...rest}>send</Press>')],
	['a rest beside an @if', block('<Shut {...rest} />')],
	['plain props on a part in an @if', block('@if (open) { <Press title="send">send</Press> }')],
])('no other shape is: %s', async (_shape, component) => {
	expect(await told(component)).toBeUndefined();
});
