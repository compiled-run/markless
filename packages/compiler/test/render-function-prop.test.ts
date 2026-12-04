import { expect, test } from 'vitest';
import { collectTsrxModuleDiagnostics, compileTsrxModule } from '../src/index.ts';

// A function prop exists in the browser only as a handler; render data never holds the caller's function.
const SIGNATURE =
	'{ inks, label, isPicked, pick }: { readonly inks: ReadonlyArray<string>; readonly label: string; readonly isPicked: (ink: string) => boolean; readonly pick: (ink: string) => void }';

async function renderCalls(body: string, signature = SIGNATURE) {
	const result = await compileTsrxModule({
		filename: '/app/shelf.tsrx',
		source: `import { computed, state } from '@markless/core';
export function Shelf(${signature}) @{
	${body}
}
`,
		symbols: [],
	});
	return collectTsrxModuleDiagnostics(result).filter(
		(diagnostic) => diagnostic.code === 'MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER',
	);
}

test('a function prop called in a keyed @for row is a compile error naming the prop', async () => {
	const [diagnostic, ...rest] = await renderCalls(
		`<ul>@for (const ink of inks; key ink) { <li>{isPicked(ink) ? 'In basket' : ink}</li> }</ul>`,
	);
	expect(rest).toEqual([]);
	expect(diagnostic?.severity).toBe('error');
	expect(diagnostic?.message).toContain('`Shelf` calls its prop `isPicked` while it renders');
	expect(diagnostic?.suggestions?.[0]?.message).toContain('computed()');
	// The span is the call itself.
	expect(diagnostic!.primarySpan!.end - diagnostic!.primarySpan!.start).toBe(
		'isPicked(ink)'.length,
	);
});

test('a call in text, an attribute, an @if test or the component body is refused alike', async () => {
	for (const body of [
		`<p>{isPicked(label) ? 'yes' : 'no'}</p>`,
		`<p class={isPicked(label) ? 'on' : 'off'}>x</p>`,
		`<div>@if (isPicked(label)) { <p>yes</p> }</div>`,
		`const on = isPicked(label);
	<p>{on ? 'yes' : 'no'}</p>`,
		`<p>{isPicked?.(label) ? 'yes' : 'no'}</p>`,
		`const on = computed(() => isPicked(label));
	<p>{on ? 'yes' : 'no'}</p>`,
		`<p>{(isPicked)(label) ? 'yes' : 'no'}</p>`,
		`<p>{(() => isPicked(label))() ? 'yes' : 'no'}</p>`,
	])
		expect(
			(await renderCalls(body)).map((diagnostic) => diagnostic.code),
			body,
		).toEqual(['MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER']);
});

test('a member of a whole props object, called in render, is named by its prop', async () => {
	const [diagnostic] = await renderCalls(
		`<p>{props.isPicked(props.label) ? 'yes' : 'no'}</p>`,
		'props: { readonly label: string; readonly isPicked: (ink: string) => boolean }',
	);
	expect(diagnostic?.message).toContain('calls its prop `isPicked`');
	const [bracket] = await renderCalls(
		`<p>{props['isPicked'](props.label) ? 'yes' : 'no'}</p>`,
		'props: { readonly label: string; readonly isPicked: (ink: string) => boolean }',
	);
	expect(bracket?.message).toContain('calls its prop `isPicked`');
	const [parenthesized] = await renderCalls(
		`<p>{(props.isPicked)(props.label) ? 'yes' : 'no'}</p>`,
		'props: { readonly label: string; readonly isPicked: (ink: string) => boolean }',
	);
	expect(parenthesized?.message).toContain('calls its prop `isPicked`');
});

test('calling a function prop from a handler, or handing it on, stays allowed', async () => {
	for (const body of [
		`<ul>@for (const ink of inks; key ink) { <li><button onClick={() => pick(ink)}>{ink}</button></li> }</ul>`,
		`<ul>@for (const ink of inks; key ink) { <li onAnimationEnd={() => pick(ink)}>{ink}</li> }</ul>`,
		`const choose = () => pick(label);
	<button onClick={choose}>{label}</button>`,
		`<button onClick={pick}>{label}</button>`,
		`<p>{label.toUpperCase()}</p>`,
		`<ul>@for (const isPicked of inks; key isPicked) { <li>{isPicked}</li> }</ul>`,
	])
		expect(await renderCalls(body), body).toEqual([]);
});

test('the refused call is not also reported as text that never updates', async () => {
	const result = await compileTsrxModule({
		filename: '/app/shelf.tsrx',
		source: `export function Shelf(${SIGNATURE}) @{
	<p class={isPicked(label) ? 'on' : 'off'}>{isPicked(label) ? 'yes' : 'no'}</p>
}
`,
		symbols: [],
	});
	expect(collectTsrxModuleDiagnostics(result).map((diagnostic) => diagnostic.code)).toEqual([
		'MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER',
		'MARKLESS_COMPONENT_PROP_CALLED_IN_RENDER',
	]);
});

test('a quoted-key local, and the props object methods, are not function props', async () => {
	expect(
		await renderCalls(
			`<p>{label.toUpperCase()}</p>`,
			"{ 'label': label }: { readonly label: string }",
		),
	).toEqual([]);
	expect(
		await renderCalls(
			`<p>{props.hasOwnProperty('label') ? 'set' : 'unset'}</p>`,
			'props: { readonly label?: string }',
		),
	).toEqual([]);
	const [quoted] = await renderCalls(
		`<p>{picked(label) ? 'yes' : 'no'}</p>`,
		"{ label, 'isPicked': picked }: { readonly label: string; readonly isPicked: (ink: string) => boolean }",
	);
	expect(quoted?.message).toContain('calls its prop `isPicked` (through `picked`)');
	const [rest] = await renderCalls(
		`<p>{rest.isPicked(label) ? 'yes' : 'no'}</p>`,
		'{ label, ...rest }: { readonly label: string; readonly isPicked: (ink: string) => boolean }',
	);
	expect(rest?.message).toContain('calls its prop `isPicked`');
});
