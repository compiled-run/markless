import { describe, expect, it } from 'vitest';
import {
	createNativeViewPayload,
	NATIVE_FACT_COLLECTORS,
	NATIVE_UNSUPPORTED_CODE,
	type NativeViewOptions,
} from '../src/native.ts';
import { buildSemanticGraph } from '../src/passes/semantic-graph/index.ts';
import { nativeScriptText } from '../src/passes/native-script.ts';

const nativeView = async (source: string, options: NativeViewOptions = {}) =>
	createNativeViewPayload(
		await buildSemanticGraph({
			filename: 'src/App.tsrx',
			source,
			nativeFacts: NATIVE_FACT_COLLECTORS,
		}),
		{ readSource: (file) => (file === 'src/App.tsrx' ? source : undefined), ...options },
	);
/** The data vocabulary alone, as before handlers could fall back to JavaScript. */
const dataOnly: NativeViewOptions = { scriptHandlers: 'never' };

const payloadOf = async (files: Record<string, string>, entry: string) => {
	const graphs = new Map<string, Awaited<ReturnType<typeof buildSemanticGraph>>>();
	for (const [filename, source] of Object.entries(files))
		graphs.set(
			filename,
			await buildSemanticGraph({
				filename,
				source,
				nativeFacts: NATIVE_FACT_COLLECTORS,
			}),
		);
	return createNativeViewPayload(graphs.get(entry)!, {
		modules: {
			graphs,
			resolve: (specifier) => `src/${specifier.replace('./', '')}`,
		},
		readSource: (file) => files[file],
	});
};

describe('native view payload', () => {
	it('lowers a counter to nodes, a semantic event and an assignment', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Counter() @{
	let count = state(0);
	<main class="screen">
		<h1 class="title">Counter</h1>
		<button class="tap" onClick={() => count++}>Count {count}</button>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload).toEqual({
			version: 'markless.native-view/0',
			component: 'Counter',
			cells: [{ id: 'state:count', name: 'count', initial: 0 }],
			nodes: [
				{
					kind: 'element',
					id: 'h0',
					element: 'main',
					parent: null,
					attributes: { class: 'screen' },
				},
				{
					kind: 'element',
					id: 'h1',
					element: 'h1',
					parent: 'h0',
					attributes: { class: 'title' },
					defaultStyle: { bold: true, size: 2 },
				},
				{ kind: 'text', id: 'h1:text0', parent: 'h1', parts: [{ text: 'Counter' }] },
				{
					kind: 'element',
					id: 'h2',
					element: 'button',
					parent: 'h0',
					attributes: { class: 'tap' },
				},
				{
					kind: 'text',
					id: 'h2:text0',
					parent: 'h2',
					parts: [{ text: 'Count ' }, { cell: 'state:count' }],
				},
			],
			events: [{ host: 'h2', event: 'activate', handler: 'handler:event:0' }],
			handlers: [
				{
					id: 'handler:event:0',
					ops: [
						{
							op: 'assign',
							cell: 'state:count',
							value: {
								binary: '+',
								left: { unary: '+', value: { cell: 'state:count' } },
								right: { literal: 1 },
							},
						},
					],
				},
			],
			readers: { cells: { 'state:count': { nodes: ['h2:text0'] } }, always: {} },
		});
	});

	it('keeps text runs apart around an element and orders siblings as authored', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Tally() @{
	let left = state(9);
	let right = state(3);
	<section>
		<p>{left} before <b>bold</b> after {right}</p>
		<button onClick={() => { left--; right++; }}>Move</button>
	</section>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes).toEqual([
			{ kind: 'element', id: 'h0', element: 'section', parent: null },
			{ kind: 'element', id: 'h1', element: 'p', parent: 'h0' },
			{
				kind: 'text',
				id: 'h1:text0',
				parent: 'h1',
				parts: [{ cell: 'state:left' }, { text: ' before ' }],
			},
			{
				kind: 'element',
				id: 'h2',
				element: 'b',
				parent: 'h1',
				defaultStyle: { flow: 'inline', bold: true },
			},
			{ kind: 'text', id: 'h2:text0', parent: 'h2', parts: [{ text: 'bold' }] },
			{
				kind: 'text',
				id: 'h1:text1',
				parent: 'h1',
				parts: [{ text: ' after ' }, { cell: 'state:right' }],
			},
			{ kind: 'element', id: 'h3', element: 'button', parent: 'h0' },
			{ kind: 'text', id: 'h3:text0', parent: 'h3', parts: [{ text: 'Move' }] },
		]);
		expect(payload?.handlers).toEqual([
			{
				id: 'handler:event:0',
				ops: [
					{
						op: 'assign',
						cell: 'state:left',
						value: {
							binary: '-',
							left: { unary: '+', value: { cell: 'state:left' } },
							right: { literal: 1 },
						},
					},
					{
						op: 'assign',
						cell: 'state:right',
						value: {
							binary: '+',
							left: { unary: '+', value: { cell: 'state:right' } },
							right: { literal: 1 },
						},
					},
				],
			},
		]);
	});

	it('carries static attributes, with the scope class a <style> block adds', async () => {
		const { payload } = await nativeView(`export function Card() @{
	<article class="card" title="Hello">
		<style>.card { color: red; }</style>
		<span>Plain</span>
	</article>
}`);
		const elements = payload?.nodes.filter((node) => node.kind === 'element') ?? [];
		const [article, span] = elements.map((node) =>
			node.kind === 'element' ? node.attributes : undefined,
		);
		expect(article?.title).toBe('Hello');
		expect(article?.class).toMatch(/^card mk-[a-z0-9]+$/);
		expect(span?.class).toBe(article?.class.split(' ')[1]);
	});

	it('lowers assignments, compound assignments and builtin calls to expression trees', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Panel() @{
	let open = state(false);
	let tab = state('a');
	let size = state(1);
	<div>
		<p>{tab} {open} {size}</p>
		<button onClick={() => { open = !open; tab = \`t\${size}\`; size *= 2; size = Math.max(size, -4); }}>Go</button>
	</div>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{
				op: 'assign',
				cell: 'state:open',
				value: { unary: '!', value: { cell: 'state:open' } },
			},
			{
				op: 'assign',
				cell: 'state:tab',
				value: { template: ['t', { cell: 'state:size' }, ''] },
			},
			{
				op: 'assign',
				cell: 'state:size',
				value: { binary: '*', left: { cell: 'state:size' }, right: { literal: 2 } },
			},
			{
				op: 'assign',
				cell: 'state:size',
				value: {
					call: 'Math.max',
					arguments: [{ cell: 'state:size' }, { unary: '-', value: { literal: 4 } }],
				},
			},
		]);
	});

	it('refuses a value that calls author code, naming the call when handlers are data only', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { state } from '@markless/core';
export function Sum() @{
	let total = state(1);
	<button onClick={() => (total = double(total))}>Total {total}</button>
}`,
			dataOnly,
		);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the click handler uses a call to `double`, which needs a script engine',
		]);
	});

	it('lowers an input field: its value binding and the event value its handler reads', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Field() @{
	let text = state('a');
	<div>
		<input aria-label="Text" value={text} onInput={(e) => (text = e.target.value + '!')} />
	</div>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes[1]).toMatchObject({
			element: 'input',
			bindings: [{ property: 'value', value: { cell: 'state:text' } }],
		});
		expect(payload?.events).toEqual([
			{ host: 'h1', event: 'input', handler: 'handler:event:0' },
		]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{
				op: 'assign',
				cell: 'state:text',
				value: { binary: '+', left: { event: 'value' }, right: { literal: '!' } },
			},
		]);
	});

	it('refuses a handler that does more than write state when handlers are data only', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { state } from '@markless/core';
export function Logger() @{
	let count = state(0);
	<button onClick={() => { count++; console.log(count); }}>Count {count}</button>
}`,
			dataOnly,
		);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => [d.code, d.message])).toEqual([
			[
				NATIVE_UNSUPPORTED_CODE,
				'the click handler uses a call to `console.log`, which needs a script engine',
			],
		]);
	});

	it("lowers Infinity, NaN and Number's constants, the non-finite ones by name", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Bounds() @{
	let max = state(0);
	<main>
		<button onClick={() => (max = Number.POSITIVE_INFINITY)}>Uncap</button>
		<button onClick={() => (max = -Infinity)}>Floor</button>
		<button onClick={() => (max = Number.MAX_SAFE_INTEGER)}>Big</button>
		<p>{String(max)}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const text = JSON.stringify(payload?.handlers);
		expect(text).toContain('{"nonFinite":"Infinity"}');
		expect(text).toContain(`{"literal":${Number.MAX_SAFE_INTEGER}}`);
	});

	it('folds a non-finite constant a widget writes while rendering, as a prop default', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { shared, state } from '@markless/core';
const boxState = shared(() => {
	const box = state({ max: 0 });
	return { ...box };
}, { scope: 'subtree' });
function BoxRoot({ max = Number.POSITIVE_INFINITY }: { max?: number }) @{
	const s = boxState();
	s.max = max;
	<p>{String(s.max)}</p>
}
export function Page() @{
	<main><BoxRoot /></main>
}`);
		expect(diagnostics).toEqual([]);
		const cell = payload?.cells.find((c) => c.name === 'box.max');
		expect(cell && [cell.initial, cell.nonFinite]).toEqual([null, [[[], 'Infinity']]]);
	});

	it('refuses constructs with no native lowering yet', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Field() @{
	let text = state('');
	<input value={text} onCompositionstart={() => (text = '')} />
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toContain(
			'the compositionstart event has no native meaning yet',
		);
	});

	it("runs a text field's keydown and paste handlers with the key and the pasted text, and preventDefault() as an op", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Tags() @{
	let text = state('');
	let last = state('');
	<input
		value={text}
		onKeyDown={(event) => {
			if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
			last = event.key;
		}}
		onPaste={(event) => {
			event.preventDefault();
			text = (event as ClipboardEvent).clipboardData?.getData('text') ?? '';
		}}
	/>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.events).toEqual([
			{ host: 'h0', event: 'keydown', handler: 'handler:event:0' },
			{ host: 'h0', event: 'paste', handler: 'handler:event:1' },
		]);
		expect(payload?.handlers.map((handler) => handler.ops)).toEqual([
			[
				{
					op: 'if',
					test: {
						logical: '&&',
						left: {
							binary: '===',
							left: { event: 'key' },
							right: { literal: 'Enter' },
						},
						right: { unary: '!', value: { literal: false } },
					},
					whenTrue: [{ op: 'preventDefault' }],
					whenFalse: [],
				},
				{ op: 'assign', cell: 'state:last', value: { event: 'key' } },
			],
			[
				{ op: 'preventDefault' },
				{
					op: 'assign',
					cell: 'state:text',
					value: { logical: '??', left: { event: 'text' }, right: { literal: '' } },
				},
			],
		]);
	});

	it("runs a text field's keydown and paste handlers as JavaScript when data cannot spell them", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Tags() @{
	let tags = state(['red']);
	let last = state('');
	<input
		aria-label="Tag"
		onKeyDown={(event) => {
			let known = false;
			for (const tag of tags) if (tag === event.key) known = true;
			if (event.key === 'Enter' || known) event.preventDefault();
			last = event.key;
		}}
		onPaste={(event) => {
			event.preventDefault();
			const pasted = event.clipboardData?.getData('text') ?? '';
			const next = [...tags];
			for (const part of pasted.split(',')) next.push(part.trim());
			tags = next;
		}}
	/>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.handlers.map((handler) => handler.ops.map((op) => op.op))).toEqual([
			['script'],
			['script'],
		]);
	});

	it("runs a text field's keyup handler with the key and the field's text after the key, and preventDefault() there does nothing", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Search() @{
	let last = state('');
	let after = state('');
	<main>
		<input
			aria-label="Search"
			onKeyUp={(event) => {
				event.preventDefault();
				last = event.key;
				if (event.key === 'Backspace' && (event.target as HTMLInputElement).value === '') after = 'cleared';
			}}
		/>
		<button onKeyUp={() => (last = 'button')}>Go</button>
	</main>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
			'the keyup handler on <button> h2 runs only from a hardware keyboard on a phone; native hosts have none yet, so it is left out',
		]);
		expect(payload?.events).toEqual([
			{ host: 'h1', event: 'keyup', handler: 'handler:event:0' },
			{ host: 'h1', event: 'input', handler: 'handler:h1/edit' },
		]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{ op: 'assign', cell: 'state:last', value: { event: 'key' } },
			{
				op: 'if',
				test: {
					logical: '&&',
					left: {
						binary: '===',
						left: { event: 'key' },
						right: { literal: 'Backspace' },
					},
					right: { binary: '===', left: { field: 'h1' }, right: { literal: '' } },
				},
				whenTrue: [{ op: 'assign', cell: 'state:after', value: { literal: 'cleared' } }],
				whenFalse: [],
			},
		]);
	});

	it("reads a text field's text through its handle or the event's target, and has the field report its edits", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Trip() @{
	const city = element<HTMLInputElement>();
	let shown = state('');
	<div>
		<input el={city} value="Lima" onBlur={(event) => (shown = (event.target as HTMLInputElement).value)} />
		<button onClick={() => (shown = city.value)}>Save</button>
	</div>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.handlers.map((handler) => handler.ops)).toEqual([
			[{ op: 'assign', cell: 'state:shown', value: { field: 'h1' } }],
			[{ op: 'assign', cell: 'state:shown', value: { field: 'h1' } }],
			[],
		]);
		expect(payload?.events).toContainEqual({
			host: 'h1',
			event: 'input',
			handler: 'handler:h1/edit',
		});
	});

	it("reads a click's event.detail as the number of presses in a row", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Like() @{
	let note = state('');
	<button onClick={(event) => (note = event.detail === 2 ? 'liked' : 'once')}>Like</button>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{
				op: 'assign',
				cell: 'state:note',
				value: {
					if: { binary: '===', left: { event: 'detail' }, right: { literal: 2 } },
					whenTrue: { literal: 'liked' },
					whenFalse: { literal: 'once' },
				},
			},
		]);
	});

	it("writes a text field's text through its element and selects it, as a helper that lands the caret does", async () => {
		const { payload, diagnostics } = await nativeView(
			`import { element, state } from '@markless/core';
function landCaret(box: HTMLInputElement | undefined, words: string): void {
	if (box === undefined) return;
	box.value = words;
	box.focus();
	box.select();
}
export function Rename() @{
	const field = element<HTMLInputElement>();
	let name = state('Draft');
	<div>
		<button onClick={() => landCaret(field, name)}>Rename</button>
		<input el={field} aria-label="Name" />
	</div>
}`,
			dataOnly,
		);
		expect(diagnostics).toEqual([]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{ op: 'fieldText', node: 'h2', value: { cell: 'state:name' } },
			{ op: 'command', node: 'h2', command: 'focus' },
			{ op: 'command', node: 'h2', command: 'select' },
		]);
	});

	it('leaves out a paste handler on an element a phone does not edit, refuses one on an editable element, and runs a clipboard read of another type as JavaScript', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Paste() @{
	let text = state('');
	<div>
		<span role="spinbutton" tabindex="0" onPaste={() => (text = 'pasted')}>{text}</span>
		<div contenteditable="true" onPaste={() => (text = 'edited')} />
		<input onPaste={(event) => (text = event.clipboardData?.getData('text/html') ?? '')} />
	</div>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => [d.severity, d.message])).toEqual([
			[
				'warning',
				'the paste handler on <span> h1 runs only from a hardware keyboard on a phone; native hosts have none yet, so it is left out',
			],
			[
				'error',
				'a paste handler on an editable <div>; a native build runs one only on a text field',
			],
		]);
		// A phone browser's paste carries text/plain alone (2026-11-18 soft-keyboard measurement), so getData of another type reads ''.
		const html = await nativeView(`import { state } from '@markless/core';
export function Paste() @{
	let text = state('');
	<input onPaste={(event) => (text = event.clipboardData?.getData('text/html') ?? '')} />
}`);
		expect(html.diagnostics).toEqual([]);
		expect(html.payload?.handlers[0]?.ops.map((op) => op.op)).toEqual(['script']);
	});

	it("leaves out key and focus handlers on a checkbox or radio button, and runs a text field's focus handler", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Choice() @{
	let note = state('');
	<main>
		<input type="radio" aria-label="Small" onFocus={() => (note = 'focus')} onKeyDown={() => (note = 'key')} onChange={() => (note = 'small')} />
		<input type="checkbox" aria-label="News" onBlur={() => (note = 'blur')} onChange={() => (note = 'news')} />
		<input type="text" aria-label="Name" onFocus={() => (note = 'typing')} />
		<p>{note}</p>
	</main>
}`);
		expect(diagnostics.map((d) => [d.code, d.message])).toEqual([
			[
				'MARKLESS_NATIVE_KEYBOARD_ONLY',
				'the focus handler on <input> h1 runs only from a hardware keyboard on a phone; native hosts have none yet, so it is left out',
			],
			[
				'MARKLESS_NATIVE_KEYBOARD_ONLY',
				'the keydown handler on <input> h1 runs only from a hardware keyboard on a phone; native hosts have none yet, so it is left out',
			],
			[
				'MARKLESS_NATIVE_KEYBOARD_ONLY',
				'the blur handler on <input> h2 runs only from a hardware keyboard on a phone; native hosts have none yet, so it is left out',
			],
		]);
		expect(payload?.events.filter((event) => event.event === 'focus')).toEqual([
			{ host: 'h3', event: 'focus', handler: 'handler:event:5' },
		]);
	});

	it('leaves out a keypress handler on an element that is not a text field, as only a hardware keyboard presses it there', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Settings() @{
	let open = state(false);
	<main>
		<span role="button" tabindex="0" onClick={() => (open = !open)} onKeyPress={() => (open = !open)}>Settings</span>
		<p>{open ? 'open' : 'closed'}</p>
	</main>
}`);
		expect(diagnostics.map((d) => [d.severity, d.code, d.message])).toEqual([
			[
				'warning',
				'MARKLESS_NATIVE_KEYBOARD_ONLY',
				'the keypress handler on <span> h1 runs only from a hardware keyboard on a phone; native hosts have none yet, so it is left out',
			],
		]);
		expect(payload?.events.map((event) => [event.host, event.event])).toEqual([
			['h1', 'activate'],
		]);
	});

	it('lowers a range input with its min, max and step, reports its moves in a form, and runs its change when it is let go', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Mixer() @{
	let sent = state('');
	<main>
		<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get('level')); }}>
			<input type="range" name="level" aria-label="Level" min="0" max="10" step="2" />
			<input name="note" aria-label="Note" />
			<button>Send</button>
		</form>
		<p>{sent}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.forms?.[0]?.fields).toEqual([
			{ node: 'h2', kind: 'text' },
			{ node: 'h3', kind: 'text' },
		]);
		// The range reports its moves; only the text field has a return key.
		expect(
			payload?.events.filter((event) => event.host === 'h2').map((event) => event.event),
		).toEqual(['input']);
		expect(
			payload?.events
				.filter((event) => event.host === 'h3')
				.map((event) => event.event)
				.sort(),
		).toEqual(['enter', 'input']);
		const changed = await nativeView(`import { state } from '@markless/core';
export function Mixer() @{
	let level = state('5');
	<main>
		<input type="range" aria-label="Level" onChange={(event) => (level = event.currentTarget.value)} />
		<p>{level}</p>
	</main>
}`);
		expect(changed.diagnostics).toEqual([]);
		expect(changed.payload?.events.map((event) => [event.host, event.event])).toEqual([
			['h1', 'commit'],
		]);
	});

	it('builds a dynamic element (`<{tag}>`) as the element its tag names for each use, with its attributes, events and children', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function Box({ asChild, children, ...rest }) @{
	let pressed = state(0);
	const tag = asChild === true ? 'div' : 'p';
	<{tag} {...rest} class="box" onClick={() => (pressed = pressed + 1)}>{children} {pressed}</{tag}>
}
export function Page() @{
	<main>
		<Box aria-label="Note">Note</Box>
		<Box asChild={true}>Panel</Box>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const elements = payload?.nodes.filter(
			(node) => node.kind === 'element' && node.parent === 'h1',
		);
		expect(
			elements?.map(
				(node) => node.kind === 'element' && [node.id, node.element, node.attributes],
			),
		).toEqual([
			['component-edge:0/h0', 'p', { 'aria-label': 'Note', class: 'box' }],
			['component-edge:1/h0', 'div', { class: 'box' }],
		]);
		expect(payload?.events.map((event) => [event.host, event.event])).toEqual([
			['component-edge:0/h0', 'activate'],
			['component-edge:1/h0', 'activate'],
		]);
	});

	it('refuses a dynamic element whose tag follows state by name', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { computed, state } from '@markless/core';
export function Page() @{
	let big = state(false);
	const tag = computed(() => (big ? 'h1' : 'p'));
	<main><{tag}>Title</{tag}><button onClick={() => (big = !big)}>Grow</button></main>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'a dynamic element (`<{tag}>`) whose tag is not one element name when the app is built; each use must name one',
		]);
	});

	it('leaves out drop-target handlers with a warning, as a phone raises them only for a drag from another app', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Upload() @{
	let note = state('Drop a file');
	<main>
		<div onDragEnter={() => (note = 'Release')} onDragOver={(event) => event.preventDefault()} onDragLeave={() => (note = 'Drop a file')} onDrop={() => (note = 'Dropped')}>{note}</div>
		<button onClick={() => (note = 'Picked')}>Pick</button>
	</main>
}`);
		expect(diagnostics.map((d) => [d.severity, d.code, d.message.split(' runs ')[0]])).toEqual(
			['dragenter', 'dragover', 'dragleave', 'drop'].map((event) => [
				'warning',
				'MARKLESS_NATIVE_DROP_ONLY',
				`the ${event} handler on <div> h1`,
			]),
		);
		expect(payload?.events.map((event) => [event.host, event.event])).toEqual([
			['h2', 'activate'],
		]);
	});

	it('leaves out a wheel handler with a warning, as a touch on a phone scrolls without wheel events', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Slides() @{
	let slide = state(0);
	<main>
		<div onWheel={() => (slide = slide + 1)}>Slide {slide}</div>
		<button onClick={() => (slide = slide + 1)}>Next</button>
	</main>
}`);
		expect(diagnostics.map((d) => [d.severity, d.code, d.message])).toEqual([
			[
				'warning',
				'MARKLESS_NATIVE_MOUSE_ONLY',
				'the wheel handler on <div> h1 runs only from a mouse or trackpad on a phone; native hosts have none yet, so it is left out',
			],
		]);
		expect(payload?.events.map((event) => [event.host, event.event])).toEqual([
			['h2', 'activate'],
		]);
	});

	it('gives a state field whose first value is undefined a null cell, as a native expression spells undefined', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { shared, state } from '@markless/core';
const pickState = shared(() => {
	const pick = state({ chosen: undefined as string | undefined, count: 0 });
	return { ...pick };
}, { scope: 'subtree' });
function Picker() @{
	const pick = pickState();
	<p>{pick.chosen === undefined ? 'unset' : pick.chosen}</p>
}
export function Page() @{
	let note = state({ text: undefined as string | undefined });
	<main>
		<Picker />
		<p>{note.text ?? 'no note'}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.cells.map((cell) => [cell.name, cell.initial])).toEqual([
			['note.text', null],
			['pick.chosen', null],
			['pick.count', 0],
		]);
	});

	it('refuses a strict comparison that would tell undefined from null where a native cell cannot', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { state } from '@markless/core';
export function Page() @{
	let draft = state({ given: undefined as string | undefined, held: null as string | null });
	<main>
		<p>{draft.given === null ? 'null' : 'not null'}</p>
		<p>{draft.held === undefined ? 'undefined' : 'defined'}</p>
		<p>{draft.given === undefined && draft.held === null ? 'both as written' : 'no'}</p>
	</main>
}`,
			dataOnly,
		);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'a text expression compares with `null` a value whose first value is `undefined`; a native value does not tell undefined from null',
			'a text expression compares with `undefined` a value whose first value is `null`; a native value does not tell undefined from null',
		]);
	});

	it("reads an input event's target as the field typed into, whose value is the typed text, only in that handler", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function textOf(from: EventTarget | null): string {
	const control = from as HTMLInputElement | null;
	if (!control) return '';
	return control.value;
}
export function Page() @{
	let said = state('');
	<main>
		<input aria-label="Name" onInput={(event) => (said = textOf(event.target))} />
		<p>{said}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.handlers).toEqual([
			{
				id: 'handler:event:0',
				ops: [{ op: 'assign', cell: 'state:said', value: { event: 'value' } }],
			},
		]);
		const elsewhere = await nativeView(`import { state } from '@markless/core';
function textOf(from: EventTarget | null): string {
	const control = from as HTMLInputElement | null;
	return control ? control.value : '';
}
export function Page() @{
	let said = state('');
	<main>
		<button onClick={(event) => (said = textOf(event.target))}>Read</button>
		<p>{said}</p>
	</main>
}`);
		expect(elsewhere.payload).toBeNull();
	});

	it('drops preventDefault() in a click handler where a click has no default action, and refuses it where it has one', async () => {
		const quiet = await nativeView(
			`import { state } from '@markless/core';
export function Page() @{
	let count = state(0);
	<main>
		<a onClick={(event) => { event.preventDefault(); count++; }}>Next</a>
		<button onClick={(event) => { event.preventDefault(); count++; }}>Add</button>
		<p>{count}</p>
	</main>
}`,
			dataOnly,
		);
		expect(quiet.diagnostics).toEqual([]);
		expect(quiet.payload?.handlers.map((handler) => handler.ops)).toEqual([
			[
				{
					op: 'assign',
					cell: 'state:count',
					value: {
						binary: '+',
						left: { unary: '+', value: { cell: 'state:count' } },
						right: { literal: 1 },
					},
				},
			],
			[
				{
					op: 'assign',
					cell: 'state:count',
					value: {
						binary: '+',
						left: { unary: '+', value: { cell: 'state:count' } },
						right: { literal: 1 },
					},
				},
			],
		]);
		for (const host of [
			'<a href="/next" onClick={(event) => { event.preventDefault(); count++; }}>Next</a>',
			'<input type="checkbox" aria-label="Keep" onClick={(event) => { event.preventDefault(); count++; }} />',
		]) {
			const { payload, diagnostics } = await nativeView(
				`import { state } from '@markless/core';
export function Page() @{
	let count = state(0);
	<main>${host}<p>{count}</p></main>
}`,
				dataOnly,
			);
			expect(payload).toBeNull();
			expect(diagnostics.map((d) => d.message)).toContain(
				'the click handler uses a call to `event.preventDefault`, which needs a script engine',
			);
		}
	});

	it('builds a <textarea> as a text field, and refuses its change handler by name', async () => {
		const shown = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let note = state('');
	<main>
		<textarea aria-label="Notes" value={note} onInput={(event) => (note = event.currentTarget.value)} />
		<p>{note}</p>
	</main>
}`);
		expect(shown.diagnostics).toEqual([]);
		expect(shown.payload?.events).toEqual([
			{ host: 'h1', event: 'input', handler: 'handler:event:0' },
		]);
		const changed = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let note = state('');
	<main><textarea aria-label="Notes" onChange={(event) => (note = event.currentTarget.value)} /><p>{note}</p></main>
}`);
		expect(changed.diagnostics.map((d) => d.message)).toContain(
			'the change handler on the <textarea> h1: a text field raises it when it loses focus, which a native build has no lowering for yet',
		);
	});

	it("takes a <textarea>'s text as its default value, and submits it with its form", async () => {
		const sent = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let note = state('draft');
	<form onSubmit={(event) => { event.preventDefault(); note = 'sent'; }}>
		<textarea aria-label="Notes" name="notes">{note}</textarea>
		<textarea aria-label="Sign" name="sign" value="Ada" />
		<textarea aria-label="Fixed" name="fixed">as written</textarea>
		<button>Send</button>
	</form>
}`);
		expect(sent.diagnostics).toEqual([]);
		expect(
			sent.payload?.nodes.filter(
				(node) => node.kind === 'element' && node.element === 'textarea',
			),
		).toEqual([
			{
				kind: 'element',
				id: 'h1',
				element: 'textarea',
				parent: 'h0',
				attributes: { 'aria-label': 'Notes', name: 'notes' },
				bindings: [
					{
						attribute: 'value',
						value: {
							template: [
								{
									logical: '??',
									left: { cell: 'state:note' },
									right: { literal: '' },
								},
							],
						},
					},
				],
			},
			{
				kind: 'element',
				id: 'h2',
				element: 'textarea',
				parent: 'h0',
				attributes: { 'aria-label': 'Sign', name: 'sign', value: 'Ada' },
			},
			{
				kind: 'element',
				id: 'h3',
				element: 'textarea',
				parent: 'h0',
				attributes: { 'aria-label': 'Fixed', name: 'fixed', value: 'as written' },
			},
		]);
		expect(
			sent.payload?.nodes.some(
				(node) => node.kind === 'text' && ['h1', 'h2', 'h3'].includes(node.parent ?? ''),
			),
		).toBe(false);
		expect(sent.payload?.forms?.[0]?.fields).toEqual([
			{ node: 'h1', kind: 'text' },
			{ node: 'h2', kind: 'text' },
			{ node: 'h3', kind: 'text' },
		]);
		expect(sent.payload?.events).toEqual(
			expect.arrayContaining(
				['h1', 'h2', 'h3'].map((host) => expect.objectContaining({ host, event: 'input' })),
			),
		);
		const wrapped = await nativeView(`export function Page() @{
	<form onSubmit={(event) => event.preventDefault()}>
		<textarea aria-label="Notes" name="notes" wrap="hard" cols="20" />
		<button>Send</button>
	</form>
}`);
		expect(wrapped.diagnostics.map((d) => d.message)).toContain(
			'the <textarea> h1 in the <form> h0 has `wrap`, whose hard wrapping the web adds to the text it sends and no native host adds yet',
		);
	});

	it('reads children that are one run of text as that string, and any children as present in a bare @if test', async () => {
		const source = (badge: string) => `import { computed, type Children } from '@markless/core';
function Badge({ children }: { readonly children?: Children }) @{
	const spoken = computed(() => (typeof children === 'string' ? children : 'none'));
	<div>
		<p>{spoken}</p>
		@if (children) { <span>{children}</span> }
	</div>
}
export function Page() @{
	<main>${badge}</main>
}`;
		const text = await nativeView(source('<Badge>Plain</Badge>'), dataOnly);
		expect(text.diagnostics).toEqual([]);
		const markup = await nativeView(source('<Badge><b>Bold</b></Badge>'), dataOnly);
		expect(markup.payload).toBeNull();
		expect(markup.diagnostics.map((d) => d.message)).toContain(
			'the computed `spoken` reads the callback `children` as a value',
		);
	});

	it('marks live regions as ARIA defines them, and one whose politeness follows state as following it', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let open = state(false);
	<main>
		<output>{open ? 'on' : 'off'}</output>
		<p role="alert">x</p>
		<div aria-live="polite">y</div>
		<div role="status" aria-live="off">z</div>
		<div role={open ? 'region' : undefined}>w</div>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const live = Object.fromEntries(
			(payload?.nodes ?? []).flatMap((node) =>
				node.kind === 'element' ? [[node.element + node.id, node.live ?? null]] : [],
			),
		);
		expect(live).toEqual({
			mainh0: null,
			outputh1: { politeness: 'polite', atomic: true },
			ph2: { politeness: 'assertive', atomic: true },
			divh3: { politeness: 'polite', atomic: false },
			divh4: null,
			divh5: null,
		});
		const dynamic = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let paused = state(false);
	<div aria-live={paused ? 'off' : 'polite'}>news</div>
}`);
		expect(dynamic.diagnostics).toEqual([]);
		expect(
			dynamic.payload!.nodes.find(
				(node) => node.kind === 'element' && node.element === 'div',
			),
		).toHaveProperty('liveFollows');
	});

	it('runs only the side of &&, || and ?? that a left side known when the app is built leaves to run', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function check(row: HTMLElement): boolean {
	return !row.hasAttribute('hidden');
}
export function Page() @{
	let open = state(false);
	const none = null as HTMLElement | null;
	<main>
		<p>{none !== null && check(none) ? 'reached' : 'not reached'}</p>
		<p>{true && open ? 'open' : 'shut'}</p>
		<p>{'kept' ?? open}</p>
		<p>{open && 'yes'}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const parts = (payload?.nodes ?? []).flatMap((node) =>
			node.kind === 'text' ? [node.parts] : [],
		);
		expect(parts).toEqual([
			[{ expr: { literal: 'not reached' } }],
			[
				{
					expr: {
						if: { cell: 'state:open' },
						whenTrue: { literal: 'open' },
						whenFalse: { literal: 'shut' },
					},
				},
			],
			[{ expr: { literal: 'kept' } }],
			[{ expr: { logical: '&&', left: { cell: 'state:open' }, right: { literal: 'yes' } } }],
		]);
	});

	it("lowers an animation event handler, which reads the event's animation name and elapsed time", async () => {
		const built = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let ended = state('');
	<main>
		<div class="panel" onAnimationEnd={(event) => (ended = \`\${event.animationName} \${event.elapsedTime}\`)}>Panel</div>
		<p>{ended}</p>
	</main>
}`);
		expect(built.diagnostics.map((d) => d.message)).toEqual([]);
		expect(built.payload!.events.map((e) => e.event)).toEqual(['animationend']);
		expect(JSON.stringify(built.payload!.handlers)).toContain('{"event":"animationName"}');
		expect(JSON.stringify(built.payload!.handlers)).toContain('{"event":"elapsedTime"}');
	});

	it("reads where a part stands among its family's parts as its place in the tree, and refuses it for parts a @for row shows", async () => {
		const source = (
			parts: string,
		) => `import { computed, element, shared, state } from '@markless/core';
const stepsState = shared(() => {
	const steps = state({ current: 0 });
	const itemEls = element<HTMLDivElement[]>();
	return { ...steps, itemEls };
}, { scope: 'subtree' });
function Steps({ children }: { readonly children?: unknown }) @{
	const steps = stepsState();
	<section>{children}</section>
}
function Step({ title }: { readonly title: string }) @{
	const steps = stepsState();
	const mine = element<HTMLDivElement>();
	const at = computed(() => steps.itemEls.indexOf(mine as HTMLDivElement));
	<div el={[steps.itemEls, mine]} ui-first={at === 0}>{at}{title}</div>
}
export function Page() @{
	const titles = state(['a', 'b']);
	<main><Steps>${parts}</Steps></main>
}`;
		const written = await nativeView(
			source('<Step title="a" /><Step title="b" /><Step title="c" />'),
		);
		expect(written.diagnostics.map((d) => d.message)).toEqual([]);
		const positions = written.payload!.nodes.flatMap((node) =>
			node.kind === 'text'
				? node.parts.flatMap((part) =>
						'expr' in part &&
						'literal' in part.expr &&
						typeof part.expr.literal === 'number'
							? [part.expr.literal]
							: [],
					)
				: [],
		);
		expect(positions).toEqual([0, 1, 2]);
		const rows = await nativeView(
			source('@for (const title of titles; key title) { <Step title={title} /> }'),
		);
		expect(rows.diagnostics.map((d) => d.message)).toEqual(
			expect.arrayContaining([
				expect.stringContaining(
					"where a part stands among its family's parts inside a @for row",
				),
			]),
		);
	});

	it("seeds a row part's state from the row's item, and reads a handle bound in rows only to find the tapped row", async () => {
		const source = (find: string) => `import { element, shared, state } from '@markless/core';
const listState = shared(() => {
	const list = state({ picked: '' });
	const rowEls = element<HTMLElement[]>();
	return { ...list, rowEls };
}, { scope: 'subtree' });
const rowState = shared(() => {
	const row = state({ value: '' });
	return { ...row };
}, { scope: 'subtree' });
function holder(rows: HTMLElement[] | undefined, target: Node | null): HTMLElement | null {
${find}
}
function Row({ value }: { readonly value: string }) @{
	const list = listState();
	const row = rowState();
	row.value = value;
	<li el={list.rowEls} ui-value={row.value}>{row.value}</li>
}
export function Page() @{
	const list = listState();
	const items = state([{ id: 'a' }, { id: 'b' }]);
	<main>
		<ul onClick={(event) => {
			const found = holder(list.rowEls, event.target as Node);
			if (found !== null) list.picked = found.getAttribute('ui-value') ?? '';
		}}>
			@for (const item of items; key item.id) {
				<Row value={item.id} />
			}
		</ul>
		<p>{list.picked}</p>
	</main>
}`;
		const found = await nativeView(
			source(`	for (const row of rows ?? []) if (row.contains(target)) return row;
	return null;`),
		);
		expect(found.diagnostics.filter((d) => d.code === NATIVE_UNSUPPORTED_CODE)).toEqual([]);
		expect(found.payload?.cells.find((cell) => cell.name === 'row.value')).toMatchObject({
			initial: '',
			row: 'repeat:0',
			first: { member: { item: 'repeat:0' }, property: 'id' },
		});
		const counted = await nativeView(
			source(`	return rows && rows.length > 1 ? rows[1]! : null;`),
			dataOnly,
		);
		expect(counted.payload).toBeNull();
		expect(counted.diagnostics.map((d) => d.message).join('\n')).toContain('a @for');
	});

	it("reads a shared() factory's own handle by its name in the factory's methods, and one bound inside an @if arm as drawn", async () => {
		const source = (field: string) => `import { element, shared, state } from '@markless/core';
const boxState = shared(() => {
	const box = state({ note: '' });
	const fieldEl = element<HTMLInputElement>();
	return {
		...box,
		fieldEl,
		check() {
			box.note = fieldEl ? 'has field' : 'no field';
		},
	};
}, { scope: 'subtree' });
export function Page() @{
	const box = boxState();
	let shown = state(true);
	<main>
		${field}
		<button onClick={() => box.check()}>{box.note}</button>
	</main>
}`;
		const plain = await nativeView(
			source('<input aria-label="Field" el={box.fieldEl} />'),
			dataOnly,
		);
		expect(plain.diagnostics).toEqual([]);
		expect(plain.payload?.handlers[0]?.ops).toEqual([
			{
				op: 'assign',
				cell: 'shared:src/App.tsrx#boxState/state:box.note',
				value: { literal: 'has field' },
			},
		]);
		const armed = await nativeView(
			source('@if (shown) { <input aria-label="Field" el={box.fieldEl} /> }'),
			dataOnly,
		);
		expect(armed.diagnostics).toEqual([]);
		const input = armed.payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'input',
		)!;
		expect(armed.payload?.handlers[0]?.ops).toEqual([
			{
				op: 'assign',
				cell: 'shared:src/App.tsrx#boxState/state:box.note',
				value: {
					if: { drawn: input.id },
					whenTrue: { literal: 'has field' },
					whenFalse: { literal: 'no field' },
				},
			},
		]);
		const either = await nativeView(
			source(
				'@if (shown) { <input aria-label="Field" el={box.fieldEl} /> } @else { <input aria-label="Other" el={box.fieldEl} /> }',
			),
			dataOnly,
		);
		expect(either.diagnostics).toEqual([]);
		const [first, second] = either.payload!.nodes.filter(
			(node) => node.kind === 'element' && node.element === 'input',
		);
		expect(JSON.stringify(either.payload?.handlers[0]?.ops)).toContain(
			JSON.stringify({
				logical: '??',
				left: { drawn: first!.id },
				right: { drawn: second!.id },
			}),
		);
	});

	it('makes a live region whose aria-live or role follows state, with its politeness as an expression, in a @for row as outside one', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let paused = state(false);
	<main>
		<p aria-live={paused ? 'off' : 'polite'}>Slide</p>
		<button onClick={() => (paused = !paused)}>Pause</button>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const region = payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'p',
		);
		expect(region).toMatchObject({
			liveFollows: { politeness: expect.any(Object), atomic: expect.any(Object) },
		});
		expect(region).not.toHaveProperty('live');
		const rows = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let items = state([{ id: 'a', bad: false }]);
	<ul>
		@for (const item of items; key item.id) {
			<li role={item.bad ? 'alert' : 'status'}>{item.id}</li>
		}
	</ul>
}`);
		expect(rows.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const row = rows.payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'li',
		);
		expect(row).toMatchObject({
			row: expect.any(String),
			liveFollows: { politeness: expect.any(Object), atomic: expect.any(Object) },
		});
	});

	it("folds a shared state's first value that reads module constants", async () => {
		const { payload, diagnostics } = await nativeView(
			`import { shared, state } from '@markless/core';
const SIZES = ['S', 'L'];
const pickerState = shared(() => {
	const picker = state({ sizes: SIZES, chosen: SIZES[0] });
	return picker;
}, { scope: 'subtree' });
export function Page() @{
	<main><Picker /></main>
}
function Picker() @{
	const picker = pickerState();
	<p>{picker.chosen}</p>
}`,
			dataOnly,
		);
		expect(diagnostics).toEqual([]);
		expect(payload!.cells.find((cell) => cell.name === 'picker.chosen')?.initial).toBe('S');
	});

	it('seeds a shared field from a left-out prop with its default, so the field is null, not undefined', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { shared, state } from '@markless/core';
const meterState = shared(() => {
	const meter = state({ value: null as number | null });
	return meter;
}, { scope: 'subtree' });
export function Page() @{
	<main><Meter /></main>
}
function Meter({ value = null }: { readonly value?: number | null }) @{
	const meter = meterState();
	meter.value = value;
	<p>{meter.value === null ? 'none' : 'some'}</p>
}`,
			dataOnly,
		);
		expect(diagnostics).toEqual([]);
		expect(JSON.stringify(payload!.nodes)).toContain('"binary":"==="');
	});

	it("seeds a part's state from a left-out prop whose default only the compiler folds, so comparing it with null is not refused", async () => {
		const { payload, diagnostics } = await nativeView(
			`import { state } from '@markless/core';
export function Page() @{
	<main><Meter /></main>
}
const NONE = null;
function Meter({ value = NONE }: { readonly value?: number | null }) @{
	const meter = state(value);
	<p>{meter === null ? 'none' : 'some'}</p>
}`,
			dataOnly,
		);
		expect(diagnostics).toEqual([]);
		expect(JSON.stringify(payload!.nodes)).toContain('"binary":"==="');
	});

	it('reads names a component body destructures from an array as those indexes, skipping holes', async () => {
		const { payload, diagnostics } = await nativeView(`export function Page() @{
	<main>
		<Files files={[{ name: 'a' }, { name: 'b' }, { name: 'c' }]} />
		<Files files={[{ name: 'only' }]} />
	</main>
}
function Files({ files }: { readonly files: readonly { readonly name: string }[] }) @{
	const [first, , third] = files;
	<section>
		<p>{first.name}</p>
		@if (third) {
			<p>{third.name}</p>
		}
	</section>
}`);
		expect(diagnostics).toEqual([]);
		const texts = JSON.stringify(payload!.nodes.filter((node) => node.kind === 'text'));
		for (const name of ['"a"', '"c"', '"only"']) expect(texts).toContain(name);
		expect(texts).not.toContain('"b"');
	});

	it('leaves out a <select> hidden from sight and screen readers, and refuses one inside a form by name', async () => {
		const select =
			'<select aria-hidden="true" tabindex={-1} name="size"><option>{size}</option></select>';
		const alone = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let size = state('small');
	<main>${select}<p>{size}</p></main>
}`);
		expect(alone.diagnostics).toEqual([]);
		expect(
			alone.payload?.nodes.some(
				(node) => node.kind === 'element' && node.element === 'select',
			),
		).toBe(false);
		const sent = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let size = state('small');
	<form onSubmit={(event) => { event.preventDefault(); size = 'sent'; }}>${select}<button>Send</button><p>{size}</p></form>
}`);
		expect(sent.payload).toBeNull();
		expect(sent.diagnostics.map((d) => d.message)).toContain(
			'a hidden <select> in the <form> h0, whose value a native build does not submit yet',
		);
		const shown = await nativeView(`export function Page() @{
	<main><select name="size"><option>small</option></select></main>
}`);
		// A <select> in sight is a native select.
		expect(shown.diagnostics).toEqual([]);
		expect(
			shown.payload?.nodes.some(
				(node) => node.kind === 'element' && node.element === 'select',
			),
		).toBe(true);
	});

	it('lowers children projected into both arms of an @if as a copy in each, whose handle and IDREFs follow the shown arm', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { element, shared, state } from '@markless/core';
export const boxState = shared(() => {
	const box = state({ wide: false, seen: '' });
	const labelEl = element<HTMLSpanElement>();
	return { ...box, labelEl };
}, { scope: 'subtree' });
function BoxRoot({ wide = false, children }: { wide?: boolean; children?: unknown }) @{
	const box = boxState();
	box.wide = wide;
	@if (box.wide) {
		<section aria-labelledby={box.labelEl}>{children}</section>
	} @else {
		<div aria-labelledby={box.labelEl}>{children}</div>
	}
}
function BoxLabel() @{
	const box = boxState();
	<span el={box.labelEl}>Volume</span>
}
function BoxCheck() @{
	const box = boxState();
	<button onClick={() => (box.seen = box.labelEl ? 'label' : 'none')}>{box.seen}</button>
}
export function Page() @{
	<BoxRoot><BoxLabel /><BoxCheck /></BoxRoot>
}`,
			dataOnly,
		);
		expect(diagnostics).toEqual([]);
		const ids = payload!.nodes.map((node) => node.id);
		expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
		const labels = payload!.nodes
			.filter((node) => node.kind === 'element' && node.element === 'span')
			.map((node) => node.id);
		expect(labels).toHaveLength(2);
		const named = payload!.nodes.flatMap((node) =>
			node.kind === 'element'
				? (node.bindings ?? []).filter(
						(binding) =>
							'attribute' in binding && binding.attribute === 'aria-labelledby',
					)
				: [],
		);
		expect(named.map((binding) => binding.value)).toEqual(
			labels.map((id) => ({ literal: id })),
		);
		expect(payload!.events).toHaveLength(2);
		for (const handler of payload!.handlers)
			expect(JSON.stringify(handler.ops)).toContain(`{"drawn":"${labels[0]}"}`);
	});

	it('takes a prop the root was not given as its default, so null there is null and not undefined', async () => {
		const source = (param: string) => `import { shared, state } from '@markless/core';
export const barState = shared(() => {
	const bar = state({ value: null as number | null });
	return { ...bar };
}, { scope: 'subtree' });
function BarRoot({ ${param}, children }: { value?: number | null; children?: unknown }) @{
	const bar = barState();
	bar.value = value;
	<div>{children}</div>
}
function BarText() @{
	const bar = barState();
	<p>{bar.value === null ? 'indeterminate' : 'set'}</p>
}
export function Page() @{
	<BarRoot><BarText /></BarRoot>
}`;
		const given = await nativeView(source('value = null'), dataOnly);
		expect(given.diagnostics).toEqual([]);
		expect(given.payload?.cells.find((cell) => cell.name === 'bar.value')).toMatchObject({
			initial: null,
		});
		expect(
			given.payload?.cells.find((cell) => cell.name === 'bar.value')?.unset,
		).toBeUndefined();
		const bare = await nativeView(source('value'), dataOnly);
		expect(bare.diagnostics.map((d) => d.message)).toContain(
			'a text expression compares with `null` a value whose first value is `undefined`; a native value does not tell undefined from null',
		);
	});

	it('lowers the children a caller passes where the component renders {children}, in the caller scope', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function Card({ title, children }) @{
	<section>
		<h2>{title}</h2>
		{children}
	</section>
}
export function Page() @{
	let count = state(0);
	<main>
		<Card title="Totals">
			<p>Count {count}</p>
			<button onClick={() => count++}>Add</button>
		</Card>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes.map((node) => [node.id, node.parent])).toEqual([
			['h2', null],
			['component-edge:0/h0', 'h2'],
			['component-edge:0/h1', 'component-edge:0/h0'],
			['component-edge:0/h1:text0', 'component-edge:0/h1'],
			['h3', 'component-edge:0/h0'],
			['h3:text0', 'h3'],
			['h4', 'component-edge:0/h0'],
			['h4:text0', 'h4'],
		]);
		expect(payload?.events).toEqual([
			{ host: 'h4', event: 'activate', handler: 'handler:event:0' },
		]);
	});

	describe('a component that tests whether it was given children', () => {
		const branches = (payload: { nodes: ReadonlyArray<unknown> } | null | undefined) =>
			(payload?.nodes ?? []).flatMap((node) =>
				(node as { kind: string }).kind === 'branch'
					? [(node as { test?: unknown }).test]
					: [],
			);

		it('shows the @if arm where children are passed and the @else arm where none are', async () => {
			const { payload, diagnostics } = await nativeView(`function Label({ children }) @{
	<span>
		@if (children) {
			<>{children}</>
		} @else {
			<>No label</>
		}
	</span>
}
export function Page() @{
	<main>
		<Label><b>Given</b></Label>
		<Label />
	</main>
}`);
			expect(diagnostics).toEqual([]);
			expect(branches(payload)).toEqual([{ literal: true }, { literal: null }]);
		});

		it('reads `!children`, `children ? a : b` and `children && a` as the truth of whether children were passed', async () => {
			const { payload, diagnostics } =
				await nativeView(`function Hint({ tone, children }: { readonly tone: string; readonly children?: unknown }) @{
	<p data-given={children ? 'yes' : 'no'} data-tone={children && tone}>
		@if (!children) {
			<>Nothing here</>
		}
		{children}
	</p>
}
export function Page() @{
	<main>
		<Hint tone="warm" />
		<Hint tone="cold"><i>Hello</i> there</Hint>
	</main>
}`);
			expect(diagnostics).toEqual([]);
			expect(branches(payload)).toEqual([
				{ unary: '!', value: { literal: null } },
				{ unary: '!', value: { literal: true } },
			]);
			const bindings = (payload?.nodes ?? []).flatMap((node) =>
				node.kind === 'element' && node.element === 'p' ? [node.bindings] : [],
			);
			// Whether children were passed is known at build time, so each test folds to the side it picks.
			const given = (passed: true | null, tone: string) => [
				{ attribute: 'data-given', value: { literal: passed ? 'yes' : 'no' } },
				{ attribute: 'data-tone', value: { literal: passed && tone } },
			];
			expect(bindings).toEqual([given(null, 'warm'), given(true, 'cold')]);
		});

		it('reads text-only children as their text, as the web passes them', async () => {
			const { payload, diagnostics } = await nativeView(`function Caption({ children }) @{
	<figcaption title={typeof children === 'string' ? children : 'markup'}>{children}</figcaption>
}
export function Page() @{
	<main>
		<Caption>30 of 100 rows</Caption>
	</main>
}`);
			expect(diagnostics).toEqual([]);
			const caption = payload?.nodes.find(
				(node) => node.kind === 'element' && node.element === 'figcaption',
			);
			// The text is known at build time, so `typeof children === 'string'` folds to its branch.
			expect(caption).toMatchObject({
				bindings: [{ attribute: 'title', value: { literal: '30 of 100 rows' } }],
			});
		});
	});

	it('inlines each component instance with its props, and resolves a called callback to the writes of its caller', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function Chip({ label, onPick }) @{
	<button onClick={() => onPick()}>{label}</button>
}
export function Bar() @{
	let picked = state('none');
	<nav>
		<Chip label="One" onPick={() => (picked = 'one')} />
		<p>{picked}</p>
	</nav>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes.map((node) => node.id)).toEqual([
			'h1',
			'component-edge:0/h0',
			'component-edge:0/h0:text0',
			'h2',
			'h2:text0',
		]);
		expect(payload?.events).toEqual([
			{
				host: 'component-edge:0/h0',
				event: 'activate',
				handler: 'handler:component-edge:0/event:0',
			},
		]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{ op: 'assign', cell: 'state:picked', value: { literal: 'one' } },
		]);
	});

	it('passes a prop that follows state as the live expression it was written as: a computed, a sum, a prop passed on', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { computed, state } from '@markless/core';
function Badge({ total }) @{
	<span hidden={total === 0}>{total}</span>
}
function Header({ heading, size }) @{
	<header><h1>{heading}</h1><Badge total={size} /></header>
}
export function Page() @{
	let picks = state(0);
	const heading = computed(() => (picks > 2 ? 'Many' : 'Few'));
	<main>
		<Header heading={heading} size={picks * 2} />
		<button onClick={() => picks++}>Pick</button>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const elementOf = (tag: string) =>
			payload?.nodes.find((node) => node.kind === 'element' && node.element === tag);
		const textIn = (tag: string) =>
			payload?.nodes.find(
				(node) => node.kind === 'text' && node.parent === elementOf(tag)?.id,
			);
		const doubled = { binary: '*', left: { cell: 'state:picks' }, right: { literal: 2 } };
		expect(textIn('h1')).toMatchObject({
			parts: [
				{
					expr: {
						if: { binary: '>', left: { cell: 'state:picks' }, right: { literal: 2 } },
						whenTrue: { literal: 'Many' },
						whenFalse: { literal: 'Few' },
					},
				},
			],
		});
		expect(textIn('span')).toMatchObject({ parts: [{ expr: doubled }] });
		expect(elementOf('span')).toMatchObject({
			bindings: [
				{
					attribute: 'hidden',
					value: { binary: '===', left: doubled, right: { literal: 0 } },
				},
			],
		});
	});

	it('keys a @for joined from its row fields by the same text and path pieces as the web', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Seats() @{
	let seats = state([{ row: 'b', seat: { n: 2 } }]);
	<ol>
		@for (const s of seats; key s.row + '-' + s.seat.n) { <li>{s.row}</li> }
	</ol>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes.find((node) => node.kind === 'repeat')).toEqual({
			kind: 'repeat',
			id: 'repeat:0',
			parent: 'h0',
			list: { cell: 'state:seats' },
			key: [],
			keyParts: [['row'], '-', ['seat', 'n']],
		});
	});

	it('lowers a keyed @for to a list region whose rows read their item, and array writes to methods', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function List() @{
	let items = state([{ id: 1, name: 'a' }]);
	<section>
		<button onClick={() => (items = items.filter((item) => item.id !== 1))}>Drop</button>
		<ul>
			@for (const row of items; key row.id) { <li>{row.name}</li> }
		</ul>
	</section>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.cells[0]?.initial).toEqual([{ id: 1, name: 'a' }]);
		expect(payload?.nodes.slice(4)).toEqual([
			{
				kind: 'repeat',
				id: 'repeat:0',
				parent: 'h2',
				list: { cell: 'state:items' },
				key: ['id'],
			},
			{ kind: 'element', id: 'h3', element: 'li', parent: 'h2', row: 'repeat:0' },
			{
				kind: 'text',
				id: 'h3:text0',
				parent: 'h3',
				parts: [{ expr: { member: { item: 'repeat:0' }, property: 'name' } }],
				row: 'repeat:0',
			},
		]);
		expect(payload?.handlers[0]?.ops[0]?.value).toEqual({
			method: 'filter',
			target: { cell: 'state:items' },
			arguments: [
				{
					lambda: ['item'],
					body: {
						binary: '!==',
						left: { member: { local: 'item' }, property: 'id' },
						right: { literal: 1 },
					},
				},
			],
		});
	});

	it('refuses reversing a state array in place when handlers are data only', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { state } from '@markless/core';
export function List() @{
	let items = state([1, 2]);
	<button onClick={() => (items = items.reverse())}>Flip {items.length}</button>
}`,
			dataOnly,
		);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the click handler reverses an array in place; reverse a copy (`[...list].reverse()`)',
		]);
	});

	it('lowers @if to a branch whose arms carry their place, and bindings to expressions', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Toggle() @{
	let open = state(false);
	<div>
		<button aria-expanded={open} onClick={() => (open = !open)}>{open ? 'Hide' : 'Show'}</button>
		@if (open) { <p>Open</p> } @else { <p>Closed</p> }
	</div>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes).toEqual([
			{ kind: 'element', id: 'h0', element: 'div', parent: null },
			{
				kind: 'element',
				id: 'h1',
				element: 'button',
				parent: 'h0',
				bindings: [{ attribute: 'aria-expanded', value: { cell: 'state:open' } }],
			},
			{
				kind: 'text',
				id: 'h1:text0',
				parent: 'h1',
				parts: [
					{
						expr: {
							if: { cell: 'state:open' },
							whenTrue: { literal: 'Hide' },
							whenFalse: { literal: 'Show' },
						},
					},
				],
			},
			{
				kind: 'branch',
				id: 'branch-site:0',
				parent: 'h0',
				test: { cell: 'state:open' },
				arms: 2,
			},
			{
				kind: 'element',
				id: 'h2',
				element: 'p',
				parent: 'h0',
				arm: { branch: 'branch-site:0', index: 0 },
			},
			{
				kind: 'text',
				id: 'h2:text0',
				parent: 'h2',
				parts: [{ text: 'Open' }],
				arm: { branch: 'branch-site:0', index: 0 },
			},
			{
				kind: 'element',
				id: 'h3',
				element: 'p',
				parent: 'h0',
				arm: { branch: 'branch-site:0', index: 1 },
			},
			{
				kind: 'text',
				id: 'h3:text0',
				parent: 'h3',
				parts: [{ text: 'Closed' }],
				arm: { branch: 'branch-site:0', index: 1 },
			},
		]);
	});

	it('lowers <native.sheet> to a sheet node whose content is the markup between its tags, under any import name', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
import { native as platformUi } from '@markless/device';
export function Picker() @{
	let choosing = state(false);
	let fruit = state('none');
	<section>
		<p>Fruit {fruit}</p>
		<platformUi.sheet open={choosing} onChange={(shown) => (choosing = shown)} snapPoints={[1, 0.4]}>
			<button onClick={() => { fruit = 'fig'; choosing = false; }}>Fig</button>
		</platformUi.sheet>
	</section>
}`);
		expect(diagnostics).toEqual([]);
		const sheet = payload?.nodes.find((node) => node.kind === 'sheet');
		expect(sheet).toEqual({
			kind: 'sheet',
			id: 'sheet:component-edge:0',
			parent: 'h0',
			open: { cell: 'state:choosing' },
			snapPoints: [0.4, 1],
			dismissible: true,
			modal: true,
		});
		expect(
			payload?.nodes.filter((node) => node.parent === sheet?.id).map((node) => node.id),
		).toEqual(['h2']);
		expect(payload?.events).toContainEqual({
			host: sheet?.id,
			event: 'dismiss',
			handler: `handler:${sheet?.id}`,
		});
		expect(
			payload?.handlers.find((handler) => handler.id === `handler:${sheet?.id}`)?.ops,
		).toEqual([{ op: 'assign', cell: 'state:choosing', value: { literal: false } }]);
	});

	it('places a <native.sheet> in an @if arm with its content, and refuses one in a @for row', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
import { native } from '@markless/device';
export function App() @{
	let ready = state(false);
	let open = state(false);
	<main>
		@if (ready) {
			<native.sheet open={open} dismissible={false}><p>Hi</p></native.sheet>
		}
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const sheet = payload!.nodes.find((node) => node.kind === 'sheet')!;
		const content = payload!.nodes.filter((node) => node.parent === sheet.id);
		expect(sheet.arm).toEqual({ branch: expect.any(String), index: 0 });
		expect(content.map((node) => node.arm)).toEqual([sheet.arm]);
		const rows = await nativeView(`import { state } from '@markless/core';
import { native } from '@markless/device';
export function App() @{
	let items = state([{ id: 1 }]);
	<main>
		@for (const item of items; key item.id) {
			<native.sheet open={false} dismissible={false}><p>Hi</p></native.sheet>
		}
	</main>
}`);
		expect(rows.diagnostics.map((diagnostic) => diagnostic.message)).toContain(
			'a <native.sheet> inside a @for row',
		);
	});

	it('refuses a <native.sheet> the platforms cannot all present, naming the reason', async () => {
		const refusal = async (props: string) =>
			(
				await nativeView(`import { state } from '@markless/core';
import { native } from '@markless/device';
export function App() @{
	let open = state(false);
	<main>
		<native.sheet open={open} ${props}><p>Hi</p></native.sheet>
	</main>
}`)
			).diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message]);
		expect(await refusal('')).toEqual([
			[
				NATIVE_UNSUPPORTED_CODE,
				expect.stringContaining('dismissible <native.sheet> without `onChange`'),
			],
		]);
		expect(await refusal('dismissible={false}')).toEqual([]);
		expect(await refusal('dismissible={false} snapPoints={[0.3, 0.6, 1]}')).toEqual([
			[NATIVE_UNSUPPORTED_CODE, expect.stringContaining('`snapPoints` of <native.sheet>')],
		]);
		expect(await refusal('dismissible={false} snapPoints={[0.5]}')).toEqual([]);
		expect(await refusal('dismissible={false} snapPoints={[0.3, 0.6]}')).toEqual([
			[NATIVE_UNSUPPORTED_CODE, expect.stringContaining('two with the larger 1')],
		]);
		expect(await refusal('dismissible={false} modal={false}')).toEqual([
			[NATIVE_UNSUPPORTED_CODE, expect.stringContaining('`modal={false}`')],
		]);
		expect(await refusal('dismissible={false} class="frame"')).toEqual([
			[
				NATIVE_UNSUPPORTED_CODE,
				expect.stringContaining('the `class` prop of <native.sheet>'),
			],
		]);
		expect(await refusal('dismissible={open}')).toEqual([
			[NATIVE_UNSUPPORTED_CODE, expect.stringContaining('must be fixed at build time')],
		]);
	});

	it('reads a handler const as its value where nothing the handler writes changes it', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Steps() @{
	let size = state(2);
	let total = state(0);
	let last = state(0);
	<button onClick={() => { const step = (size * 2) as number; total = total + step; last = step; }}>{total} {last}</button>
}`);
		expect(diagnostics).toEqual([]);
		const step = { binary: '*', left: { cell: 'state:size' }, right: { literal: 2 } };
		expect(payload?.cells.map((cell) => cell.id)).toEqual([
			'state:size',
			'state:total',
			'state:last',
		]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{
				op: 'assign',
				cell: 'state:total',
				value: { binary: '+', left: { cell: 'state:total' }, right: step },
			},
			{ op: 'assign', cell: 'state:last', value: step },
		]);
	});

	it('keeps a handler const at the value it had when declared once the handler writes what it read', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Door() @{
	let open = state(false);
	let closes = state(0);
	<button onClick={() => { const { length } = 'ab'; const wasOpen = open; open = !wasOpen; if (wasOpen) closes = closes + length; }}>{open} {closes}</button>
}`);
		expect(diagnostics).toEqual([]);
		const snapshot = payload?.cells.find((cell) => cell.name === 'wasOpen');
		expect(snapshot).toEqual({ id: 'handler:event:0/kept:0', name: 'wasOpen', initial: null });
		expect(payload?.handlers[0]?.ops).toEqual([
			{ op: 'assign', cell: snapshot!.id, value: { cell: 'state:open' } },
			{
				op: 'assign',
				cell: 'state:open',
				value: { unary: '!', value: { cell: snapshot!.id } },
			},
			{
				op: 'if',
				test: { cell: snapshot!.id },
				whenTrue: [
					{
						op: 'assign',
						cell: 'state:closes',
						value: {
							binary: '+',
							left: { cell: 'state:closes' },
							right: { member: { literal: 'ab' }, property: 'length' },
						},
					},
				],
				whenFalse: [],
			},
		]);
	});

	it('lowers a computed whose block body declares consts, a lambda parameter shadowing one', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { computed, state } from '@markless/core';
export function Sizes() @{
	let count = state(1);
	let names = state(['a']);
	const label = computed(() => {
		const doubled = count * 2;
		const item = '!';
		if (doubled > 4) {
			const big = 'big';
			return big + item;
		}
		return names.map((item) => item + doubled).join(item);
	});
	<p>{label}</p>
}`);
		expect(diagnostics).toEqual([]);
		const doubled = { binary: '*', left: { cell: 'state:count' }, right: { literal: 2 } };
		expect(payload?.nodes[1]).toMatchObject({
			kind: 'text',
			parts: [
				{
					expr: {
						if: { binary: '>', left: doubled, right: { literal: 4 } },
						whenTrue: {
							binary: '+',
							left: { literal: 'big' },
							right: { literal: '!' },
						},
						whenFalse: {
							method: 'join',
							target: {
								method: 'map',
								target: { cell: 'state:names' },
								arguments: [
									{
										lambda: ['item'],
										body: {
											binary: '+',
											left: { local: 'item' },
											right: doubled,
										},
									},
								],
							},
							arguments: [{ literal: '!' }],
						},
					},
				},
			],
		});
	});

	it('names what a handler const or a computed body uses that has no native lowering when handlers are data only', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { computed, state } from '@markless/core';
export function Odd() @{
	let count = state(1);
	const label = computed(() => {
		for (const step of [1]) count + step;
		return 'x';
	});
	<button onClick={() => { { const inner = 1; count = inner; } let moving = count; }}>{label}</button>
}`,
			dataOnly,
		);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the computed `label` uses a ForOfStatement, which needs a script engine',
			'the click handler uses a `const` inside a bare block, which needs a script engine',
			'the click handler uses a `let` declaration, which needs a script engine',
		]);
	});

	it('keeps a method argument and a defaulted parameter as they were at the call when the body changes what they read', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { shared, state } from '@markless/core';
const pagerState = shared(() => {
	const pager = state({ page: 1, last: 0 });
	return {
		...pager,
		go(step = 1) {
			const next = pager.page + step;
			pager.page = next;
			pager.last = step;
		},
	};
}, { scope: 'subtree' });
export function Pager() @{
	const pager = pagerState();
	<div>
		<button onClick={() => pager.go()}>{pager.page}</button>
		<button onClick={() => pager.go(pager.page)}>{pager.last}</button>
	</div>
}`);
		expect(diagnostics).toEqual([]);
		const page = { cell: 'shared:src/App.tsrx#pagerState/state:pager.page' };
		const last = 'shared:src/App.tsrx#pagerState/state:pager.last';
		// A step known when the app is built (`null ?? 1`) folds to its value; one read from a kept cell stays a `??`.
		const stepOf = (passed: object) =>
			'literal' in passed
				? { literal: 1 }
				: { logical: '??', left: passed, right: { literal: 1 } };
		expect(payload?.handlers.map((handler) => handler.ops)).toEqual([
			[
				{
					op: 'assign',
					cell: 'handler:event:0/kept:0',
					value: { binary: '+', left: page, right: stepOf({ literal: null }) },
				},
				{ op: 'assign', cell: page.cell, value: { cell: 'handler:event:0/kept:0' } },
				{ op: 'assign', cell: last, value: stepOf({ literal: null }) },
			],
			[
				{ op: 'assign', cell: 'handler:event:1/kept:0', value: page },
				{
					op: 'assign',
					cell: 'handler:event:1/kept:1',
					value: {
						binary: '+',
						left: page,
						right: stepOf({ cell: 'handler:event:1/kept:0' }),
					},
				},
				{ op: 'assign', cell: page.cell, value: { cell: 'handler:event:1/kept:1' } },
				{ op: 'assign', cell: last, value: stepOf({ cell: 'handler:event:1/kept:0' }) },
			],
		]);
		expect(payload?.cells.slice(2).map((cell) => [cell.id, cell.name, cell.initial])).toEqual([
			['handler:event:0/kept:0', 'next', null],
			['handler:event:1/kept:0', 'step', null],
			['handler:event:1/kept:1', 'next', null],
		]);
	});

	it('inlines a module function where an expression calls it, its own module or an imported one, with parameters bound', async () => {
		const helpers = await buildSemanticGraph({
			filename: 'src/helpers.ts',
			source: `export function firstOf(list: readonly string[], fallback = 'none'): string {
	const first = list[0];
	if (first === undefined) return fallback;
	return first;
}
function hidden() { return 1; }
export { hidden as one };`,
			nativeFacts: NATIVE_FACT_COLLECTORS,
		});
		expect(
			helpers.moduleFunctions?.map((fn) => [fn.name, fn.exportNames, fn.native.parameters]),
		).toEqual([
			['firstOf', ['firstOf'], ['list', 'fallback']],
			['hidden', ['one'], []],
		]);
		const app = await buildSemanticGraph({
			filename: 'src/App.tsrx',
			source: `import { state } from '@markless/core';
import { firstOf, one } from './helpers.ts';
function isText(value: unknown): boolean {
	return typeof value === 'string';
}
export function Picks() @{
	let list = state<readonly string[]>([]);
	<p>{firstOf(list)} {String(isText(list[0]))} {one()}</p>
}`,
			nativeFacts: NATIVE_FACT_COLLECTORS,
		});
		const { payload, diagnostics } = createNativeViewPayload(app, {
			modules: {
				graphs: new Map([['src/helpers.ts', helpers]]),
				resolve: (specifier) =>
					specifier === './helpers.ts' ? 'src/helpers.ts' : undefined,
			},
		});
		expect(diagnostics).toEqual([]);
		const first = { member: { cell: 'state:list' }, property: '0' };
		expect(payload?.nodes.find((node) => node.kind === 'text')).toMatchObject({
			parts: [
				{
					expr: {
						if: { binary: '===', left: first, right: { literal: null } },
						whenTrue: { literal: 'none' },
						whenFalse: first,
					},
				},
				{ text: ' ' },
				{
					expr: {
						call: 'String',
						arguments: [
							{
								binary: '===',
								left: { unary: 'typeof', value: first },
								right: { literal: 'string' },
							},
						],
					},
				},
				{ text: ' ' },
				{ expr: { literal: 1 } },
			],
		});
	});

	it('names a module function, call or typeof it cannot inline when values are data only', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { state } from '@markless/core';
function total(list: readonly number[]): number {
	let sum = 0;
	for (const item of list) sum += item;
	return sum;
}
function sumWhile(list: readonly number[]): number {
	let sum = 0;
	while (sum < 3) sum += list.length;
	return sum;
}
function again(count: number): number {
	return count > 0 ? again(count - 1) : 0;
}
function Badge({ format }: { readonly format: number }) @{
	<b>{format(1)}</b>
}
export function Odd() @{
	let held = state<unknown>(null);
	let numbers = state<readonly number[]>([]);
	<main>
		<p>{total(numbers)} {sumWhile(numbers)} {total([1, 2])} {again(1)} {typeof held === 'undefined' ? 'none' : 'some'}</p>
		<Badge format={2} />
	</main>
}`,
			dataOnly,
		);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the function `total` loops over a list known only while the app runs',
			'the function `sumWhile` uses a WhileStatement, which needs a script engine',
			'the function `again` calls `again` inside itself',
			"a text expression uses `typeof` other than compared with 'string', 'number' or 'boolean'; a native value does not tell undefined from null",
			'a text expression calls `format`, a value the build cannot call',
		]);
	});

	it('passes the props a widget root spreads on to its part: declared ones as props, the rest onto its element', async () => {
		const { payload, diagnostics } =
			await nativeView(`function Box({ tone, children, ...rest }: { readonly tone?: string; readonly children?: unknown }) @{
	<div {...rest} data-tone={tone}>{children}</div>
}
function Root({ children, ...rest }: { readonly children?: unknown }) @{
	<Box {...rest}>{children}</Box>
}
export function App() @{
	<Root tone="calm" aria-label="Group">Hi</Root>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes[0]).toMatchObject({
			element: 'div',
			attributes: { 'aria-label': 'Group' },
			bindings: [{ attribute: 'data-tone', value: { literal: 'calm' } }],
		});
	});

	it('runs a handler that reads where a tap landed once per element a handle names inside its host', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, shared, state } from '@markless/core';
const listState = shared(() => {
	const list = state({ picked: '' });
	const rowEls = element<HTMLDivElement[]>();
	return { ...list, rowEls };
}, { scope: 'subtree' });
function rowAt(rows: readonly HTMLElement[], target: Node): HTMLElement | null {
	for (const row of rows) if (row.contains(target)) return row;
	return null;
}
function Row({ value, children }: { readonly value: string; readonly children?: unknown }) @{
	const list = listState();
	<div el={list.rowEls} data-value={value}><span>{children}</span></div>
}
export function List() @{
	const list = listState();
	<main
		onClick={(event) => {
			if (event.shiftKey) return;
			const row = rowAt(list.rowEls, event.target as HTMLElement);
			if (row === null) return;
			list.picked = row.getAttribute('data-value') ?? '';
		}}
	>
		<Row value="a">A</Row>
		<Row value="b">B</Row>
		<p>{list.picked}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const picked = 'shared:src/App.tsrx#listState/state:list.picked';
		expect(payload?.events).toEqual([
			{
				host: 'component-edge:0/h0',
				event: 'activate',
				handler: 'handler:event:0@component-edge:0/h0',
			},
			{
				host: 'component-edge:1/h0',
				event: 'activate',
				handler: 'handler:event:0@component-edge:1/h0',
			},
		]);
		expect(payload?.handlers.map((handler) => handler.ops)).toEqual([
			[
				{
					op: 'assign',
					cell: picked,
					value: { literal: 'a' },
				},
			],
			[
				{
					op: 'assign',
					cell: picked,
					value: { literal: 'b' },
				},
			],
		]);
	});

	it('lowers focus() and scrollIntoView() on an element handle to command ops, and names event fields a tap lacks', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Find() @{
	let count = state(0);
	const field = element<HTMLInputElement>();
	const missing = element<HTMLElement>();
	<main>
		<input el={field} />
		<button onClick={() => { count++; field.focus(); missing?.scrollIntoView(); }}>Go</button>
		<button onClick={(event) => (count = event.screenX)}>Where</button>
	</main>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the click handler reads `event.screenX`, which a tap on a phone does not have',
		]);
		// A tap's click has where the touch came up, its trust and no key held; reading the point has the host report touches.
		const tapped = await nativeView(`import { state } from '@markless/core';
export function Where() @{
	let at = state('');
	<button onClick={(event) => (at = \`\${event.isTrusted} \${event.clientX} \${event.clientY} \${event.shiftKey || event.metaKey}\`)}>{at}</button>
}`);
		expect(tapped.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(tapped.payload!.tapPoints).toBe(true);
		const trusted = await nativeView(`import { state } from '@markless/core';
export function Trust() @{
	let at = state('');
	<button onClick={(event) => (at = String(event.isTrusted))}>{at}</button>
}`);
		expect(trusted.payload!.tapPoints).toBeUndefined();
		const { payload: ok } = await nativeView(`import { element, state } from '@markless/core';
export function Find() @{
	let count = state(0);
	const field = element<HTMLInputElement>();
	<main>
		<input el={field} />
		<button onClick={() => { count++; field.scrollIntoView(); field.focus(); field.focus({ preventScroll: true }); }}>Go</button>
	</main>
}`);
		expect(ok?.handlers[0]?.ops).toEqual([
			{ op: 'assign', cell: 'state:count', value: expect.anything() },
			{ op: 'command', node: 'h1', command: 'scrollIntoView' },
			{ op: 'command', node: 'h1', command: 'focus' },
			{ op: 'command', node: 'h1', command: 'focus', preventScroll: true },
		]);
	});

	it('places a @for inside an @if arm, with its @empty, in that arm, and one inside another @for', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Shelf() @{
	let showing = state(true);
	let books = state([{ isbn: '1', title: 'One' }]);
	<section>
		@if (showing) {
			<ol>
				@for (const book of books; key book.isbn) { <li>{book.title}</li> } @empty { <li>None</li> }
			</ol>
		}
	</section>
}`);
		expect(diagnostics).toEqual([]);
		const branch = payload!.nodes.find(
			(node) => node.kind === 'branch' && !node.id.endsWith(':empty'),
		)!;
		const repeat = payload!.nodes.find((node) => node.kind === 'repeat')!;
		expect(repeat.arm).toEqual({ branch: branch.id, index: 0 });
		expect(payload!.nodes.find((node) => node.id === `${repeat.id}:empty`)?.arm).toEqual({
			branch: branch.id,
			index: 0,
		});
		const nested = await nativeView(`import { state } from '@markless/core';
export function Shelves() @{
	let shelves = state([{ id: 'a', books: [{ isbn: '1', title: 'One' }] }]);
	<section>
		@for (const shelf of shelves; key shelf.id) {
			<ol>@for (const book of shelf.books; key book.isbn) { <li>{book.title}</li> }</ol>
		}
	</section>
}`);
		expect(nested.diagnostics).toEqual([]);
	});

	it('lowers @empty to a branch shown while the list has no rows', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function List() @{
	let items = state([{ id: 1, name: 'a' }]);
	<ul>
		@for (const row of items; key row.id) { <li>{row.name}</li> } @empty { <li>Nothing</li> }
	</ul>
}`);
		expect(diagnostics).toEqual([]);
		const repeat = payload?.nodes.find((node) => node.kind === 'repeat');
		const empty = payload?.nodes.find((node) => node.kind === 'branch');
		expect(empty).toEqual({
			kind: 'branch',
			id: `${repeat?.id}:empty`,
			parent: 'h0',
			test: {
				binary: '===',
				left: { member: { cell: 'state:items' }, property: 'length' },
				right: { literal: 0 },
			},
			arms: 1,
		});
		const nothing = payload?.nodes.filter((node) => node.arm?.branch === empty?.id);
		expect(nothing?.map((node) => node.kind)).toEqual(['element', 'text']);
		expect(nothing?.every((node) => !node.row)).toBe(true);
	});

	it('runs a handler inside a row with that row item', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Basket() @{
	let fruits = state([{ id: 'a', name: 'Apple' }]);
	<ul>
		@for (const fruit of fruits; key fruit.id) {
			<li><button onClick={() => (fruits = fruits.filter((other) => other.id !== fruit.id))}>Drop {fruit.name}</button></li>
		}
	</ul>
}`);
		expect(diagnostics).toEqual([]);
		const button = payload?.nodes.find(
			(node) => node.kind === 'element' && node.element === 'button',
		);
		expect(button?.row).toBe('repeat:0');
		const event = payload?.events.find((candidate) => candidate.host === button?.id);
		expect(payload?.handlers.find((handler) => handler.id === event?.handler)?.ops).toEqual([
			{
				op: 'assign',
				cell: 'state:fruits',
				value: {
					method: 'filter',
					target: { cell: 'state:fruits' },
					arguments: [
						{
							lambda: ['other'],
							body: {
								binary: '!==',
								left: { member: { local: 'other' }, property: 'id' },
								right: { member: { item: 'repeat:0' }, property: 'id' },
							},
						},
					],
				},
			},
		]);
	});

	it('gives a component rendered in a row its own state per row, and its props from the row item', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function Line({ label }) @{
	let picked = state(false);
	<button aria-pressed={picked} onClick={() => (picked = !picked)}>{label}</button>
}
export function Lines() @{
	let lines = state([{ id: 'x', title: 'X' }]);
	<div>
		@for (const line of lines; key line.id) { <Line label={line.title} /> }
	</div>
}`);
		expect(diagnostics).toEqual([]);
		const repeat = payload!.nodes.find((node) => node.kind === 'repeat')!;
		const rowCell = payload?.cells.find((cell) => cell.name === 'picked');
		expect(rowCell).toMatchObject({ initial: false, row: repeat.id });
		expect(payload?.cells.find((cell) => cell.name === 'lines')?.row).toBeUndefined();
		expect(payload?.nodes.find((node) => node.kind === 'text')).toMatchObject({
			row: repeat.id,
			parts: [{ expr: { member: { item: repeat.id }, property: 'title' } }],
		});
		expect(payload?.handlers[0]?.ops).toEqual([
			{
				op: 'assign',
				cell: rowCell!.id,
				value: { unary: '!', value: { cell: rowCell!.id } },
			},
		]);
	});

	it("points an element's id reference inside a row at the same row's copy", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
function Entry({ title }) @{
	const heading = element();
	<section aria-labelledby={heading}>
		<h2 el={heading}>{title}</h2>
	</section>
}
export function Entries() @{
	let entries = state([{ slug: 'a', title: 'A' }]);
	<div>
		@for (const entry of entries; key entry.slug) { <Entry title={entry.title} /> }
	</div>
}`);
		expect(diagnostics).toEqual([]);
		const section = payload?.nodes.find(
			(node) => node.kind === 'element' && node.element === 'section',
		);
		const heading = payload?.nodes.find(
			(node) => node.kind === 'element' && node.element === 'h2',
		);
		expect(section?.kind === 'element' && section.bindings).toEqual([
			{
				attribute: 'aria-labelledby',
				value: {
					template: [
						`${heading?.id}@`,
						{ member: { item: 'repeat:0' }, property: 'slug' },
					],
				},
			},
		]);
	});

	it('names the first labelable element inside a <label> with no `for`, as the web resolves its control', async () => {
		const { payload, diagnostics } = await nativeView(`export function Form() @{
	<form onSubmit={(event) => event.preventDefault()}>
		<label>Title <input name="title" /></label>
		<label><input type="hidden" name="id" /><input type="checkbox" name="pinned" /> Pinned</label>
	</form>
}`);
		expect(diagnostics).toEqual([]);
		const elements = (payload?.nodes ?? []).filter((node) => node.kind === 'element');
		const labels = elements.filter((node) => node.element === 'label');
		const [title, , pinned] = elements.filter((node) => node.element === 'input');
		expect(labels.map((label) => label.bindings)).toEqual([
			[{ attribute: 'for', value: { literal: title?.id } }],
			[{ attribute: 'for', value: { literal: pinned?.id } }],
		]);
	});

	it("names the same row's control for a <label> inside a keyed @for row", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Tasks() @{
	let tasks = state([{ slug: 'a', title: 'A' }]);
	<ul>
		@for (const task of tasks; key task.slug) {
			<li><label><input type="checkbox" /> {task.title}</label></li>
		}
	</ul>
}`);
		expect(diagnostics).toEqual([]);
		const label = payload?.nodes.find(
			(node) => node.kind === 'element' && node.element === 'label',
		);
		const box = payload?.nodes.find(
			(node) => node.kind === 'element' && node.element === 'input',
		);
		expect(label?.kind === 'element' && label.bindings).toEqual([
			{
				attribute: 'for',
				value: {
					template: [`${box?.id}@`, { member: { item: 'repeat:0' }, property: 'slug' }],
				},
			},
		]);
	});

	it('refuses an id reference from outside a row to an element inside one', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, shared, state } from '@markless/core';
const panel = shared(() => {
	const contentEl = element();
	return { contentEl };
}, { scope: 'subtree' });
function Root({ children }) @{
	const own = panel();
	<div>{children}</div>
}
function Trigger() @{
	const own = panel();
	<button aria-controls={own.contentEl}>Show</button>
}
function Content({ children }) @{
	const own = panel();
	<section el={own.contentEl}>{children}</section>
}
export function Entries() @{
	let entries = state([{ slug: 'a', title: 'A' }]);
	<Root>
		<Trigger />
		<ul>
			@for (const entry of entries; key entry.slug) { <Content>{entry.title}</Content> }
		</ul>
	</Root>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the `aria-controls` attribute of component-edge:1/h1 names an element inside a @for row it is not in',
		]);
	});

	it('lowers a @for over a shared() field or a computed to a list of that expression', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { computed, shared, state } from '@markless/core';
const listState = shared(() => {
	const list = state({ tags: ['a', 'b'] });
	return { ...list };
}, { scope: 'subtree' });
export function Tags() @{
	const list = listState();
	let extra = state(['c']);
	const all = computed(() => [...list.tags, ...extra]);
	<div>
		<ul>@for (const tag of list.tags; key tag) { <li>{tag}</li> }</ul>
		<ol>@for (const tag of all; key tag) { <li>{tag}</li> }</ol>
	</div>
}`);
		expect(diagnostics).toEqual([]);
		const tags = payload!.cells.find((cell) => cell.name === 'list.tags')!;
		expect(
			payload?.nodes.flatMap((node) =>
				node.kind === 'repeat' ? [[node.list, node.key]] : [],
			),
		).toEqual([
			[{ cell: tags.id }, []],
			[
				{
					array: [
						{ spread: true, value: { cell: tags.id } },
						{ spread: true, value: { cell: 'state:extra' } },
					],
				},
				[],
			],
		]);
	});

	it('keys the rows of a @for keyed by its index by position', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Words() @{
	let words = state(['a', 'a']);
	<ul>@for (const word of words; index at; key at) { <li>{word}</li> }</ul>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.nodes.find((node) => node.kind === 'repeat')).toMatchObject({
			list: { cell: 'state:words' },
			key: [],
			byIndex: true,
		});
	});

	it("refuses an element's id reference inside a row of a @for keyed by its index", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
function Entry({ title }) @{
	const heading = element();
	<section aria-labelledby={heading}>
		<h2 el={heading}>{title}</h2>
	</section>
}
export function Entries() @{
	let titles = state(['A', 'A']);
	<div>
		@for (const title of titles; index at; key at) { <Entry title={title} /> }
	</div>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			expect.stringContaining('names an element in a row of a @for keyed by its index'),
		]);
	});

	it('lowers a form: its fields and submit buttons, a press that submits after its own click, and the return key', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Signup() @{
	let sent = state('');
	let presses = state(0);
	<form
		onSubmit={(event) => {
			event.preventDefault();
			const data = new FormData(event.currentTarget);
			sent = \`\${String(data.get('email'))} \${data.getAll('tag').length} \${String(data.has('code'))}\`;
		}}
	>
		<input name="email" required />
		<input type="hidden" name="tag" value="a" />
		<input type="checkbox" aria-hidden="true" name="code" checked={presses > 0} />
		<button type="button">Help</button>
		<button onClick={() => presses++}>Join</button>
		<p>{sent}</p>
	</form>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.forms).toEqual([
			{
				node: 'h0',
				fields: [
					{ node: 'h1', kind: 'text' },
					{ node: 'h2', kind: 'hidden' },
					{ node: 'h3', kind: 'checkbox' },
				],
				submitters: ['h5'],
			},
		]);
		const handler = (host: string, event: string) =>
			payload!.handlers.find(
				(entry) =>
					entry.id ===
					payload!.events.find((one) => one.host === host && one.event === event)
						?.handler,
			)?.ops;
		expect(handler('h5', 'activate')).toEqual([
			{
				op: 'assign',
				cell: 'state:presses',
				value: {
					binary: '+',
					left: { unary: '+', value: { cell: 'state:presses' } },
					right: { literal: 1 },
				},
			},
			{ op: 'submit', form: 'h0', submitter: 'h5' },
		]);
		// The return key clicks the default button, unless it is disabled; the field's edits reach the runtime.
		expect(handler('h1', 'enter')).toEqual([
			{
				op: 'if',
				test: { binary: '===', left: { literal: null }, right: { literal: null } },
				whenTrue: handler('h5', 'activate'),
				whenFalse: [],
			},
		]);
		expect(handler('h1', 'input')).toEqual([]);
		expect(handler('h4', 'activate')).toBeUndefined();
		expect(payload!.nodes.find((node) => node.id === 'h3')).toMatchObject({
			bindings: [
				{
					property: 'checked',
					value: { binary: '>', left: { cell: 'state:presses' }, right: { literal: 0 } },
				},
			],
		});
		const submit = handler('h0', 'submit')!;
		expect(submit).toHaveLength(1);
		expect(JSON.stringify(submit)).not.toContain('prevent');
	});

	describe('a submit handler calling an app function that is not data', () => {
		const scriptCalls = (tree: unknown): unknown[] =>
			!tree || typeof tree !== 'object'
				? []
				: 'script' in tree
					? [tree]
					: Object.values(tree).flatMap(scriptCalls);

		it('runs an imported helper (a method on a number, JSON) as JavaScript once, from the data handler', async () => {
			const { payload, diagnostics } = await payloadOf(
				{
					'src/entries.ts': `export function addEntry(text: string, entry: { readonly site: string }): { saved: string; id: string } {
	const id = Date.now().toString(36);
	return { saved: JSON.stringify([{ ...entry, id }, ...JSON.parse(text)]), id };
}`,
					'src/App.tsrx': `import { state } from '@markless/core';
import { addEntry } from './entries.ts';
export function Entries() @{
	let saved = state('[]');
	let last = state('');
	<form
		onSubmit={(event) => {
			event.preventDefault();
			const data = new FormData(event.currentTarget);
			const added = addEntry(saved, { site: String(data.get('site')) });
			saved = added.saved;
			last = added.id;
		}}
	>
		<input name="site" />
		<button>Add</button>
		<p>{last}</p>
	</form>
}`,
				},
				'src/App.tsrx',
			);
			expect(diagnostics).toEqual([]);
			const submit = payload!.handlers.find(
				(handler) =>
					handler.id ===
					payload!.events.find((event) => event.event === 'submit')?.handler,
			)!.ops;
			expect(submit.map((op) => op.op)).toEqual(['assign', 'assign', 'assign']);
			expect(scriptCalls(submit)).toEqual([
				{
					script: 'fn:0',
					bindings: {
						args: {
							value: {
								array: [
									{ spread: false, value: { cell: 'state:saved' } },
									{
										spread: false,
										value: expect.objectContaining({
											object: expect.anything(),
										}),
									},
								],
							},
						},
					},
				},
			]);
			expect(payload!.script!.source).toContain('toString(36)');
		});

		it('runs a same-file helper called straight into state, with other names and a method on a number', async () => {
			const { payload, diagnostics } = await payloadOf(
				{
					'src/Tally.tsrx': `import { state } from '@markless/core';
function encodeCount(previous: string, count: number): string {
	return JSON.stringify({ previous, hex: count.toString(16) });
}
export function Tally() @{
	let record = state('');
	<form
		onSubmit={(submitEvent) => {
			submitEvent.preventDefault();
			record = encodeCount(record, Number(new FormData(submitEvent.currentTarget).get('count')));
		}}
	>
		<button>Encode</button>
		<input name="count" />
		<p>{record}</p>
	</form>
}`,
				},
				'src/Tally.tsrx',
			);
			expect(diagnostics).toEqual([]);
			const submit = payload!.handlers.find(
				(handler) =>
					handler.id ===
					payload!.events.find((event) => event.event === 'submit')?.handler,
			)!.ops;
			expect(submit).toEqual([
				{
					op: 'assign',
					cell: 'state:record',
					value: expect.objectContaining({ script: 'fn:0' }),
				},
			]);
			expect(payload!.script!.source).toContain('toString(16)');
		});

		it('keeps a helper value read twice, so the script runs once as the web calls it once', async () => {
			const { payload, diagnostics } = await payloadOf(
				{
					'src/stamp.ts': `export const makeStamp = () => ({ code: Date.now().toString(36), label: JSON.stringify('x') });`,
					'src/Stamps.tsrx': `import { state } from '@markless/core';
import { makeStamp } from './stamp.ts';
export function Stamps() @{
	let first = state('');
	let second = state('');
	<form
		onSubmit={(event) => {
			event.preventDefault();
			const made = makeStamp();
			first = made.code;
			second = made.code + made.label;
		}}
	>
		<button>Stamp</button>
		<p>{first} {second}</p>
	</form>
}`,
				},
				'src/Stamps.tsrx',
			);
			expect(diagnostics).toEqual([]);
			const submit = payload!.handlers.find(
				(handler) =>
					handler.id ===
					payload!.events.find((event) => event.event === 'submit')?.handler,
			)!.ops;
			expect(scriptCalls(submit)).toHaveLength(1);
			expect(submit[0]).toMatchObject({ op: 'assign', value: { script: 'fn:0' } });
		});
	});

	it('submits a form with no submit button from the return key only when it has one text field', async () => {
		const { payload } = await nativeView(`import { state } from '@markless/core';
export function Search() @{
	let sent = state('');
	<main>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'one'; }}>
			<input name="q" />
		</form>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'two'; }}>
			<input name="a" />
			<input name="b" />
		</form>
		<p>{sent}</p>
	</main>
}`);
		const enters = payload!.events.filter((event) => event.event === 'enter');
		expect(enters.map((event) => event.host)).toEqual(['h2']);
		expect(payload!.handlers.find((handler) => handler.id === enters[0]!.handler)!.ops).toEqual(
			[{ op: 'submit', form: 'h1', submitter: null }],
		);
	});

	it("settles a part's place in its family's roster and the roster's size from render order; a part in an @if arm is refused", async () => {
		const family = (
			stops: string,
		) => `import { computed, element, shared, state } from '@markless/core';
const track = shared(() => {
	const s = state({ current: 0 });
	const stopEls = element<HTMLLIElement[]>();
	return { ...s, stopEls };
}, { scope: 'subtree' });
function Stop({ name }: { readonly name: string }) @{
	const t = track();
	const mine = element<HTMLLIElement>();
	const at = computed(() => t.stopEls.indexOf(mine as HTMLLIElement));
	const count = computed(() => t.stopEls.length);
	<li el={[t.stopEls, mine]}>{\`\${name} \${at + 1} of \${count}\`}</li>
}
export function Route() @{
	const t = track();
	let more = state(false);
	<ol>${stops}</ol>
}`;
		const { payload, diagnostics } = await nativeView(
			family('<Stop name="a" /><Stop name="b" /><Stop name="c" />'),
		);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const texts = JSON.stringify(payload);
		for (const literal of [0, 1, 2, 3]) expect(texts).toContain(`{"literal":${literal}}`);
		const armed = await nativeView(family('<Stop name="a" />@if (more) {<Stop name="b" />}'));
		expect(armed.payload).toBeNull();
		expect(armed.diagnostics.map((d) => d.message).join('\n')).toContain(
			'a roster with a part inside an @if arm or @for row',
		);
	});

	it('builds a component whose body marks a prop used with `void`, which runs nothing; other render-time statements stay refused', async () => {
		const { payload, diagnostics } =
			await nativeView(`export function Banner({ path }: { readonly path: string }) @{
	void path;
	void 0;
	<p>Banner</p>
}`);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(payload).not.toBeNull();
		const called = await nativeView(`function log(text: string) { return text; }
export function Noisy() @{
	void log('x');
	<p>Noisy</p>
}`);
		expect(called.payload).toBeNull();
	});

	it('lowers an @if inside a @for row: the branch and its arms belong to the row, each row choosing its own arm', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Errands() @{
	let items = state([{ id: 'a', done: false }]);
	<ul>@for (const item of items; key item.id) { <li>@if (item.done) { <b>done</b> } @else { <i>open</i> }</li> }</ul>
}`);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const repeat = payload!.nodes.find((node) => node.kind === 'repeat')!;
		const branch = payload!.nodes.find((node) => node.kind === 'branch')!;
		expect(branch).toMatchObject({
			row: repeat.id,
			test: { member: { item: repeat.id }, property: 'done' },
		});
		expect(
			payload!.nodes.filter((node) => node.arm?.branch === branch.id).map((node) => node.row),
		).toEqual([repeat.id, repeat.id, repeat.id, repeat.id]);
	});

	it("takes a state's first value the build cannot know when the screen opens, as data or as JavaScript; in an @if arm, when the arm opens", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
const WORDS = ['pear', 'fig'];
function titled(word: string) { return word.charAt(0).toUpperCase() + word.slice(1); }
export function Seeds() @{
	let names = state(WORDS.map((word) => titled(word)));
	let first = state(names[0]);
	<p>{first} {names.join(', ')}</p>
}`);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const seeds = Object.fromEntries(payload!.cells.map((cell) => [cell.name, cell.seed]));
		expect(seeds['names']).toMatchObject({ script: expect.any(String) });
		expect(seeds['first']).toEqual({ member: { cell: 'state:names' }, property: '0' });
		const armed = await nativeView(`import { state } from '@markless/core';
function Shown({ start }: { readonly start: number }) @{
	let count = state(start * 2);
	<b>{count}</b>
}
export function Armed() @{
	let total = state(1);
	let open = state(false);
	<main>
		<button onClick={() => (open = !open)}>Open</button>
		@if (open) { <Shown start={total} /> }
	</main>
}`);
		expect(armed.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(armed.payload!.cells.find((cell) => cell.name === 'count')).toMatchObject({
			seed: { binary: '*' },
			arm: { branch: 'branch-site:0', index: 0 },
		});
	});

	it("lowers a number field of a form with its range and step, which the host checks with Chromium's messages", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Size() @{
	let sent = state('');
	<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get('size')); }}>
		<input type="number" name="size" min="14" max="40" step="0.5" />
		<input name="note" min="3" />
		<p>{sent}</p>
	</form>
}`);
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the <input> h2 in the <form> h0 has `min`, which the web checks before a submit and no native host checks yet',
		]);
		const { payload: ok } = await nativeView(`import { state } from '@markless/core';
export function Size() @{
	let sent = state('');
	<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get('size')); }}>
		<input type="number" name="size" min="14" max="40" step="0.5" />
		<p>{sent}</p>
	</form>
}`);
		expect(payload).toBeNull();
		expect(ok!.forms).toEqual([
			{ node: 'h0', fields: [{ node: 'h1', kind: 'number' }], submitters: [] },
		]);
		expect(ok!.numberMessages?.['en']?.underflow).toBe(
			'Value must be greater than or equal to {min}.',
		);
		expect(ok!.numberMessages?.['fa']?.decimal).toBe('٫');
	});

	it('lists the rows of a @for whose rows are a component through JavaScript when data cannot, from state too', async () => {
		const source = (list: string) => `import { state } from '@markless/core';
const NAV = [{ kind: 'section', title: 'Start' }, { kind: 'link', title: 'Blog' }];
const SECTIONS = NAV.flatMap((entry) => (entry.kind === 'section' ? [entry] : []));
function Row({ title }: { readonly title: string }) @{
	<li>{title}</li>
}
export function Nav() @{
	let more = state(1);
	const rows = (section: (typeof SECTIONS)[number]) => ({ title: section.title.toUpperCase() });
	<main>
		<ul>@for (const section of ${list}; key section.title) { <Row title={section.title} /> }</ul>
		<button onClick={() => more++}>{more}</button>
	</main>
}`;
		const fixed = await nativeView(source('SECTIONS.map(rows)'));
		expect(fixed.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(fixed.payload!.nodes.find((node) => node.kind === 'repeat')).toMatchObject({
			list: { script: expect.any(String) },
		});
		const following = await nativeView(source('SECTIONS.slice(0, more).map(rows)'));
		expect(following.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(following.payload!.nodes.find((node) => node.kind === 'repeat')).toMatchObject({
			list: { script: expect.any(String), bindings: { more: { cell: expect.any(String) } } },
		});
	});

	it("opens one of the app's pages from a plain <a href> as a <Link> does; other anchors keep no action", async () => {
		const routes = [
			{ pattern: '/about', params: [] },
			{ pattern: '/items/[id]', params: ['id'] },
		];
		const resolvePath = (path: string) =>
			path === '/about'
				? { pattern: '/about', params: {} }
				: path.startsWith('/items/')
					? { pattern: '/items/[id]', params: { id: path.slice('/items/'.length) } }
					: undefined;
		const { payload, diagnostics } = await nativeView(
			`export function Home() @{
	<main>
		<a href="/about">About</a>
		<a href="/items/7">Seven</a>
		<a href="/about#team">Team</a>
		<a href="https://example.com">Elsewhere</a>
		<a href="/about" onClick={(event) => event.preventDefault()}>Held</a>
	</main>
}`,
			{ routes, resolvePath } as never,
		);
		const built = await nativeView(
			`import { state } from '@markless/core';
export function Pick() @{
	let id = state('3');
	<main>
		<a href={\`/items/\${id}\`}>Open</a>
		<a href={\`https://example.com/\${id}\`}>Away</a>
	</main>
}`,
			{ routes, resolvePath } as never,
		);
		expect(built.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(
			built
				.payload!.handlers.filter((handler) => handler.id.endsWith('/link'))
				.map((handler) => handler.ops),
		).toEqual([
			[
				{
					op: 'navigate',
					route: '/items/[id]',
					params: { id: { template: [{ cell: 'state:id' }] } },
				},
			],
		]);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const navigations = payload!.events.flatMap((event) =>
			payload!.handlers
				.filter((handler) => handler.id === event.handler && handler.id.endsWith('/link'))
				.map((handler) => [event.host, handler.ops]),
		);
		expect(navigations).toEqual([
			['h1', [{ op: 'navigate', route: '/about', params: {} }]],
			['h2', [{ op: 'navigate', route: '/items/[id]', params: { id: '7' } }]],
		]);
	});

	it('marks the state of a component an @if arm shows with that arm, so it starts over each time the arm shows it', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function Counter() @{
	let n = state(0);
	<button onClick={() => n++}>{n}</button>
}
export function Page() @{
	let open = state(true);
	<main>
		<Counter />
		<button onClick={() => (open = !open)}>Toggle</button>
		@if (open) {
			let marks = state({ count: 0 });
			<>
				<Counter />
				<b>{marks.count}</b>
			</>
		}
	</main>
}`);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(
			Object.fromEntries(payload!.cells.map((cell) => [cell.id, cell.arm ?? null])),
		).toEqual({
			'state:open': null,
			'state:marks.count': { branch: 'branch-site:0', index: 0 },
			'component-edge:0/state:n': null,
			'component-edge:1/state:n': { branch: 'branch-site:0', index: 0 },
		});
	});

	it('draws a <fieldset> and its <legend>; a disabled one disables the controls inside it but those in its legend', async () => {
		const shown = await nativeView(`export function Group() @{
	<fieldset><legend>Who</legend><p>Ann</p></fieldset>
}`);
		expect(shown.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(
			shown
				.payload!.nodes.filter((node) => node.kind === 'element')
				.map((node) => node.element),
		).toEqual(['fieldset', 'legend', 'p']);
		const disabled = await nativeView(`export function Group() @{
	<fieldset disabled><legend><input name="kept" /></legend><input name="off" /></fieldset>
}`);
		expect(disabled.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const inputs = disabled.payload!.nodes.filter(
			(node) => node.kind === 'element' && node.element === 'input',
		);
		expect(
			inputs.map((node) => node.kind === 'element' && node.attributes?.['disabled']),
		).toEqual([undefined, '']);
	});

	it("lowers a <dialog>'s close handler, which the runtime raises after the dialog closes; refuses one on another element", async () => {
		const shown = await nativeView(`import { element, state } from '@markless/core';
export function Rename() @{
	const dialog = element<HTMLDialogElement>();
	let closes = state(0);
	<main>
		<dialog el={dialog} onClose={() => closes++}><button onClick={() => dialog?.close()}>Done</button></dialog>
		<p>{closes}</p>
	</main>
}`);
		expect(shown.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const dialog = shown.payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'dialog',
		)!;
		expect(
			shown
				.payload!.events.filter((event) => event.host === dialog.id)
				.map((event) => event.event),
		).toEqual(['close']);
		const other = await nativeView(`import { state } from '@markless/core';
export function Panel() @{
	let closes = state(0);
	<div onClose={() => closes++}>{closes}</div>
}`);
		expect(other.diagnostics.map((d) => d.message)).toContain(
			'a close handler on <div>; the web raises close only on a <dialog>',
		);
	});

	it('lowers the mouse events a tap fires, with the fields a MouseEvent has', async () => {
		const shown = await nativeView(`import { state } from '@markless/core';
export function Stand() @{
	let x = state(0);
	let over = state('');
	<main>
		<p onMousedown={(event) => (x = event.clientX)} onMouseenter={() => (over = 'in')} onMouseleave={() => (over = 'out')}>Apples</p>
		<p>{x} {over}</p>
	</main>
}`);
		expect(shown.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(shown.payload!.events.map((event) => event.event)).toEqual([
			'mousedown',
			'mouseenter',
			'mouseleave',
		]);
		const pointerOnly = await nativeView(`import { state } from '@markless/core';
export function Stand() @{
	let id = state(0);
	<p onMousedown={(event) => (id = event.pointerId)}>{id}</p>
}`);
		expect(pointerOnly.diagnostics.map((d) => d.message)).toContain(
			'the mousedown handler reads `event.pointerId`, which a touch on a phone does not have',
		);
		const prevented = await nativeView(`import { state } from '@markless/core';
export function Stand() @{
	let n = state(0);
	<p onPointerdown={(event) => { if (event.clientX > 5) event.preventDefault(); }} onMousedown={() => n++}>{n}</p>
}`);
		expect(prevented.diagnostics.map((d) => d.message)).toContain(
			'a pointerdown handler may call `preventDefault()`, which keeps back the mouse events this page listens for; a native build does not follow that yet',
		);
	});

	it('draws a custom element the app never defines as an inline container, as the browser renders an unknown element; not a reserved name', async () => {
		const custom = await nativeView(`export function Shell() @{
	<app-root><router-outlet></router-outlet><p>Feed</p></app-root>
}`);
		expect(custom.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(
			custom
				.payload!.nodes.filter((node) => node.kind === 'element')
				.map((node) => node.element),
		).toEqual(['app-root', 'router-outlet', 'p']);
		const unknown = await nativeView(`export function Old() @{
	<blink>Hi</blink>
}`);
		expect(unknown.diagnostics.map((d) => d.message)).toContain(
			'the <blink> element has no native view yet',
		);
	});

	it('lowers a password field as a text field of its form: its text is sent, and required and maxlength are checked', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Login() @{
	let sent = state('');
	<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get('secret')); }}>
		<input type="password" name="secret" required maxlength="8" />
		<p>{sent}</p>
	</form>
}`);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		expect(payload!.forms).toEqual([
			{ node: 'h0', fields: [{ node: 'h1', kind: 'text' }], submitters: [] },
		]);
		expect(payload!.tooLong).toBeDefined();
		expect(
			payload!.events.some((event) => event.host === 'h1' && event.event === 'enter'),
		).toBe(true);
	});

	it('lowers fields and submit buttons in an @if arm of their form; a type="button" button is no part of it, in an arm or a row', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Order() @{
	let gift = state(false);
	let sent = state('');
	let tags = state(['a']);
	<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get('note')); }}>
		<input name="name" />
		<button>Send</button>
		@if (gift) {
			<>
				<input name="note" />
				<button>Send gift</button>
			</>
		} @else {
			<button type="button" onClick={() => (gift = true)}>Add a note</button>
		}
		@for (const tag of tags; key tag) { <button type="button">{tag}</button> }
		<p>{sent}</p>
	</form>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.forms).toEqual([
			{
				node: 'h0',
				fields: [
					{ node: 'h1', kind: 'text' },
					{ node: 'h3', kind: 'text' },
				],
				submitters: ['h2', 'h4'],
			},
		]);
		const submits = payload!.handlers.filter((handler) =>
			handler.ops.some((op) => op.op === 'submit'),
		);
		expect(submits.flatMap((handler) => handler.ops)).toContainEqual({
			op: 'submit',
			form: 'h0',
			submitter: 'h4',
		});
	});

	it('refuses an @if arm that decides which button the return key presses, or whether it submits', async () => {
		const { diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Forms() @{
	let busy = state(false);
	let more = state(false);
	let rows = state(['a']);
	let sent = state('');
	<main>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'one'; }}>
			<input name="q" />
			@if (busy) { <button disabled>Saving</button> } @else { <button>Save</button> }
		</form>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'two'; }}>
			<input name="a" />
			@if (more) { <input name="b" /> }
		</form>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'three'; }}>
			@for (const row of rows; key row) { <input name={row} /> }
			<button>Send</button>
		</form>
		<p>{sent}</p>
	</main>
}`);
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the first submit button of the <form> h1 sits in an @if arm, so which button the return key presses follows what shows; a native build presses one it knows when it builds',
			'the <form> h5 has text fields in an @if arm and no submit button, so whether the return key submits it follows how many show; a native build decides that when it builds',
			'the <input> h9 in the <form> h8 sits in a @for row of its form, which a native build does not submit yet',
		]);
	});

	it('names a form the web would send to its action, and fields and calls no native host checks', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Forms() @{
	let sent = state('');
	<main>
		<form action="/api/join" method="post">
			<input name="email" />
			<button>Join</button>
		</form>
		<form onSubmit={(event) => { if (sent === '') return; event.preventDefault(); }}>
			<button>Send</button>
		</form>
		<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget, event.submitter).get('x')); }}>
			<input type="email" name="x" />
			<input name="code" pattern="[0-9]+" />
			<input type="radio" name={sent} />
			<button type="reset">Clear</button>
			<button formaction="/elsewhere">Go</button>
		</form>
	</main>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the submit handler reads `event.submitter`, which a submit on a phone does not have',
			'the <form> h1 has no onSubmit handler: the web sends it to its action and loads the answer (or sends a POST to an API route in place), and a phone app has no server or page to load',
			'the submit handler on the <form> h4 does not call `event.preventDefault()` on every path before it awaits or returns: the web then sends the form to its action and loads a new page, which a phone app has no server or page for',
			'the <input> h8 in the <form> h6 has `pattern`, which the web checks before a submit and no native host checks yet',
			'the <input> h9 in the <form> h6 binds the `name` of a radio button, which a native build reads only as written',
			'the <button> h10 in the <form> h6 is a reset button, which a native build has no lowering for yet',
			'the <button> h11 in the <form> h6 has `formaction`, which says where the web sends the form; a phone app has no server to send it to',
		]);
	});

	it('refuses an input type no phone draws by name outside a form too, instead of drawing it as a text field, and draws a password field', async () => {
		const { payload, diagnostics } = await nativeView(`export function Profile() @{
	<main>
		<input type="week" aria-label="Photo" />
		<input type="DATE" aria-label="Day" />
		<input type="password" aria-label="Secret" />
		<input type="search" aria-label="Find" />
		<input type="checkbox" aria-label="News" />
	</main>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the <input type="week"> h1, which no native host draws or checks yet',
			'the <input type="date"> h2, which no native host draws or checks yet',
		]);
	});

	it('draws a file input, and runs its change handler as JavaScript, which holds the chosen files', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Upload() @{
	let shown = state('none');
	const field = element<HTMLInputElement>();
	<main>
		<input el={field} type="file" multiple onChange={() => { if (field) shown = String(field.files?.length); }} />
		<p>{shown}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.events).toEqual([
			{ host: 'h1', event: 'input', handler: 'handler:event:0' },
		]);
		expect(payload!.handlers[0]!.ops.map((op) => op.op)).toEqual(['script']);
	});

	it('refuses a file input in a form whose submit handler is data, as only JavaScript reads the files the web sends', async () => {
		const { payload, diagnostics } = await nativeView(`export function Send() @{
	<form onSubmit={(event) => event.preventDefault()}>
		<input type="file" name="photo" aria-label="Photo" />
		<button type="submit">Send</button>
	</form>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the <input> h1 in the <form> h0 sends its chosen files with the form, which a native form sends only from a submit handler that runs as JavaScript',
		]);
	});

	it("lowers an email field as a text field, and carries Chromium's email messages only for a form that has one", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Join() @{
	let sent = state('');
	<main>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'sent'; }}>
			<input type="email" name="email" aria-label="Email" />
			<button>Join</button>
		</form>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'other'; }}>
			<input name="name" aria-label="Name" />
		</form>
		<p>{sent}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.forms?.map((form) => form.fields)).toEqual([
			[{ node: 'h2', kind: 'text' }],
			[{ node: 'h5', kind: 'text' }],
		]);
		expect(payload?.typeMismatch?.en?.noAt).toBe(
			"Please include an '@' in the email address. '{value}' is missing an '@'.",
		);
		const plain = await nativeView(`export function Name() @{
	<form onSubmit={(event) => event.preventDefault()}><input name="name" aria-label="Name" /></form>
}`);
		expect(plain.payload?.typeMismatch).toBeUndefined();
	});

	it('lowers a submit input as the button its value labels, and refuses one with no value or a bound one by name', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Join() @{
	let sent = state('');
	<main>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'sent'; }}>
			<input name="name" aria-label="Name" />
			<input type="submit" value="Join" />
		</form>
		<p>{sent}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.nodes.filter((node) => node.id.startsWith('h3'))).toEqual([
			{
				kind: 'element',
				id: 'h3',
				element: 'button',
				parent: 'h1',
				attributes: { type: 'submit' },
			},
			{ kind: 'text', id: 'h3:text0', parent: 'h3', parts: [{ text: 'Join' }] },
		]);
		expect(payload?.forms?.[0]?.submitters).toEqual(['h3']);
		const refused = await nativeView(`import { state } from '@markless/core';
export function Join() @{
	let label = state('Join');
	<form onSubmit={(event) => event.preventDefault()}>
		<input type="submit" />
		<input type="submit" value={label} />
	</form>
}`);
		expect(refused.diagnostics.map((d) => d.message)).toEqual([
			'the <input type="submit"> h1 has no `value`: the web labels it with the browser\'s own word for Submit, in the browser\'s language',
			'the <input type="submit"> h2 binds its `value`, its label, which a native build reads only as written',
		]);
	});

	it("keeps a text field's maxlength, written or bound, and carries Chromium's too-long messages only for a form that has one", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Codes() @{
	let limit = state(4);
	let sent = state('');
	<main>
		<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get('pin')); }}>
			<input name="name" maxlength="20" />
			<input name="pin" maxlength={limit} />
			<button>Send</button>
		</form>
		<p>{sent}</p>
	</main>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.nodes.find((node) => node.id === 'h2')).toMatchObject({
			attributes: { name: 'name', maxlength: '20' },
		});
		expect(payload!.tooLong?.['en']).toEqual({
			text: 'Please shorten this text to {max} characters or less (you are currently using {length} characters).',
		});
		expect(payload!.tooLong?.['fa']?.digits).toBe('۰۱۲۳۴۵۶۷۸۹');
		const plain = await nativeView(`export function Plain() @{
	<form onSubmit={(event) => event.preventDefault()}>
		<input name="name" />
		<button>Send</button>
	</form>
}`);
		expect(plain.payload!.valueMissing).toBeDefined();
		expect(plain.payload!.tooLong).toBeUndefined();
	});

	it('lowers an await of a timer promise to an after op that captures what the rest reads, with try, catch and finally', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function later(name: string, wait: number) {
	return new Promise<string>((resolve, reject) => {
		setTimeout(() => {
			if (name === '') reject(new Error('No name'));
			else resolve(\`Kept \${name}\`);
		}, wait);
	});
}
export function Save() @{
	let status = state('Idle');
	let runs = state(0);
	<form
		onSubmit={async (event) => {
			event.preventDefault();
			const who = String(new FormData(event.currentTarget).get('who'));
			status = 'Saving';
			try {
				const kept = await later(who, 100);
				status = kept;
			} catch (error) {
				status = (error as Error).message;
			} finally {
				runs++;
			}
		}}
	>
		<input name="who" />
		<p>{status} {runs}</p>
	</form>
}`);
		expect(diagnostics).toEqual([]);
		const submit = payload!.handlers.find((handler) => handler.id === 'handler:event:0')!.ops;
		const who = 'handler:event:0/await:0';
		const runs = {
			op: 'assign',
			cell: 'state:runs',
			value: {
				binary: '+',
				left: { unary: '+', value: { cell: 'state:runs' } },
				right: { literal: 1 },
			},
		};
		expect(submit[0]).toEqual({
			op: 'assign',
			cell: 'state:status',
			value: { literal: 'Saving' },
		});
		expect(submit[1]).toMatchObject({
			op: 'after',
			ms: { literal: 100 },
			ops: [
				{
					op: 'if',
					test: { binary: '===', left: { local: who }, right: { literal: '' } },
					whenTrue: [
						{
							op: 'assign',
							cell: 'state:status',
							value: { call: 'String', arguments: [{ literal: 'No name' }] },
						},
						runs,
					],
					whenFalse: [
						{
							op: 'assign',
							cell: 'state:status',
							value: { template: ['Kept ', { local: who }, ''] },
						},
						runs,
					],
				},
			],
		});
		const after = submit[1] as Extract<(typeof submit)[number], { op: 'after' }>;
		expect(after.capture.map(([name]) => name)).toEqual([who]);
		expect(after.capture[0]![1]).toMatchObject({ call: 'String' });
		expect(submit).toHaveLength(2);
	});

	it('settles a promise whose executor hands its own resolve or reject to setTimeout, after the delay', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Waits() @{
	let status = state('Idle');
	<main>
		<form
			onSubmit={async (event) => {
				event.preventDefault();
				status = 'Saving';
				await new Promise((done) => setTimeout(done));
				status = 'Saved';
			}}
		>
			<button>Save</button>
		</form>
		<form
			onSubmit={async (event) => {
				event.preventDefault();
				try {
					await new Promise<void>((finish, fail) => {
						setTimeout(fail, 40);
					});
					status = 'kept';
				} catch {
					status = 'failed';
				}
			}}
		>
			<button>Fail</button>
		</form>
		<p>{status}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const handler = (id: string) => payload!.handlers.find((entry) => entry.id === id)!.ops;
		expect(handler('handler:event:0')).toEqual([
			{ op: 'assign', cell: 'state:status', value: { literal: 'Saving' } },
			{
				op: 'after',
				ms: { literal: 0 },
				capture: [],
				ops: [{ op: 'assign', cell: 'state:status', value: { literal: 'Saved' } }],
			},
		]);
		expect(handler('handler:event:1')).toMatchObject([
			{
				op: 'after',
				ms: { literal: 40 },
				ops: [{ op: 'assign', cell: 'state:status', value: { literal: 'failed' } }],
			},
		]);
	});

	it('names an await that cannot be lowered: inside an if, in an expression, or failing outside a catch, when handlers are data only', async () => {
		const source = `import { state } from '@markless/core';
function later(wait: number) {
	return new Promise<string>((resolve, reject) => {
		setTimeout(() => reject(new Error('late')), wait);
	});
}
export function Waits() @{
	let status = state('');
	<main>
		<form onSubmit={async (event) => { event.preventDefault(); if (status === '') { status = await later(1); } }}><button>A</button></form>
		<form onSubmit={async (event) => { event.preventDefault(); status = 'x' + (await later(1)); }}><button>B</button></form>
		<form onSubmit={async (event) => { event.preventDefault(); status = await later(1); }}><button>C</button></form>
	</main>
}`;
		const { payload, diagnostics } = await nativeView(source, dataOnly);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the submit handler awaits inside an `if`, a loop or a called function; a native build awaits only at the top of a handler or of its `try`',
			'the submit handler awaits inside an expression; a native build awaits only the whole value of a statement',
			'the submit handler awaits a promise that can fail outside a `try` with a `catch`; on the web the failure shows in the nearest @catch, which a native build has no lowering for yet',
		]);
		const scripted = await nativeView(source);
		expect(scripted.diagnostics).toEqual([]);
		expect(
			scripted.payload!.handlers.flatMap((handler) =>
				handler.ops.filter((op) => op.op === 'script'),
			),
		).toHaveLength(3);
	});

	it('ticks a checkbox or radio button before its click, input and change handlers, and reads its checkedness', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Ticks() @{
	let note = state('');
	<main>
		<input type="checkbox" onClick={() => (note = 'click')} onChange={(event) => (note = \`\${note} \${String(event.currentTarget.checked)} \${event.currentTarget.value}\`)} />
		<input type="radio" name="size" value="S" onInput={() => (note = 'S')} />
		<p>{note}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const ops = (host: string) =>
			payload!.handlers.find(
				(handler) =>
					handler.id === payload!.events.find((event) => event.host === host)?.handler,
			)!.ops;
		expect(payload!.events.map((event) => [event.host, event.event])).toEqual([
			['h1', 'activate'],
			['h2', 'activate'],
		]);
		const click = { op: 'assign', cell: 'state:note', value: { literal: 'click' } };
		expect(ops('h1')).toEqual([
			{ op: 'tick', node: 'h1' },
			click,
			{
				op: 'assign',
				cell: 'state:note',
				value: {
					template: [
						'',
						{ cell: 'state:note' },
						' ',
						{ call: 'String', arguments: [{ checked: 'h1' }] },
						' ',
						{ logical: '??', left: { literal: null }, right: { literal: 'on' } },
						'',
					],
				},
			},
		]);
		// A radio button already checked is not ticked again, and its input and change handlers do not run.
		expect(ops('h2')).toEqual([
			{
				op: 'if',
				test: { checked: 'h2' },
				whenTrue: [],
				whenFalse: [
					{ op: 'tick', node: 'h2' },
					{ op: 'assign', cell: 'state:note', value: { literal: 'S' } },
				],
			},
		]);
	});
	it("runs a submit handler that cancels first as JavaScript, with its form for FormData and its parent's function prop", async () => {
		const form = (handler: string) => `import { state } from '@markless/core';
function stamp(title: string): string {
	return JSON.stringify({ title, at: (35).toString(36) });
}
function Editor({ onSave }: { readonly onSave: (title: string) => void }) @{
	<form onSubmit={${handler}}>
		<input name="title" />
		<button type="submit">Save</button>
	</form>
}
export function App() @{
	let saved = state('none');
	<main>
		<Editor onSave={(title) => { saved = stamp(title); }} />
		<p>{saved}</p>
	</main>
}`;
		const cancels = await nativeView(
			form(`(event) => {
			event.preventDefault();
			onSave(JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))));
		}`),
		);
		expect(cancels.diagnostics).toEqual([]);
		expect(cancels.payload?.handlers[0]?.ops).toEqual([
			{
				op: 'script',
				fn: 'fn:0',
				type: 'submit',
				bindings: {
					onSave: { callback: 'fn:1' },
					'onSave.saved': { cell: 'state:saved' },
					'submitted form': { value: { formData: 'component-edge:0/h0' } },
				},
			},
		]);
		expect(cancels.payload?.script?.source).toContain('__s.onSave(');

		const late = await nativeView(
			form(`(event) => {
			const data = new FormData(event.currentTarget);
			if (data.has('title')) event.preventDefault();
			onSave(JSON.stringify(Object.fromEntries(data)));
		}`),
		);
		expect(late.payload).toBeNull();
		expect(late.diagnostics.map((d) => d.message)).toContain(
			'the submit handler runs as JavaScript only when it calls `event.preventDefault()` first, outside any branch, as the web then never sends the form',
		);

		const awaited = await nativeView(
			form(`async (event) => {
			event.preventDefault();
			await Promise.resolve();
			onSave(String(new FormData(event.currentTarget).get('title')));
		}`),
		);
		expect(awaited.diagnostics).toEqual([]);
		expect(awaited.payload?.handlers[0]?.ops).toMatchObject([{ op: 'script', type: 'submit' }]);

		const empty = await nativeView(`import { state } from '@markless/core';
export function App() @{
	let size = state(0);
	<button onClick={() => (size = [...new FormData()].length + JSON.stringify(size).length)}>{size}</button>
}`);
		expect(empty.diagnostics).toEqual([]);

		const elsewhere = await nativeView(`import { state } from '@markless/core';
export function App() @{
	let size = state(0);
	<button onClick={(event) => (size = [...new FormData(event.currentTarget as HTMLFormElement)].length + JSON.stringify(size).length)}>{size}</button>
}`);
		expect(elsewhere.diagnostics.map((d) => d.message)).toContain(
			'the click handler uses `FormData`: an HTML form, which a phone does not have',
		);
	});
	it('binds a typed callback parameter by its name, as data', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function Pick({ onPick }: { readonly onPick: (value: string) => void }) @{
	<button onClick={() => onPick('tea')}>Pick</button>
}
export function App() @{
	let chosen = state('');
	<main>
		<Pick onPick={(value: string) => (chosen = value)} />
		<p>{chosen}</p>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload?.handlers[0]?.ops).toEqual([
			{ op: 'assign', cell: 'state:chosen', value: { literal: 'tea' } },
		]);
	});
});

describe('the element vocabulary', () => {
	const source = (markup: string) => `import { state } from '@markless/core';
export function Page() @{
	let n = state(1);
	<main>
${markup}
		<button onClick={() => n++}>Add</button>
	</main>
}`;
	const lineOf = (text: string, offset: number) => text.slice(0, offset).split('\n').length;

	it('gives phrase elements a flow inside their paragraph and blocks their default look', async () => {
		const { payload, diagnostics } = await nativeView(
			source(`		<p>Run <code>{n}</code><br /><kbd>K</kbd></p>
		<pre>{'a\\n  b'}</pre>
		<abbr title="x">X</abbr>`),
		);
		expect(diagnostics).toEqual([]);
		const styles = payload!.nodes.flatMap((node) =>
			node.kind === 'element' ? [[node.element, node.defaultStyle]] : [],
		);
		expect(styles).toEqual([
			['main', undefined],
			['p', undefined],
			['code', { flow: 'inline', monospace: true, size: 0.8125 }],
			['br', { flow: 'break' }],
			['kbd', { flow: 'inline', monospace: true, size: 0.8125 }],
			['pre', { monospace: true, size: 0.8125, preformatted: true }],
			['abbr', { flow: 'inline', line: 'underline' }],
			['button', undefined],
		]);
	});

	it('keeps a phrase element out of the text flow when it needs a view of its own', async () => {
		const { payload } = await nativeView(
			source(
				`		<p><span onClick={() => n++}>tap</span> <em hidden>gone</em> <strong><div>block</div></strong> <b>kept</b></p>`,
			),
		);
		const flows = Object.fromEntries(
			payload!.nodes.flatMap((node) =>
				node.kind === 'element' ? [[node.element, node.defaultStyle?.flow ?? null]] : [],
			),
		);
		expect(flows).toMatchObject({ span: null, em: null, strong: null, b: 'inline' });
	});

	it('shows nothing for metadata, hints, data scripts, templates and noscript, as the web does', async () => {
		const { payload, diagnostics } = await nativeView(
			source(`		<meta name="description" content="d" />
		<link rel="preload" as="image" href="/a.png" />
		<script type="application/ld+json">{'{}'}</script>
		<template><p>inert</p></template>
		<noscript><p>no script</p></noscript>`),
		);
		expect(diagnostics).toEqual([]);
		expect(
			payload!.nodes.flatMap((node) => (node.kind === 'element' ? [node.element] : [])),
		).toEqual(['main', 'button']);
	});

	it('refuses scripts, loaded stylesheets and unknown elements with their own code and place', async () => {
		const text = source(`		<script>{'run()'}</script>
		<link rel="stylesheet" href="/site.css" />
		<marquee>old</marquee>`);
		const { payload, diagnostics } = await nativeView(text);
		expect(payload).toBeNull();
		expect(
			diagnostics.map((d) => [
				d.code,
				d.message,
				d.primarySpan && lineOf(text, d.primarySpan.start),
			]),
		).toEqual([
			[
				'MARKLESS_NATIVE_SCRIPT',
				'a <script> runs code in the browser, and a native app has no browser to run it',
				5,
			],
			[
				'MARKLESS_NATIVE_STYLESHEET',
				'<link rel="stylesheet" href="/site.css"> loads styles while the page runs',
				6,
			],
			['MARKLESS_NATIVE_ELEMENT', 'the <marquee> element has no native view yet', 7],
		]);
		expect(diagnostics.every((d) => d.primarySpan?.filename === 'src/App.tsrx')).toBe(true);
	});

	it("takes the page's first <title> as the screen's title and shows no <title> in the page", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function Layout({ children }) @{
	<div><title>From the layout</title>{children}</div>
}
export function Page() @{
	let n = state(1);
	<Layout><title>Second</title><p>Body</p><button onClick={() => n++}>Add</button></Layout>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.title).toEqual([{ text: 'From the layout' }]);
		expect(
			payload!.nodes.some((node) => node.kind === 'element' && node.element === 'title'),
		).toBe(false);
	});

	it('shows text written at the top of a page, outside any element', async () => {
		const { payload, diagnostics } = await nativeView(`export function Page() @{
	<>{'Only text'}</>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.nodes).toEqual([
			{ kind: 'text', id: 'text0', parent: null, parts: [{ text: 'Only text' }] },
		]);
	});
});

it('lists the values a row field can take when an async value builds its rows from literals chosen by conditions', async () => {
	const { payload, diagnostics } =
		await nativeView(`import { computed, state } from '@markless/core';
type Row = { readonly id: string; readonly title: string; readonly tone: string };
function taskRows(done: number): Row[] {
	return ['Milk', 'Bread'].filter(Boolean).map((title, index) => {
		const id = 't' + index;
		return { id, title, tone: index < done ? 'done' : ' ' };
	});
}
async function loadTasks(done: number): Promise<{ readonly rows: Row[] }> {
	return { rows: taskRows(done) };
}
export function Tasks() @{
	let done = state(1);
	const tasks = computed(async () => loadTasks(done));
	<main>
		@try {
			<ul>
				@for (const row of tasks.rows; key row.id) {
					<li class={row.tone}>{row.title}</li>
				}
			</ul>
		} @pending {
			<p>Loading</p>
		}
		<button onClick={() => done++}>Finish one</button>
	</main>
}`);
	expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	const repeat = payload!.nodes.find((node) => node.kind === 'repeat');
	expect(repeat).toMatchObject({ itemValues: { tone: ['done', ' '] } });
	expect(repeat && 'itemValues' in repeat ? Object.keys(repeat.itemValues!) : []).toEqual([
		'tone',
	]);
});

it('lists a row field a computed builds from literals chosen by conditions', async () => {
	const { payload, diagnostics } =
		await nativeView(`import { computed, state } from '@markless/core';
function rowsOf(done: number) {
	return ['Milk', 'Bread'].map((title, index) => ({ id: 't' + index, title, tone: index < done ? 'done' : 'open' }));
}
export function Tasks() @{
	let done = state(1);
	const tasks = computed(() => ({ rows: rowsOf(done) }));
	<main>
		<ul>
			@for (const row of tasks.rows; key row.id) {
				<li class={row.tone}>{row.title}</li>
			}
		</ul>
		<button onClick={() => done++}>Finish one</button>
	</main>
}`);
	expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	expect(payload!.nodes.find((node) => node.kind === 'repeat')).toMatchObject({
		itemValues: { tone: ['done', 'open'] },
	});
});

it('lowers a @try with no @catch: its error shows nothing, and the rest of the page stays, as the web renders it', async () => {
	const { payload, diagnostics } = await nativeView(`import { computed } from '@markless/core';
async function load(): Promise<string> { throw new Error('down'); }
export function Account() @{
	const account = computed(async () => load());
	<main>
		<h1>Account</h1>
		@try {
			<p>{account}</p>
		} @pending {
			<p>Loading</p>
		}
	</main>
}`);
	expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	const branch = payload!.nodes.find((node) => node.kind === 'branch')!;
	expect(branch).toMatchObject({ kind: 'branch', arms: 3 });
	expect(
		payload!.nodes.some((node) => node.kind === 'branch' && node.id.endsWith(':caught')),
	).toBe(false);
	expect(payload!.nodes.some((node) => 'arm' in node && node.arm?.index === 2)).toBe(false);
});

it('runs a class a helper computes as JavaScript, keeping the style scope around it', async () => {
	const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function cn(...parts: Array<string | false>): string { return parts.filter(Boolean).join(' '); }
export function Note() @{
	const shown = state({ loud: false });
	<main>
		<style>.note { color: red; }</style>
		<p class={cn('note', shown.loud && 'loud')}>A</p>
	</main>
}`);
	expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	const note = payload!.nodes.find((node) => node.kind === 'element' && node.element === 'p');
	if (note?.kind !== 'element') throw new Error('no p');
	expect(note.bindings).toMatchObject([
		{ attribute: 'class', value: { if: { script: expect.any(String) } } },
	]);
});

it('reads a default import of an asset as the URL the build gives it, in markup and in phone JavaScript', async () => {
	const asked: string[] = [];
	const { payload, diagnostics } = await nativeView(
		`import logo from './logo.png';
export function Header() @{
	<main>
		<img src={logo} alt="Logo" />
		<button onClick={() => console.log(logo)}>Log</button>
	</main>
}`,
		{
			assetImport: (specifier) => (
				asked.push(specifier),
				`/@markless-asset/${specifier.slice(2)}`
			),
		},
	);
	expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
	expect(asked).toContain('./logo.png');
	const img = payload!.nodes.find((node) => node.kind === 'element' && node.element === 'img');
	if (img?.kind !== 'element') throw new Error('no img');
	expect(img.bindings).toEqual([
		{ attribute: 'src', value: { literal: '/@markless-asset/logo.png' } },
	]);
	expect(payload!.script?.source).toContain('{ "default": "/@markless-asset/logo.png" }');
});

describe('linked stylesheets', () => {
	const source = `export function Page() @{
	<main>
		<link rel="stylesheet" href="/static/site.css" />
		<p>Hi</p>
	</main>
}`;

	it('reads a <link rel="stylesheet"> the build can read, as the browser loads it, and refuses one it cannot', async () => {
		const asked: string[] = [];
		const read = await nativeView(source, {
			linkStylesheet: (href) => (asked.push(href), true),
		});
		expect(read.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual(
			[],
		);
		expect(asked).toEqual(['/static/site.css']);
		expect(
			read.payload!.nodes.some((node) => node.kind === 'element' && node.element === 'link'),
		).toBe(false);
		const unread = await nativeView(source, { linkStylesheet: () => false });
		expect(unread.diagnostics.map((diagnostic) => diagnostic.message)).toContain(
			'<link rel="stylesheet" href="/static/site.css"> loads styles while the page runs',
		);
	});
});

describe('class bindings', () => {
	it('keeps the style scope class around a class that follows state, as the web writes it', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Notes() @{
	const shown = state({ loud: false, tone: '' });
	<main>
		<style>.note { color: red; }</style>
		<p class={\`note \${shown.loud ? 'loud' : 'quiet'}\`}>A</p>
		<p class={shown.tone}>B</p>
	</main>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const [first, second] = payload!.nodes.filter(
			(node) => node.kind === 'element' && node.element === 'p',
		);
		if (first?.kind !== 'element' || second?.kind !== 'element')
			throw new Error('not elements');
		const scope = /mk-[a-z0-9]+/.exec(JSON.stringify(first.bindings))![0];
		expect(first.bindings).toEqual([
			{
				attribute: 'class',
				value: {
					if: expect.anything(),
					whenTrue: { template: [expect.anything(), ` ${scope}`] },
					whenFalse: { literal: scope },
				},
			},
		]);
		expect(second.bindings).toMatchObject([
			{ attribute: 'class', value: { whenFalse: { literal: scope } } },
		]);
	});
});

describe('classes in phone JavaScript', () => {
	const source = (head: string) => `import { state } from '@markless/core';
${head}
	bits = [] as number[];
	constructor(first: number) { this.bits.push(first); }
	add(bit: number) { this.bits.push(bit); return this; }
	static of(first: number) { return new Bits(first); }
}
function count(): number { return Bits.of(1).add(0).add(1).bits.length; }
export function App() @{
	const shown = state({ n: 0 });
	<button onClick={() => (shown.n = count())}>{shown.n}</button>
}`;

	it('lowers a plain class to a constructor function, as Hermes runs no class syntax', async () => {
		const { payload, diagnostics } = await nativeView(source('class Bits {'));
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const code = payload!.script!.source;
		expect(code).not.toMatch(/\bclass\s+Bits/);
		expect(code).toContain(
			'Object.defineProperty(Bits.prototype, "add", { value: function(bit) {\n  this.bits.push(bit);\n  return this;\n }, writable: true, enumerable: false, configurable: true });',
		);
		expect(code).toContain(
			'Object.defineProperty(this, "bits", { value: [], writable: true, enumerable: true, configurable: true });',
		);
		expect(code).toContain(
			'if (!new.target) throw new TypeError("Class constructor Bits cannot be invoked without \'new\'");',
		);
	});

	it("lowers a class's getters and setters to definitions on its prototype and on itself", async () => {
		const { payload, diagnostics } = await nativeView(
			source(
				'class Bits {\n\tget size() { return this.bits.length; }\n\tset size(n: number) { this.bits.length = n; }\n\tstatic get kind() { return 1; }',
			),
		);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const code = payload!.script!.source;
		expect(code).not.toMatch(/\bclass\s+Bits/);
		expect(code).toContain(
			'Object.defineProperty(Bits.prototype, "size", { get: function() {\n  return this.bits.length;\n }, enumerable: false, configurable: true });\n Object.defineProperty(Bits.prototype, "size", { set: function(n) {\n  this.bits.length = n;\n }, enumerable: false, configurable: true });\n Object.defineProperty(Bits, "kind", { get: function() {',
		);
	});

	it('lowers a getter with a computed name, its key evaluated once', async () => {
		const { payload, diagnostics } = await nativeView(
			source("class Bits {\n\tget ['size']() { return this.bits.length; }"),
		);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const code = payload!.script!.source;
		expect(code).toContain("var __key0 = 'size';");
		expect(code).toContain('Object.defineProperty(Bits.prototype, __key0, { get: function() {');
	});

	it('lowers a class that extends another, constructing through the parent with new.target', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
class Base {}
class Bits extends Base {
	bits = [] as number[];
	constructor(first: number) { super(); this.bits.push(first); }
}
function count(): number { return new Bits(1).bits.length; }
export function App() @{
	const shown = state({ n: 0 });
	<button onClick={() => (shown.n = count())}>{shown.n}</button>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const code = payload!.script!.source;
		expect(code).not.toMatch(/\bclass\s+Bits/);
		expect(code).toContain(
			'__self = Reflect.construct(__base, [], new.target), Object.defineProperty(__self, "bits", { value: [], writable: true, enumerable: true, configurable: true }), __self;',
		);
		expect(code).toContain('__self.bits.push(first);');
		expect(code).toContain('Object.setPrototypeOf(Bits.prototype, __base.prototype);');
		expect(code).toContain('Object.setPrototypeOf(Bits, __base);');
	});

	it('refuses a class form it does not lower, naming why', async () => {
		const { diagnostics } = await nativeView(
			source('class Bits {\n\t#hidden() { return 1; }'),
		);
		expect(diagnostics.map((diagnostic) => diagnostic.message).join('\n')).toContain(
			'a private method or accessor, which the Android build cannot lower to the functions Hermes runs',
		);
	});
});

describe('inline svg', () => {
	const live = `import { state } from '@markless/core';
function Mark({ d, ...rest }: { d: string; fill?: string }) @{
	<path {...rest} d={d} />
}
export function Code() @{
	const code = state({ d: 'M0 0h1v1h-1z', box: '0 0 1 1' });
	<main>
		<svg viewBox={code.box} width="10" height="10" fill="red">
			<Mark d={code.d} fill="currentColor" />
		</svg>
		<button onClick={() => { code.d = 'M0 0h2v2h-2z'; code.box = '0 0 2 2'; }}>Grow</button>
	</main>
}`;

	it("draws a component's path inside an svg while the app runs: paint read at build time, outline and viewBox from the engine", async () => {
		const { payload, diagnostics } = await nativeView(live);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const svg = payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'svg',
		)!;
		const path = payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'path',
		)!;
		if (svg.kind !== 'element' || path.kind !== 'element') throw new Error('not elements');
		expect(svg.drawing).toMatchObject({ viewBox: null, width: 10, height: 10, shapes: [] });
		expect(svg.bindings).toMatchObject([
			{ attribute: 'viewBox', value: { script: expect.any(String) } },
		]);
		expect(path.parent).toBe(svg.id);
		expect(path.shape).toEqual({
			path: [],
			fill: 'currentColor',
			fillRule: 'nonzero',
			stroke: null,
			width: 1,
			cap: 'butt',
			join: 'miter',
			miterLimit: 4,
		});
		expect(path.bindings).toMatchObject([
			{ attribute: 'd', value: { script: expect.any(String) } },
		]);
		expect(path.attributes?.d).toBeUndefined();
		expect(nativeScriptText(payload!.script!)).toContain('var __svgPath');
	});

	it('refuses a paint that follows state on a shape drawn while the app runs, and a shape after one', async () => {
		const { diagnostics } = await nativeView(
			live
				.replace('<path {...rest} d={d} />', '<path {...rest} d={d} stroke={d} />')
				.replace('</svg>', '<rect width="1" height="1" /></svg>'),
		);
		expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual(
			expect.arrayContaining([
				'a shape after a component or `{children}` inside an <svg>, which a native drawing would paint under them',
				'`stroke` on <path> follows state; a native drawing is compiled when the app is built',
			]),
		);
	});

	it('draws a <path> written in the svg whose d follows state while the app runs, over the shapes before it; refuses a shape after it', async () => {
		const source = (after: string) => `import { state } from '@markless/core';
export function Mark() @{
	let turned = state(false);
	<main>
		<svg viewBox="0 0 16 16"><rect width="16" height="16" fill="#eee" /><path d={turned ? 'M0 0H16V16Z' : 'M0 0H16L0 16Z'} fill="#264653" />${after}</svg>
		<button onClick={() => (turned = !turned)}>Turn</button>
	</main>
}`;
		const { payload, diagnostics } = await nativeView(source(''));
		expect(diagnostics).toEqual([]);
		const svg = payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'svg',
		);
		const path = payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'path',
		);
		expect(svg?.kind === 'element' ? svg.drawing?.shapes : undefined).toHaveLength(1);
		expect(path).toMatchObject({
			parent: svg!.id,
			shape: { path: [], fill: { r: 38, g: 70, b: 83, alpha: 255 } },
		});
		expect(
			path?.kind === 'element'
				? path.bindings.map((binding) => 'attribute' in binding && binding.attribute)
				: [],
		).toEqual(['d']);
		expect(
			(await nativeView(source('<circle r="2" />'))).diagnostics.map((d) => d.message),
		).toContain(
			'a shape after a component or `{children}` inside an <svg>, which a native drawing would paint under them',
		);
	});

	it('dashes strokes as the browser does: odd lists repeat, groups pass them down, zeros and invalid values draw solid', async () => {
		const { payload, diagnostics } = await nativeView(`export function Lines() @{
	<svg viewBox="0 0 10 10" stroke="red">
		<g stroke-dasharray="1 2 3" stroke-dashoffset="1"><path d="M0 0h10" /><path d="M0 2h10" stroke-dasharray="none" /></g>
		<path d="M0 4h10" stroke-dasharray="0 0" />
		<path d="M0 6h10" stroke-dasharray="2 -1" />
		<path d="M0 8h10" stroke-dasharray="2" fill="none" stroke="none" />
	</svg>
}`);
		expect(diagnostics).toEqual([]);
		const shapes = (
			payload!.nodes.find((node) => 'drawing' in node && node.drawing) as {
				drawing: { shapes: { dash?: number[]; dashOffset?: number }[] };
			}
		).drawing.shapes;
		expect(shapes.map((shape) => [shape.dash, shape.dashOffset])).toEqual([
			[[1, 2, 3, 1, 2, 3], 1],
			[undefined, undefined],
			[undefined, undefined],
			[undefined, undefined],
			[undefined, undefined],
		]);
	});

	it("compiles an svg's shapes into a drawing, with its <title> as its name", async () => {
		const { payload, diagnostics } = await nativeView(`export function Icon() @{
	<svg viewBox="0 0 20 10" width="40" height="20" fill="currentColor">
		<title>Logo</title>
		<path d="M0 0h10v10z" />
		<g transform="translate(10 0)" stroke="red" stroke-width="2" fill="none">
			<circle cx="5" cy="5" r="5" />
		</g>
	</svg>
}`);
		expect(diagnostics).toEqual([]);
		const svg = payload!.nodes[0]!;
		expect(payload!.nodes).toHaveLength(1);
		expect(svg).toMatchObject({
			kind: 'element',
			element: 'svg',
			attributes: { 'aria-label': 'Logo' },
		});
		if (svg.kind !== 'element') throw new Error('not an element');
		expect(svg.drawing).toMatchObject({ viewBox: [0, 0, 20, 10], width: 40, height: 20 });
		const [path, circle] = svg.drawing!.shapes;
		expect(path).toEqual({
			path: [0, 0, 0, 1, 10, 0, 1, 10, 10, 4],
			fill: 'currentColor',
			fillRule: 'nonzero',
			stroke: null,
			width: 1,
			cap: 'butt',
			join: 'miter',
			miterLimit: 4,
		});
		expect(circle).toMatchObject({
			fill: null,
			stroke: { r: 255, g: 0, b: 0, alpha: 255 },
			width: 2,
			transform: [1, 0, 0, 1, 10, 0],
		});
		expect(circle!.path.slice(0, 3)).toEqual([0, 10, 5]);
	});

	it('reads hex, rgb() and named colours with their alpha', async () => {
		const { payload } = await nativeView(`export function Swatches() @{
	<svg viewBox="0 0 4 1">
		<rect width="1" height="1" fill="#e63946" />
		<rect width="1" height="1" fill="#0f08" />
		<rect width="1" height="1" fill="rgb(10 20 30 / 50%)" />
		<rect width="1" height="1" fill="teal" />
	</svg>
}`);
		const svg = payload!.nodes[0]!;
		if (svg.kind !== 'element') throw new Error('not an element');
		expect(svg.drawing!.shapes.map((shape) => shape.fill)).toEqual([
			{ r: 230, g: 57, b: 70, alpha: 255 },
			{ r: 0, g: 255, b: 0, alpha: 136 },
			{ r: 10, g: 20, b: 30, alpha: 128 },
			{ r: 0, g: 128, b: 128, alpha: 255 },
		]);
	});

	it('keeps a size in ems as ems and turns absolute units into CSS pixels', async () => {
		const sizes = async (width: string, height: string) => {
			const { payload } = await nativeView(`export function Icon() @{
	<svg viewBox="0 0 10 10" width="${width}" height="${height}"><rect width="10" height="10" /></svg>
}`);
			const svg = payload!.nodes[0]!;
			if (svg.kind !== 'element') throw new Error('not an element');
			const { shapes: _shapes, viewBox: _viewBox, ...size } = svg.drawing!;
			return size;
		};
		expect(await sizes('1em', '1.5em')).toEqual({ width: 1, height: 1.5, em: true });
		expect(await sizes('12pt', '1in')).toEqual({ width: 16, height: 96 });
		expect(await sizes('100%', '2rem')).toEqual({ height: 32 });
	});

	it('draws a <use> of a <symbol> in the same svg, fitted to the size the use gives it', async () => {
		const { payload, diagnostics } = await nativeView(`export function Stars() @{
	<svg viewBox="0 0 20 10">
		<defs><symbol id="dot" viewBox="0 0 2 2"><rect width="2" height="2" /></symbol></defs>
		<use href="#dot" x="10" width="10" height="10" />
	</svg>
}`);
		expect(diagnostics).toEqual([]);
		const svg = payload!.nodes[0]!;
		if (svg.kind !== 'element') throw new Error('not an element');
		expect(svg.drawing!.shapes).toHaveLength(1);
		expect(svg.drawing!.shapes[0]!.transform).toEqual([5, 0, 0, 5, 10, 0]);
	});

	it('turns arcs and quadratics into cubics that end where the web ends them', async () => {
		const { payload } = await nativeView(`export function Arc() @{
	<svg viewBox="0 0 20 20"><path d="M0 10A10 10 0 0 1 20 10Q20 20 10 20" /></svg>
}`);
		const svg = payload!.nodes[0]!;
		if (svg.kind !== 'element') throw new Error('not an element');
		const outline = svg.drawing!.shapes[0]!.path;
		expect(outline.filter((verb, index) => index === 0 || verb === 3).length).toBeGreaterThan(
			2,
		);
		expect(outline.slice(-2)).toEqual([10, 20]);
		const halfway = outline.indexOf(3, outline.indexOf(3) + 1);
		expect(
			outline.slice(halfway + 5, halfway + 7).map((value) => Math.round(value * 1e6) / 1e6),
		).toEqual([20, 10]);
	});

	it('refuses what a drawing cannot hold by name, at the shape that holds it', async () => {
		const text = `import { state } from '@markless/core';
export function Chart() @{
	let w = state(4);
	<svg viewBox="0 0 10 10">
		<path d="M0 0h10" stroke-dasharray="2 x" />
		<rect width={w} height="2" />
		<path d="M0 0h10v10z" fill="url(#g)" />
		<text x="0 4" y="5">label</text>
	</svg>
}`;
		const { payload, diagnostics } = await nativeView(text);
		expect(payload).toBeNull();
		expect(diagnostics.every((d) => d.code === 'MARKLESS_NATIVE_SVG')).toBe(true);
		expect(
			diagnostics.map((d) => [
				d.message,
				text.slice(0, d.primarySpan!.start).split('\n').length,
			]),
		).toEqual([
			['`stroke-dasharray="2 x"` on <path>, which is not a list of lengths in user units', 5],
			[
				'`width` on <rect> follows state; a native drawing is compiled when the app is built',
				6,
			],
			[
				'`fill="url(#g)"` on <path>, which names no <linearGradient> or <radialGradient> inside this <svg>',
				7,
			],
			['`x="0 4"` on <text>: one length per text is drawn, not a list', 8],
		]);
	});

	it('draws a <marker> at the vertices it marks: on the end, turned along the path, its ref point on the vertex', async () => {
		const { payload, diagnostics } = await nativeView(`export function Flow() @{
	<svg viewBox="0 0 100 100">
		<defs><marker id="m" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0 L10 5 L0 10 z" /></marker></defs>
		<line x1="10" y1="10" x2="10" y2="60" stroke="black" marker-end="url(#m)" />
	</svg>
}`);
		expect(diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
		const svg = payload!.nodes.find((node) => node.kind === 'element' && node.drawing);
		const shapes = svg?.kind === 'element' ? svg.drawing!.shapes : [];
		expect(shapes).toHaveLength(2);
		// The line points down, so the arrow's tip (10, 5) lands on (10, 60) and its base sits above it.
		const [a, b, c, d, e, f] = shapes[1]!.transform!;
		const at = (x: number, y: number) =>
			[a * x + c * y + e, b * x + d * y + f].map((n) => Math.round(n * 1000) / 1000 + 0);
		const tip = at(shapes[1]!.path[4]!, shapes[1]!.path[5]!);
		const corner = at(shapes[1]!.path[1]!, shapes[1]!.path[2]!);
		expect(tip).toEqual([10, 60]);
		expect(corner).toEqual([15, 50]);
		expect(shapes[1]!.clip).toHaveLength(1);
	});

	it('masks a group by a <mask> of opaque fills as a clip by them inside its region; refuses partial coverage and the default units', async () => {
		const shapesOf = async (mask: string) => {
			const { payload, diagnostics } = await nativeView(`export function Mark() @{
	<svg viewBox="0 0 10 10"><defs>${mask}</defs><g mask="url(#m)" transform="translate(2 0)"><rect width="10" height="10" /></g></svg>
}`);
			const svg = payload?.nodes.find((node) => node.kind === 'element' && node.drawing);
			return {
				shapes: svg?.kind === 'element' ? svg.drawing?.shapes : undefined,
				messages: diagnostics.map((d) => d.message),
			};
		};
		const alpha = await shapesOf(
			'<mask id="m" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="8" height="10"><rect width="5" height="10" fill="black" /></mask>',
		);
		expect(alpha.messages).toEqual([]);
		expect(alpha.shapes?.[0]?.clip).toEqual([
			[0, 2, 0, 1, 10, 0, 1, 10, 10, 1, 2, 10, 4],
			[0, 2, 0, 1, 7, 0, 1, 7, 10, 1, 2, 10, 4],
		]);
		const luminance = await shapesOf(
			'<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="8" height="10"><rect width="5" height="10" fill="white" /></mask>',
		);
		expect(luminance.shapes?.[0]?.clip).toEqual(alpha.shapes?.[0]?.clip);
		expect(
			(
				await shapesOf(
					'<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="8" height="10"><rect width="5" height="10" fill="grey" /></mask>',
				)
			).messages,
		).toContain(
			'a <rect> inside a luminance <mask> that is not one opaque white fill with no stroke: a mask of partial coverage is not drawn natively yet',
		);
		expect(
			(await shapesOf('<mask id="m"><rect width="5" height="10" fill="white" /></mask>'))
				.messages,
		).toContain(
			'`maskUnits="objectBoundingBox"` on <mask>: a mask\'s region is drawn in user space only',
		);
		expect(
			(
				await shapesOf(
					'<mask id="m" maskUnits="userSpaceOnUse"><rect width="5" height="10" fill="white" /></mask>',
				)
			).messages,
		).toContain(
			'<mask> without `x`, `y`, `width` and `height`: its default region depends on the box of what it masks',
		);
	});

	it('cuts the black shapes over a white region out of a luminance <mask> as even-odd clips; refuses a crossing nonzero cut', async () => {
		const shapesOf = async (cut: string) => {
			const { payload, diagnostics } = await nativeView(`export function Card() @{
	<svg viewBox="0 0 10 10"><defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="10" height="10" fill="black"><rect fill="white" width="10" height="10" />${cut}</mask></defs><rect width="10" height="10" mask="url(#m)" /></svg>
}`);
			const svg = payload?.nodes.find((node) => node.kind === 'element' && node.drawing);
			return {
				shape: svg?.kind === 'element' ? svg.drawing?.shapes[0] : undefined,
				messages: diagnostics.map((d) => d.message),
			};
		};
		const region = [0, 0, 0, 1, 10, 0, 1, 10, 10, 1, 0, 10, 4];
		const simple = await shapesOf('<path d="M2 2L8 2L8 8Z" />');
		expect(simple.messages).toEqual([]);
		expect(simple.shape?.clip).toEqual([
			region,
			region,
			[...region, 0, 2, 2, 1, 8, 2, 1, 8, 8, 4],
		]);
		expect(simple.shape?.clipRule).toEqual(['nonzero', 'nonzero', 'evenodd']);
		expect(
			(await shapesOf('<path fill-rule="evenodd" d="M2 2L8 8L8 2L2 8Z" />')).messages,
		).toEqual([]);
		expect((await shapesOf('<path d="M2 2L8 8L8 2L2 8Z" />')).messages).toContain(
			'a black <path> filled nonzero that crosses itself or has several parts, inside a luminance <mask>: only an even-odd fill or one simple outline cuts a mask natively yet',
		);
		expect((await shapesOf('<path d="M1 1H3V3ZM5 5H7V7Z" />')).messages).toHaveLength(1);
		expect(
			(
				await shapesOf(
					'<rect x="2" y="2" width="2" height="2" /><rect fill="white" width="5" height="5" />',
				)
			).messages,
		).toContain(
			'a white <rect> after a black shape inside a luminance <mask>, which would show through the cut again',
		);
	});

	it('blurs the one shape under a <filter> of one feGaussianBlur inside its region, after a flood and blend; refuses other filters', async () => {
		const shapesOf = async (filter: string, inside = '<rect width="4" height="4" />') => {
			const { payload, diagnostics } = await nativeView(`export function Glow() @{
	<svg viewBox="0 0 10 10"><defs>${filter}</defs><g filter="url(#f)" transform="translate(2 0) scale(2)">${inside}</g></svg>
}`);
			const svg = payload?.nodes.find((node) => node.kind === 'element' && node.drawing);
			return {
				shapes: svg?.kind === 'element' ? svg.drawing?.shapes : undefined,
				messages: diagnostics.map((d) => d.message),
			};
		};
		const region =
			'filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB" x="0" y="0" width="4" height="5"';
		const flooded = await shapesOf(
			`<filter id="f" ${region}><feFlood flood-opacity="0" result="bg" /><feBlend mode="normal" in="SourceGraphic" in2="bg" result="shape" /><feGaussianBlur stdDeviation="1.5" /></filter>`,
		);
		expect(flooded.messages).toEqual([]);
		expect(flooded.shapes?.[0]?.blur).toEqual({
			deviation: 3,
			region: [0, 2, 0, 1, 10, 0, 1, 10, 10, 1, 2, 10, 4],
		});
		expect(
			(
				await shapesOf(
					`<filter id="f" ${region}><feGaussianBlur stdDeviation="1.5" /></filter>`,
				)
			).shapes?.[0]?.blur,
		).toEqual(flooded.shapes?.[0]?.blur);
		const refused = 'a native drawing draws a filter that only blurs its source graphic';
		expect(
			(await shapesOf(`<filter id="f" ${region}><feOffset dx="1" /></filter>`)).messages,
		).toContain(`a <filter> that does not end in one <feGaussianBlur>: ${refused}`);
		expect(
			(
				await shapesOf(
					`<filter id="f" ${region}><feGaussianBlur stdDeviation="1 2" /></filter>`,
				)
			).messages,
		).toContain(
			`an <feGaussianBlur> whose deviation is not one non-negative number: ${refused}`,
		);
		expect(
			(
				await shapesOf(
					'<filter id="f" filterUnits="userSpaceOnUse" x="0" y="0" width="4" height="5"><feGaussianBlur stdDeviation="1" /></filter>',
				)
			).messages,
		).toContain(
			`a <filter> that blurs in linearRGB (no \`color-interpolation-filters="sRGB"\`): ${refused}`,
		);
		expect(
			(
				await shapesOf(
					`<filter id="f" ${region}><feGaussianBlur stdDeviation="1" /></filter>`,
					'<rect width="1" height="1" /><rect width="2" height="2" />',
				)
			).messages,
		).toContain(
			'a `filter` over more than one shape: a native drawing blurs one shape at a time',
		);
	});

	it('clips a group by the <clipPath> its clip-path names, mapped into the drawing; refuses one in bounding-box units', async () => {
		const shapesOf = async (clipPath: string) => {
			const { payload, diagnostics } = await nativeView(`export function Moon() @{
	<svg viewBox="0 0 10 10"><defs>${clipPath}</defs><g clip-path="url(#c)" transform="translate(2 0)"><rect width="10" height="10" /></g></svg>
}`);
			const svg = payload?.nodes.find((node) => node.kind === 'element' && node.drawing);
			return {
				shapes: svg?.kind === 'element' ? svg.drawing?.shapes : undefined,
				messages: diagnostics.map((d) => d.message),
			};
		};
		const { shapes } = await shapesOf(
			'<clipPath id="c"><rect width="5" height="10" /></clipPath>',
		);
		expect(shapes?.[0]?.clip).toEqual([[0, 2, 0, 1, 7, 0, 1, 7, 10, 1, 2, 10, 4]]);
		expect(
			(
				await shapesOf(
					'<clipPath id="c" clipPathUnits="objectBoundingBox"><rect width="1" height="1" /></clipPath>',
				)
			).messages,
		).toContain(
			'`clipPathUnits="objectBoundingBox"` on <clipPath>: a clip is drawn in user space only',
		);
	});

	describe('svg gradients', () => {
		const drawn = async (
			defs: string,
			shapes: string,
			svgAttributes = 'viewBox="0 0 10 10"',
		) => {
			const { payload, diagnostics } = await nativeView(`export function Mark() @{
	<svg ${svgAttributes}><defs>${defs}</defs>${shapes}</svg>
}`);
			const svg = payload?.nodes.find((node) => node.kind === 'element' && node.drawing);
			return {
				shapes: svg?.kind === 'element' ? (svg.drawing?.shapes ?? []) : [],
				messages: diagnostics.map((d) => d.message),
			};
		};
		const red = { r: 255, g: 0, b: 0, alpha: 255 };
		const blue = { r: 0, g: 0, b: 255, alpha: 255 };
		const yellow = { r: 255, g: 255, b: 0, alpha: 255 };
		const green = { r: 0, g: 128, b: 0, alpha: 255 };

		it('paints a shape with a gradient in user space as its coordinates say', async () => {
			const { shapes, messages } = await drawn(
				'<linearGradient id="g" x1="1" y1="2" x2="9" y2="8" gradientUnits="userSpaceOnUse"><stop stop-color="red" /><stop offset="1" stop-color="blue" /></linearGradient>',
				'<rect width="10" height="10" fill="url(#g)" />',
			);
			expect(messages).toEqual([]);
			expect(shapes[0]!.fill).toEqual({
				linear: [1, 2, 9, 8],
				stops: [
					{ offset: 0, color: red },
					{ offset: 1, color: blue },
				],
			});
		});

		it('maps a bounding-box gradient onto the shape, clamps its offsets in order and pads its ends', async () => {
			const { shapes, messages } = await drawn(
				'<linearGradient id="g" gradientTransform="matrix(0 1 -1 0 0 0)"><stop offset="50%" stop-color="yellow" /><stop offset="0.2" stop-color="green" /><stop offset="1.5" stop-color="blue" /></linearGradient>',
				'<rect x="2" y="4" width="6" height="2" fill="url(\'#g\')" />',
			);
			expect(messages).toEqual([]);
			expect(shapes[0]!.fill).toEqual({
				linear: [0, 0, 1, 0],
				stops: [
					{ offset: 0, color: yellow },
					{ offset: 0.5, color: yellow },
					{ offset: 0.5, color: green },
					{ offset: 1, color: blue },
				],
				// The box (6 by 2 at 2, 4), then the quarter turn.
				transform: [0, 2, -6, 0, 2, 4],
			});
		});

		it('takes what a radial gradient leaves out from the gradient its href names, and strokes with one', async () => {
			const { shapes, messages } = await drawn(
				'<linearGradient id="base" gradientUnits="userSpaceOnUse"><stop stop-color="red" /><stop offset="1" stop-color="blue" /></linearGradient><radialGradient id="g" href="#base" cx="5" cy="5" r="4" fx="4" />',
				'<circle cx="5" cy="5" r="3" fill="none" stroke="url(#g)" stroke-width="2" />',
			);
			expect(messages).toEqual([]);
			expect(shapes[0]!.fill).toBeNull();
			expect(shapes[0]!.stroke).toEqual({
				radial: [4, 5, 0, 5, 5, 4],
				stops: [
					{ offset: 0, color: red },
					{ offset: 1, color: blue },
				],
			});
		});

		it('draws nothing for a bounding-box gradient on a shape with no height, as the browser ignores it', async () => {
			const { shapes, messages } = await drawn(
				'<linearGradient id="g"><stop stop-color="red" /><stop offset="1" stop-color="blue" /></linearGradient>',
				'<line x1="1" y1="5" x2="9" y2="5" stroke="url(#g)" /><line x1="1" y1="1" x2="9" y2="9" stroke="url(#g)" />',
			);
			expect(messages).toEqual([]);
			expect(shapes[0]!.stroke).toBeNull();
			expect(shapes[1]!.stroke).toMatchObject({
				linear: [0, 0, 1, 0],
				transform: [8, 0, 0, 8, 1, 1],
			});
		});

		it('measures the bounding box of a curve by where it turns, not by its control points', async () => {
			const { shapes } = await drawn(
				'<linearGradient id="g"><stop stop-color="red" /><stop offset="1" stop-color="blue" /></linearGradient>',
				'<path d="M0 5 C0 0 10 0 10 5 Z" fill="url(#g)" />',
			);
			const [width, , , height, x, y] = (shapes[0]!.fill as { transform: number[] })
				.transform;
			expect([width, height, x, y].map((n) => Math.round(n * 1e6) / 1e6)).toEqual([
				10, 3.75, 0, 1.25,
			]);
		});

		it('takes fill-opacity into its stops, and adds stops between two that differ in colour and alpha', async () => {
			const { shapes } = await drawn(
				'<linearGradient id="g"><stop stop-color="red" /><stop offset="1" stop-color="blue" stop-opacity="0" /></linearGradient><linearGradient id="h"><stop stop-color="red" stop-opacity="0.5" /><stop offset="1" stop-color="blue" stop-opacity="0.5" /></linearGradient>',
				'<rect width="10" height="10" fill="url(#g)" /><rect width="10" height="10" fill="url(#h)" fill-opacity="0.5" />',
			);
			const fade = shapes[0]!.fill as {
				stops: { offset: number; color: { r: number; b: number; alpha: number } }[];
			};
			expect(fade.stops).toHaveLength(17);
			// Halfway the browser blends unpremultiplied: half red, half blue, half alpha.
			expect(fade.stops[8]).toEqual({
				offset: 0.5,
				color: { r: 128, g: 0, b: 128, alpha: 128 },
			});
			expect((shapes[1]!.fill as { stops: unknown[] }).stops).toEqual([
				{ offset: 0, color: { ...red, alpha: 64 } },
				{ offset: 1, color: { ...blue, alpha: 64 } },
			]);
		});

		it('paints one colour for a gradient of one stop or no length, nothing for one without stops, and the fallback for a name that is not there', async () => {
			const { shapes, messages } = await drawn(
				'<linearGradient id="one"><stop stop-color="red" /></linearGradient><linearGradient id="none" /><linearGradient id="point" x2="0"><stop stop-color="red" /><stop offset="1" stop-color="blue" /></linearGradient>',
				'<rect width="1" height="1" fill="url(#one)" /><rect width="1" height="1" fill="url(#none)" /><rect width="1" height="1" fill="url(#point)" /><rect width="1" height="1" fill="url(#missing) green" />',
			);
			expect(messages).toEqual([]);
			expect(shapes.map((shape) => shape.fill)).toEqual([red, null, blue, green]);
		});

		it('refuses what it does not draw by the attribute that says it', async () => {
			const refused = async (
				defs: string,
				shapes = '<rect width="10" height="10" fill="url(#g)" />',
				svg?: string,
			) => (await drawn(defs, shapes, svg)).messages;
			const stops = '<stop stop-color="red" /><stop offset="1" stop-color="blue" />';
			expect(
				await refused(
					`<linearGradient id="g" spreadMethod="reflect" x2="0.5">${stops}</linearGradient>`,
				),
			).toEqual([
				'`spreadMethod="reflect"` on <linearGradient>: a gradient is drawn padded only natively yet',
			]);
			expect(
				await refused(
					`<radialGradient id="g" fx="0.95" fy="0.5" r="0.2">${stops}</radialGradient>`,
				),
			).toEqual([
				'`fx`, `fy` and `fr` on <radialGradient> put its focal circle outside its circle, which the browser draws as a cone: not drawn natively yet',
			]);
			expect(
				await refused(
					`<linearGradient id="g" color-interpolation="linearRGB">${stops}</linearGradient>`,
				),
			).toEqual([
				'`color-interpolation="linearRGB"` on <linearGradient>: a gradient blends in sRGB only natively yet',
			]);
			expect(await refused('<pattern id="g" />')).toEqual([
				'`fill="url(#g)"` on <rect> names a <pattern>, which a native drawing does not paint with yet',
			]);
			expect(
				await refused(
					`<linearGradient id="g" gradientUnits="userSpaceOnUse">${stops}</linearGradient>`,
					undefined,
					'',
				),
			).toEqual([
				'`x2`, 100% when it is not written, on <linearGradient> in user space: a percentage is drawn natively only for a shape the outer <svg> draws, which has a viewBox or a size',
			]);
			expect(
				await refused(
					'<linearGradient id="g"><stop style="stop-color: red" /><stop offset="1" /></linearGradient>',
				),
			).toEqual(['`style` on <stop>, which a native drawing does not draw yet']);
			expect(
				await refused(
					`<linearGradient id="g">${stops}</linearGradient>`,
					'<text fill="url(#g)">Hi</text>',
				),
			).toEqual(['`fill="url(#g)"` on <text>: text is filled with one colour natively yet']);
		});
	});

	it('places the viewBox by preserveAspectRatio, and refuses a value that is not one', async () => {
		const aspectOf = async (value: string) => {
			const { payload, diagnostics } = await nativeView(`export function Banner() @{
	<svg viewBox="0 0 10 10" preserveAspectRatio="${value}"><rect width="10" height="10" /></svg>
}`);
			const svg = payload?.nodes.find((node) => node.kind === 'element' && node.drawing);
			return {
				aspect: svg?.kind === 'element' ? svg.drawing?.aspect : undefined,
				messages: diagnostics.map((d) => d.message),
			};
		};
		expect((await aspectOf('none')).aspect).toBe('none');
		expect((await aspectOf('xMidYMid meet')).aspect).toBeUndefined();
		expect((await aspectOf('xMaxYMin slice')).aspect).toEqual({
			x: 'max',
			y: 'min',
			slice: true,
		});
		expect((await aspectOf('xMidYMid stretch')).messages).toContain(
			'`preserveAspectRatio="xMidYMid stretch"` on <svg>',
		);
	});

	it("draws SVG <text> and <tspan> as runs, white space collapsed, and reads their text as the svg's", async () => {
		const { payload, diagnostics } = await nativeView(`export function Chart() @{
	<svg viewBox="0 0 100 40">
		<g font-size="10" fill="#333">
			<text x="50" y="20" text-anchor="middle" dominant-baseline="central">
				Up   <tspan font-weight="bold" dx="2">12%</tspan>
			</text>
		</g>
	</svg>
}`);
		expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
		const svg = payload!.nodes.find((node) => node.kind === 'element' && node.drawing);
		const drawing = svg?.kind === 'element' ? svg.drawing : undefined;
		expect(drawing?.label).toBe('Up 12%');
		expect(drawing?.shapes[0]?.text).toEqual({
			anchor: 'middle',
			baseline: 'central',
			runs: [
				{
					text: 'Up ',
					x: 50,
					y: 20,
					size: 10,
					weight: 400,
					letterSpacing: 0,
					fill: { r: 51, g: 51, b: 51, alpha: 255 },
				},
				{
					text: '12%',
					dx: 2,
					size: 10,
					weight: 700,
					letterSpacing: 0,
					fill: { r: 51, g: 51, b: 51, alpha: 255 },
				},
			],
		});
	});

	it('renders a text, an attribute and a @for list that call app code through the script, and keeps a plain page free of it', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function shout(text: string): string {
	let out = '';
	for (const char of text) out += char.toUpperCase();
	return out;
}
function sorted(list: readonly string[]): string[] {
	return [...list].sort((a, b) => (a < b ? -1 : 1));
}
export function Page() @{
	let name = state('ada');
	let items = state(['b', 'a']);
	<main>
		<p aria-label={shout(name)}>{shout(name)}</p>
		<ul>@for (const item of sorted(items); key item) { <li>{item}</li> }</ul>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const element = (id: string) =>
			payload!.nodes.find((node) => node.id === id) as { bindings?: unknown[] };
		expect(element('h1').bindings).toEqual([
			{
				attribute: 'aria-label',
				value: { script: expect.any(String), bindings: { name: { cell: 'state:name' } } },
			},
		]);
		expect(payload!.nodes.find((node) => node.kind === 'repeat')).toMatchObject({
			list: { script: expect.any(String), bindings: { items: { cell: 'state:items' } } },
		});
		expect(payload!.script!.source).toContain('function shout(text)');
		const plain = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let name = state('ada');
	<p aria-label={name.toUpperCase()}>{name.toUpperCase()}</p>
}`);
		expect(plain.payload!.script).toBeUndefined();
	});

	it("opens a <details> from a press on its <summary>, after the summary's own handler; refuses what it cannot keep", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let peeks = state(0);
	<details open>
		<summary onClick={() => peeks++}>More {peeks}</summary>
		<p>Body</p>
	</details>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.cells).toContainEqual({ id: 'details:h0', name: 'open', initial: true });
		const toggle = {
			op: 'assign',
			cell: 'details:h0',
			value: { unary: '!', value: { cell: 'details:h0' } },
		};
		expect(payload!.handlers[0]!.ops.at(-1)).toEqual(toggle);
		const node = (id: string) =>
			payload!.nodes.find((one) => one.id === id) as {
				attributes?: object;
				bindings?: unknown[];
			};
		expect(node('h0').attributes).toBeUndefined();
		expect(node('h2').bindings).toEqual([
			{ attribute: 'hidden', value: { unary: '!', value: { cell: 'details:h0' } } },
		]);
		const refused = async (source: string) =>
			(
				await nativeView(`import { state } from '@markless/core';\n${source}`)
			).diagnostics.map((diagnostic) => diagnostic.message);
		expect(
			await refused(`export function Page() @{ <details><p>No legend</p></details> }`),
		).toEqual([
			'the <details> h0 has no <summary>, so the browser writes its label, which a native build does not yet',
		]);
		expect(
			await refused(`export function Page() @{
	let shown = state(false);
	<details open={shown}><summary>S</summary><p>B</p></details>
}`),
		).toEqual([
			'the <details> h0 binds `open`; a native build opens it from a press on its <summary>',
		]);
		expect(
			await refused(
				`export function Page() @{ <details name="faq"><summary>S</summary><p>B</p></details> }`,
			),
		).toEqual([
			'the <details> h0 has `name`, an exclusive group a native build does not keep yet',
		]);
		expect(
			await refused(`export function Page() @{
	let n = state(0);
	<details><summary onClick={(event) => { n++; if (n > 1) event.preventDefault(); }}>S</summary><p>B</p></details>
}`),
		).toEqual([
			'the click handler on the <summary> h1 may call `event.preventDefault()` in JavaScript, which a phone cannot report before the toggle yet',
		]);
	});

	it('runs URL and URLSearchParams in the script, adding their code only to a script that reads them', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function nextPage(query: string): string {
	const params = new URLSearchParams(query);
	params.set('page', String(Number(params.get('page')) + 1));
	return new URL('?' + params, 'https://shop.example/list').href;
}
export function Page() @{
	let query = state('page=1');
	let link = state('');
	<button onClick={() => (link = nextPage(query))}>{link}</button>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.script!.services).toEqual([]);
		expect(nativeScriptText(payload!.script!)).toContain('g.URLSearchParams = URLSearchParams');
		const timers = await nativeView(`import { state } from '@markless/core';
function later(fn: () => void): void {
	for (const ms of [1]) setTimeout(fn, ms);
}
export function Page() @{
	let count = state(0);
	<button onClick={() => later(() => (count += 1))}>{count}</button>
}`);
		expect(timers.diagnostics).toEqual([]);
		expect(nativeScriptText(timers.payload!.script!)).not.toContain('g.URLSearchParams');
	});

	it('gives a script that makes a WebSocket the socket service and its code, and a script that does not neither', async () => {
		const chat = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let last = state('');
	<button onClick={() => {
		const socket = new WebSocket('wss://chat.example/live');
		socket.onmessage = (event) => (last = event.data);
	}}>{last}</button>
}`);
		expect(chat.diagnostics).toEqual([]);
		expect(chat.payload!.script!.services).toEqual(['socket']);
		expect(nativeScriptText(chat.payload!.script!)).toContain('g.WebSocket = WebSocket');
		const fetching = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let last = state('');
	<button onClick={async () => (last = await (await fetch('https://chat.example/last')).text())}>{last}</button>
}`);
		expect(fetching.diagnostics).toEqual([]);
		expect(fetching.payload!.script!.services).toEqual(['fetch']);
		expect(nativeScriptText(fetching.payload!.script!)).not.toContain('g.WebSocket');
		expect(nativeScriptText(fetching.payload!.script!)).not.toContain('g.URLSearchParams');
	});

	it('runs history.replaceState and reads history.state in a handler, and still refuses pushState', async () => {
		const kept = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let shown = state('');
	<button onClick={() => { history.replaceState({ n: 1 }, '', '/elsewhere'); shown = JSON.stringify(history.state); }}>{shown}</button>
}`);
		expect(kept.diagnostics).toEqual([]);
		expect(nativeScriptText(kept.payload!.script!)).toContain('g.history = {');
		const pushed = await nativeView(`export function Page() @{
	<button onClick={() => history.pushState(null, '', '/next')}>Next</button>
}`);
		expect(pushed.diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
			expect.stringContaining("uses `history`: the browser's history"),
		]);
	});

	it('draws <center> with its default look: its blocks in the middle of the line, its text centred', async () => {
		const { payload, diagnostics } = await nativeView(`export function Page() @{
	<center><h1>Poll</h1><p>Once</p></center>
}`);
		expect(diagnostics).toEqual([]);
		expect(
			payload!.nodes.flatMap((node) =>
				node.kind === 'element' ? [[node.element, node.defaultStyle]] : [],
			),
		).toEqual([
			['center', { center: true }],
			['h1', { bold: true, size: 2 }],
			['p', undefined],
		]);
	});

	it('passes a component a prop that calls app code through the script', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function total(text: string): number {
	return (JSON.parse(text) as number[]).reduce((sum, n) => sum + n, 0);
}
function Badge({ count }: { count: number }) @{
	<span>{count}</span>
}
export function Page() @{
	let cart = state('[1,2]');
	<Badge count={total(cart)} />
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.nodes.find((node) => node.kind === 'text')).toMatchObject({
			parts: [
				{
					expr: {
						script: expect.any(String),
						bindings: { cart: { cell: 'state:cart' } },
					},
				},
			],
		});
		expect(payload!.script!.source).toContain('function total(text)');
	});

	it("reads import.meta.env as the web's client build does and leaves out the branch only a server runs", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
async function load(): Promise<string> {
	if (import.meta.env.SSR) {
		const { fromDisk } = await import('./server-only.ts');
		return fromDisk(serverPath);
	}
	return \`\${import.meta.env.MODE} \${import.meta.env?.DEV ? 'dev' : 'built'} \${!import.meta.env.PROD}\`;
}
export function Page() @{
	let text = state('');
	<button onClick={async () => (text = await load())}>{text}</button>
}`);
		expect(diagnostics).toEqual([]);
		const source = payload!.script!.source;
		expect(source).toContain('"production"');
		expect(source).toContain("'built'");
		expect(source).not.toContain('import');
		expect(source).not.toContain('serverPath');
	});

	it('refuses another import.meta and a dynamic import() a client build would keep, by name', async () => {
		const { diagnostics } = await nativeView(`import { state } from '@markless/core';
async function load(): Promise<string> {
	const { word } = await import('./words.ts');
	return word + import.meta.url + import.meta.env.BASE_URL;
}
export function Page() @{
	let text = state('');
	<button onClick={async () => (text = await load())}>{text}</button>
}`);
		expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
			expect.stringContaining("uses a dynamic `import()`, which a phone's script cannot run"),
			expect.stringContaining("uses `import.meta.url`, which a phone's script cannot run"),
			expect.stringContaining(
				"uses `import.meta.env.BASE_URL`, which a phone's script cannot run",
			),
		]);
	});
});

describe('navigate() in JavaScript', () => {
	it("needs the app's routes, which a build of one component does not have", async () => {
		const text = `import { state } from '@markless/core';
import { navigate } from '@markless/router';
export function Page() @{
	let id = state(1);
	<button onClick={async () => { id++; await navigate(\`/orders/\${id}\`); }}>Next</button>
}`;
		const { payload, diagnostics } = await nativeView(text);
		expect(payload).toBeNull();
		expect(diagnostics.map((d) => d.message)).toContain(
			"the click handler calls `navigate` from @markless/router inside JavaScript that runs on the phone, which needs the app's routes; build the app, not one component",
		);
	});
});

describe('a @for row reading its index', () => {
	it("lowers the index name to the row's position", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let fruits = state(['a', 'b']);
	<main>@for (const fruit of fruits; index i; key fruit) { <p>{i + 1}</p> }</main>
}`);
		expect(diagnostics).toEqual([]);
		const repeat = payload!.nodes.find((node) => node.kind === 'repeat')!;
		expect(
			payload!.nodes.find((node) => node.kind === 'text' && node.row === repeat.id),
		).toMatchObject({
			parts: [{ expr: { binary: '+', left: { index: repeat.id }, right: { literal: 1 } } }],
		});
	});
});

describe('<iframe>', () => {
	const frame = async (attributes: string) =>
		nativeView(`import { state } from '@markless/core';
export function Page() @{
	let page = state('https://example.com/');
	<main><iframe ${attributes}></iframe></main>
}`);

	it('keeps an iframe of a fixed http(s) page with its attributes', async () => {
		const { payload, diagnostics } = await frame(
			'src="https://example.com/" title="Example" width="320"',
		);
		expect(diagnostics).toEqual([]);
		expect(
			payload!.nodes.find((node) => node.kind === 'element' && node.element === 'iframe'),
		).toMatchObject({
			attributes: { src: 'https://example.com/', title: 'Example', width: '320' },
		});
	});

	it("refuses one on the app's own server, one whose src follows state, and srcdoc, by name", async () => {
		const messages = async (attributes: string) =>
			(await frame(attributes)).diagnostics.map((d) => d.message);
		expect(await messages('src="/docs"')).toEqual([
			expect.stringContaining('an <iframe> whose `src` is "/docs"'),
		]);
		expect(await messages('src={page}')).toEqual(['an <iframe> whose `src` follows state']);
		expect(await messages('srcdoc="<p>hi</p>"')).toEqual([
			'an <iframe> with `srcdoc`, which a native web view does not show yet',
		]);
	});
});

describe("a <select>'s change handler", () => {
	it("lowers to the select's input event, reading the chosen value; one that needs JavaScript runs as a script", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
function shout(text: string): string {
	let out = '';
	for (const letter of text) out += letter.toUpperCase();
	return out;
}
export function Page() @{
	let make = state('');
	let size = state('');
	<main>
		<select onChange={(event) => (make = (event.target as HTMLSelectElement).value)}>
			<option>a</option><option>b</option>
		</select>
		<select onChange={(event) => (size = shout(event.currentTarget.value))}>
			<option>c</option><option>d</option>
		</select>
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const [first, second] = payload!.nodes.filter(
			(node) => node.kind === 'element' && node.element === 'select',
		);
		const opsOf = (host: string) =>
			payload!.handlers.find(
				(handler) =>
					handler.id ===
					payload!.events.find((event) => event.host === host && event.event === 'input')
						?.handler,
			)?.ops;
		expect(opsOf(first!.id)).toEqual([
			{ op: 'assign', cell: 'state:make', value: { event: 'value' } },
		]);
		expect(opsOf(second!.id)).toMatchObject([{ op: 'script', type: 'change' }]);
	});
});

describe('a GET form on another site', () => {
	const form = (attributes: string, button = '<button>Go</button>') =>
		nativeView(`export function Page() @{
	<form ${attributes}>
		<input name="q" aria-label="Query" />
		${button}
	</form>
}`);

	it('opens its action in the browser when it has no submit handler, a scheme-relative action as https', async () => {
		const external = await form('action="https://example.com/search?x=1#top" method="GET"');
		expect(external.diagnostics).toEqual([]);
		expect(external.payload!.forms).toEqual([
			expect.objectContaining({ opens: 'https://example.com/search?x=1#top' }),
		]);
		const relative = await form('action="//hn.algolia.com/"');
		expect(relative.payload!.forms).toEqual([
			expect.objectContaining({ opens: 'https://hn.algolia.com/' }),
		]);
	});

	it("refuses a POST, an action on the app's own server, and a named submit button by name", async () => {
		const messages = async (attributes: string, button?: string) =>
			(await form(attributes, button)).diagnostics.map((d) => d.message);
		expect(await messages('action="https://example.com/login" method="post"')).toEqual([
			expect.stringContaining('has no onSubmit handler'),
		]);
		expect(await messages('action="/search"')).toEqual([
			expect.stringContaining('has no onSubmit handler'),
		]);
		expect(
			await messages(
				'action="https://example.com/"',
				'<button name="go" value="1">Go</button>',
			),
		).toEqual([expect.stringContaining('has a `name`, which the web adds to the query')]);
	});
});

describe('@for inside another @for', () => {
	it('lowers an inner list in each outer row, its list read from the outer item and its rows reading both', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Page() @{
	let groups = state([{ name: 'a', items: ['x', 'y'] }]);
	<main>
		@for (const group of groups; key group.name) {
			<section>
				@for (const item of group.items; key item) {
					<p>{group.name}{item}</p>
				}
			</section>
		}
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const [outer, inner] = payload!.nodes.filter((node) => node.kind === 'repeat');
		expect(inner).toMatchObject({
			row: outer!.id,
			list: { member: { item: outer!.id }, property: 'items' },
			key: [],
		});
		expect(
			payload!.nodes.find((node) => node.kind === 'text' && node.row === inner!.id),
		).toMatchObject({
			parts: [
				{ expr: { member: { item: outer!.id }, property: 'name' } },
				{ expr: { item: inner!.id } },
			],
		});
	});

	it("names an inner row's own copy of an element by both rows' keys", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
function Entry({ title }) @{
	const heading = element();
	<section aria-labelledby={heading}>
		<h2 el={heading}>{title}</h2>
	</section>
}
export function Page() @{
	let groups = state([{ name: 'a', items: ['x'] }]);
	<main>
		@for (const group of groups; key group.name) {
			<div>
				@for (const item of group.items; key item) { <Entry title={item} /> }
			</div>
		}
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const [outer, inner] = payload!.nodes.filter((node) => node.kind === 'repeat');
		const section = payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'section',
		);
		expect(section?.kind === 'element' && section.bindings?.[0]).toMatchObject({
			attribute: 'aria-labelledby',
			value: {
				template: [
					expect.stringMatching(/@$/),
					{ member: { item: outer!.id }, property: 'name' },
					'@',
					{ item: inner!.id },
				],
			},
		});
	});
});

describe('storage() in child components', () => {
	it('keeps one cell per key for a page and every copy of a child component, as the web keeps one value', async () => {
		const { payload, diagnostics } = await nativeView(`import { storage } from '@markless/core';
function Counter({ label }: { label: string }) @{
	let taps = storage('taps', '0');
	<button onClick={() => (taps = taps + '1')}>{label}{taps}</button>
}
export function Page() @{
	let total = storage('taps', '0');
	<main>
		<p>{total}</p>
		<Counter label="Left" />
		<Counter label="Right" />
	</main>
}`);
		expect(diagnostics).toEqual([]);
		const stored = payload!.cells.filter((cell) => cell.storage);
		expect(stored).toHaveLength(1);
		expect(stored[0]).toMatchObject({ initial: '0', storage: { key: 'taps' } });
		expect(
			payload!.handlers.map(
				(handler) => handler.ops[0]?.op === 'assign' && handler.ops[0].cell,
			),
		).toEqual([stored[0]!.id, stored[0]!.id]);
	});

	it('refuses two first values for one key by name', async () => {
		const { diagnostics } = await nativeView(`import { storage } from '@markless/core';
function Badge() @{
	let theme = storage('theme', 'dark');
	<span>{theme}</span>
}
export function Page() @{
	let theme = storage('theme', 'light');
	<main>
		<p>{theme}</p>
		<Badge />
	</main>
}`);
		expect(diagnostics.map((d) => d.message)).toEqual([
			'storage `theme` of Badge starts at "dark", but another storage() with key "theme" starts at "light"',
		]);
	});
});

describe('@markless/device in JavaScript', () => {
	it("calls the device through the host from a handler's JavaScript", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
import { haptics, location } from '@markless/device';
export function Page() @{
	let text = state('');
	<button
		onClick={async () => {
			try {
				text = (await location.current()).latitude.toFixed(2);
				haptics.tap();
			} catch (error) {
				text = (error as Error).name;
			}
		}}
	>
		{text}
	</button>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.script!.services).toContain('device');
		expect(payload!.script!.source).toContain(
			'globalThis["__marklessHost"]["devices"]["location"].current()',
		);
		expect(payload!.script!.source).toContain(
			'globalThis["__marklessHost"]["devices"]["haptics"].tap()',
		);
	});

	it('refuses a device value read in JavaScript by name', async () => {
		const { diagnostics } = await nativeView(`import { state } from '@markless/core';
import { location } from '@markless/device';
function label(access: string): string {
	let out = '';
	for (const letter of access) out += letter.toUpperCase();
	return out;
}
export function Page() @{
	let text = state('');
	<button onClick={() => { text = label(location.access); }}>{text}</button>
}`);
		expect(diagnostics.map((d) => d.message)).toEqual([
			'the click handler calls `location` from @markless/device inside JavaScript that runs on the phone, which it cannot reach there yet',
		]);
	});
});

describe('element proxies', () => {
	const source = `import { element, shared, state } from '@markless/core';
const pickerState = shared(
	() => {
		const picker = state({ open: false });
		const optionEls = element<HTMLButtonElement[]>();
		return { ...picker, optionEls, setOpen(next: boolean) { picker.open = next; } };
	},
	{ scope: 'subtree' },
);
function focusFirst(options: ReadonlyArray<HTMLElement> | undefined): void {
	if (!options) return;
	for (const option of options) {
		if (option.getAttribute('aria-disabled') !== 'true') { option.focus(); return; }
	}
}
function Trigger() @{
	const picker = pickerState();
	<button onClick={() => { picker.setOpen(true); focusFirst(picker.optionEls); }}>Open</button>
}
function Option() @{
	const picker = pickerState();
	<button el={picker.optionEls}>Option</button>
}
export function Picker() @{
	const picker = pickerState();
	const list = element<HTMLDivElement[]>();
	<main ui-open={picker.open}>
		<Trigger />
		<Option />
		<div el={list} />
		<button onClick={() => { for (const one of list) one.focus(); }}>All</button>
	</main>
}`;

	it('passes element handles to a JavaScript handler as proxies, and a shared object with its methods, which run as JavaScript over its own state', async () => {
		const { payload, diagnostics } = await nativeView(source);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const [trigger, all] = payload!.handlers;
		expect(trigger?.ops).toMatchObject([
			{
				op: 'script',
				type: 'click',
				bindings: {
					pickerState: {
						shared: {
							open: { cell: expect.any(String) },
							optionEls: {
								elements: {
									array: [
										{
											spread: false,
											value: { literal: 'component-edge:1/h1' },
										},
									],
								},
							},
							setOpen: {
								method: expect.any(String),
								bindings: { picker: { fields: { open: expect.any(String) } } },
							},
						},
					},
				},
			},
		]);
		expect(all?.ops).toEqual([
			{
				op: 'script',
				fn: expect.any(String),
				type: 'click',
				bindings: {
					list: { elements: { array: [{ spread: false, value: { literal: 'h3' } }] } },
				},
			},
		]);
	});

	it('lets a JavaScript helper measure a handle and read its direction, which the host answers', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
function quarter(track: HTMLElement | undefined): number {
	if (!track) return -1;
	const box = track.getBoundingClientRect();
	const flipped = window.getComputedStyle(track).direction === 'rtl';
	return flipped ? box.right - box.width / 4 : box.left + box.width / 4;
}
export function Track() @{
	const track = element<HTMLDivElement>();
	let at = state(0);
	<main>
		<div el={track} />
		<button onClick={() => (at = quarter(track))}>{at}</button>
	</main>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.handlers[0]?.ops.map((op) => op.op)).toEqual(['script']);
	});

	it("lets a JavaScript helper time a gesture with performance.now() and tell a DOMException's name, which the engine provides", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
function capture(track: HTMLElement | undefined): number {
	const start = performance.now();
	try {
		track?.setPointerCapture(1);
	} catch (error) {
		if (!(error instanceof DOMException) || error.name !== 'NotFoundError') throw error;
	}
	return performance.now() - start;
}
export function Track() @{
	const track = element<HTMLDivElement>();
	let took = state(0);
	<main>
		<div el={track} />
		<button onClick={() => (took = capture(track))}>{took}</button>
	</main>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.handlers[0]?.ops.map((op) => op.op)).toEqual(['script']);
	});
});

it('compares `x ?? null` with null as data, whatever x first held', async () => {
	const { diagnostics } = await nativeView(
		`import { state } from '@markless/core';
export function App() @{
	const s = state({ low: undefined as number | undefined, out: '' });
	<button onClick={() => { if ((s.low ?? null) === null) s.out = 'none'; }}>{s.out}</button>
}`,
		dataOnly,
	);
	expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
});

describe('a field steppers press', () => {
	const source = `import { shared, state } from '@markless/core';
function pageLanguage(): string | undefined {
	if (typeof document === 'undefined') return undefined;
	return document.documentElement.lang || undefined;
}
function shown(value: number | null): string {
	if (value === null) return '';
	return value.toLocaleString(pageLanguage());
}
const stepperState = shared(
	() => {
		const stepper = state({ value: 1, low: undefined as number | undefined, text: '1' });
		return {
			...stepper,
			settle(next: number | null) {
				stepper.value = next ?? 0;
				stepper.text = shown(next);
			},
		};
	},
	{ scope: 'subtree' },
);
export function Stepper() @{
	const stepper = stepperState();
	<main>
		<p>{stepper.text}</p>
		<input
			type="text"
			value={stepper.text}
			onKeydown={(event) => {
				if (event.key === 'Home') event.preventDefault();
				if (event.key === 'Home') stepper.settle(stepper.low ?? null);
			}}
		/>
	</main>
}`;

	it('runs a key handler its data cannot spell as JavaScript, with the method reading a page global only past a typeof test', async () => {
		const { payload, diagnostics } = await nativeView(source);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		const keydown = payload!.events.find((event) => event.event === 'keydown');
		const ops = payload!.handlers.find((handler) => handler.id === keydown?.handler)?.ops;
		expect(ops).toMatchObject([{ op: 'script', type: 'keydown' }]);
		expect(JSON.stringify(ops)).toMatch(/"settle":\{"method":"fn:/);
	});

	it('still refuses the method without the typeof test, as its JavaScript would read a page global', async () => {
		const { payload, diagnostics } = await nativeView(
			source.replace("if (typeof document === 'undefined') return undefined;\n", ''),
		);
		expect(payload).toBeNull();
		expect(diagnostics.some((diagnostic) => diagnostic.severity === 'error')).toBe(true);
	});
});

describe('overlays', () => {
	it("lets a handler's JavaScript read document.activeElement alone of the page, never while rendering", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Focus() @{
	let where = state('');
	const card = element<HTMLDivElement>();
	<main>
		<div el={card}><button onClick={() => { let held = false; for (const box of [card]) if (box?.contains(document.activeElement)) held = true; where = String(held); }}>Check</button></div>
		<p>{where}</p>
	</main>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.handlers[0]!.ops.map((op) => op.op)).toEqual(['script']);
		const other = await nativeView(`import { state } from '@markless/core';
export function Title() @{
	let title = state('');
	<button onClick={() => { for (const part of [document.title]) title = part; }}>{title}</button>
}`);
		expect(other.diagnostics.map((d) => d.message)).toEqual([
			'the click handler uses `document`: the web page, which a phone does not have',
		]);
	});

	it("runs a dismiss handler that keeps the event's detail as JavaScript, reading why and where the press landed", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Card() @{
	let open = state(false);
	let last = state('none');
	const opener = element<HTMLButtonElement>();
	<main>
		<button el={opener} onClick={() => (open = !open)}>Open</button>
		<div
			overlay
			hidden={open !== true}
			onDismiss={(event) => {
				const detail = event.detail;
				const pressed = detail.pressTarget;
				const onOpener = pressed !== undefined && opener !== undefined && opener.contains(pressed);
				last = onOpener ? detail.reason + ' on the opener' : detail.reason;
				if (!onOpener) open = false;
			}}
		><p>Body</p></div>
		<p>{last}</p>
	</main>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.handlers[1]?.ops).toEqual([
			{
				op: 'script',
				fn: expect.any(String),
				type: 'dismiss',
				bindings: expect.objectContaining({ opener: { elements: { literal: 'h1' } } }),
			},
		]);
	});

	it('refuses a member of a dismiss event a phone does not report; a click handler reads its press count', async () => {
		const { diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Card() @{
	let open = state(false);
	let last = state('none');
	<main>
		<button onClick={(event) => { const detail = event.detail; last = String(detail); }}>Open</button>
		<div overlay hidden={open !== true} onDismiss={(event) => { const detail = event.detail; last = String(event.timeStamp) + detail.reason; }}><p>Body</p></div>
		<p>{last}</p>
	</main>
}`);
		expect(
			diagnostics
				.filter((diagnostic) => diagnostic.severity === 'error')
				.map((d) => d.message),
		).toEqual([
			'the dismiss handler reads `event.timeStamp`, which a tap on a phone does not have',
		]);
	});

	it('lowers an overlay sheet: its mark, dismiss and pointer events, element values, focus and a module set its helpers keep', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
const pressing = new WeakSet<HTMLElement>();
function begin(box: HTMLElement | undefined, target: EventTarget | null) {
	if (!box) return;
	if (target === box) {
		pressing.add(box);
		return;
	}
	pressing.delete(box);
}
function finish(box: HTMLElement | undefined, target: EventTarget | null) {
	const was = box !== undefined && pressing.has(box);
	if (box) pressing.delete(box);
	return was && target === box;
}
export function Sheet() @{
	let shown = state(false);
	const panel = element<HTMLDivElement>();
	const opener = element<HTMLButtonElement>();
	<section>
		<button el={opener} onClick={() => (shown = true)}>Open</button>
		<div
			overlay
			el={panel}
			hidden={shown !== true}
			onDismiss={(event) => {
				if (event.detail.reason === 'escape' && panel !== undefined && panel.contains(document.activeElement)) opener?.focus();
				shown = false;
			}}
			onPointerdown={(event) => begin(panel, event.target)}
			onPointerup={(event) => {
				const done = finish(panel, event.target);
				if (done) shown = false;
			}}
		><p>Body</p></div>
	</section>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.nodes.find((node) => node.id === 'h2')).toMatchObject({
			element: 'div',
			attributes: { overlay: '' },
		});
		expect(payload!.events.map((event) => [event.host, event.event])).toEqual([
			['h1', 'activate'],
			['h2', 'dismiss'],
			['h2', 'pointerdown'],
			['h2', 'pointerup'],
		]);
		expect(payload!.cells).toContainEqual({
			id: 'module:src/App.tsrx#pressing',
			name: 'pressing',
			initial: [],
		});
		const ops = (event: number) => payload!.handlers[event]!.ops;
		expect(ops(1)).toEqual([
			{
				op: 'if',
				test: {
					logical: '&&',
					left: {
						logical: '&&',
						left: {
							binary: '===',
							left: { event: 'reason' },
							right: { literal: 'escape' },
						},
						right: { binary: '!==', left: { literal: 'h2' }, right: { literal: null } },
					},
					right: { contains: { literal: 'h2' }, node: { focused: true } },
				},
				whenTrue: [{ op: 'command', node: 'h1', command: 'focus' }],
				whenFalse: [],
			},
			{ op: 'assign', cell: 'state:shown', value: { literal: false } },
		]);
		const members = { cell: 'module:src/App.tsrx#pressing' };
		expect(JSON.stringify(ops(2))).toContain(
			JSON.stringify({ binary: '===', left: { event: 'target' }, right: { literal: 'h2' } }),
		);
		expect(JSON.stringify(ops(2))).toContain(
			JSON.stringify({
				method: 'concat',
				target: members,
				arguments: [{ array: [{ spread: false, value: { literal: 'h2' } }] }],
			}),
		);
		// The helper's value is left in a cell its ops write first, then read by the `if` after it.
		expect(ops(3)[0]).toEqual({
			op: 'assign',
			cell: 'handler:event:3/returned:0',
			value: { literal: null },
		});
		expect(ops(3).at(-1)).toEqual({
			op: 'if',
			test: { cell: 'handler:event:3/returned:0' },
			whenTrue: [{ op: 'assign', cell: 'state:shown', value: { literal: false } }],
			whenFalse: [],
		});
	});

	it('reads the overlay focus origin, instanceof and the document body as element values', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
function openerOf(layer: HTMLElement | undefined) {
	const seen = (layer as { __marklessOverlayFocusOrigin?: Element } | undefined)?.__marklessOverlayFocusOrigin;
	return seen instanceof HTMLElement && seen !== seen.ownerDocument.body ? seen : undefined;
}
export function Tray() @{
	let open = state(true);
	const layer = element<HTMLDivElement>();
	<div overlay el={layer} hidden={open !== true}>
		<button onClick={() => {
			open = false;
			openerOf(layer)?.focus();
		}}>Close</button>
	</div>
}`);
		expect(diagnostics).toEqual([]);
		const origin = { focusOrigin: { literal: 'h0' } };
		expect(payload!.handlers[0]!.ops).toEqual([
			{ op: 'assign', cell: 'state:open', value: { literal: false } },
			{
				op: 'command',
				command: 'focus',
				node: {
					if: {
						logical: '&&',
						left: { isElement: origin },
						right: { binary: '!==', left: origin, right: { literal: '#body' } },
					},
					whenTrue: origin,
					whenFalse: { literal: null },
				},
			},
		]);
	});

	it("keeps a hint surface's mark for the overlay stack, refuses one that follows state; a set method it has no lowering for runs as JavaScript", async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
const seen = new Set<string>();
export function Tip() @{
	let open = state(false);
	<div>
		<button onClick={() => { seen.clear(); open = true; }}>Show</button>
		<div overlay overlay-hint hidden={open !== true}>Tip</div>
	</div>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.nodes.find((node) => node.id === 'h2')).toMatchObject({
			attributes: { overlay: '', 'overlay-hint': '' },
		});
		const bound = await nativeView(`import { state } from '@markless/core';
export function Tip() @{
	let open = state(false);
	let hint = state(true);
	<div overlay overlay-hint={hint} hidden={open !== true}>Tip</div>
}`);
		expect(bound.diagnostics.map((d) => d.message)).toEqual([
			'`overlay-hint` that follows state; the overlay stack reads it once, when the surface shows, so write it bare',
		]);
	});
});

describe('selects', () => {
	const page = (markup: string) => `import { state } from '@markless/core';
export function Page() @{
	let size = state('M');
	let sent = state('');
${markup}
}`;

	it('lowers a select of listed options, their `selected` binding, and its place in a form', async () => {
		const { payload, diagnostics } = await nativeView(
			page(`	<form onSubmit={(event) => { event.preventDefault(); sent = String(new FormData(event.currentTarget).get('size')); }}>
		<select name="size" aria-label="Size">
			@for (const option of ['S', 'M']; key option) {
				<option value={option} selected={option === size}>{option}</option>
			}
		</select>
		<button>Send</button>
		<p>{sent}</p>
	</form>`),
		);
		expect(diagnostics).toEqual([]);
		const option = payload!.nodes.find(
			(node) => node.kind === 'element' && node.element === 'option',
		);
		expect(option).toMatchObject({
			parent: payload!.nodes.find(
				(node) => node.kind === 'element' && node.element === 'select',
			)!.id,
			bindings: [
				{ attribute: 'value', value: { item: 'repeat:0' } },
				{
					property: 'selected',
					value: {
						binary: '===',
						left: { item: 'repeat:0' },
						right: { cell: 'state:size' },
					},
				},
			],
		});
		expect(payload!.forms![0]!.fields).toEqual([{ node: 'h1', kind: 'select' }]);
	});

	it("runs a select's input handler when a choice changes it, reading the chosen value", async () => {
		const { payload, diagnostics } = await nativeView(
			page(`	<main>
		<select onInput={(event) => (sent = event.target.value)}>
			<option value="a">A</option>
			<option value="b">B</option>
		</select>
	</main>`),
		);
		expect(diagnostics).toEqual([]);
		expect(payload!.events).toEqual([
			{ host: 'h1', event: 'input', handler: expect.any(String) },
		]);
		expect(payload!.handlers[0]!.ops).toEqual([
			{ op: 'assign', cell: 'state:sent', value: { event: 'value' } },
		]);
	});

	it('refuses by name what a native select does not draw or run yet', async () => {
		const { payload, diagnostics } = await nativeView(
			page(`	<main>
		<select multiple onChange={() => (sent = 'x')}><option>A</option></select>
		<select value={size}><option selected>B</option><hr /></select>
		<select><option><b>C</b></option></select>
		<option>Loose</option>
		<form onSubmit={(event) => { event.preventDefault(); sent = 'y'; }}>
			<select name="r" required><option>D</option></select>
			<button>Send</button>
		</form>
	</main>`),
		);
		expect(payload).toBeNull();
		expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
			'the <select> h1 has `multiple`, a list box a native build does not draw yet',
			'the <select> h3 binds `value`; a native build chooses an option through its `selected`',
			'the <hr> h5 sits inside a <select>, which a native build shows only <option>s of',
			'the <b> h8 sits inside an <option>, which a native build shows only text of',
			'the <option> h9 is not inside a <select>, which a native build does not show yet',
			'the <select> h11 in the <form> h10 has `required`, which the web checks before a submit and no native host checks yet',
		]);
	});
});

describe('pointer events', () => {
	it('runs a handler that makes an event and dispatches it on an element as JavaScript, a KeyboardEvent too, whose keydown handler the build then keeps', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Raise() @{
	let hover = state('none');
	const box = element<HTMLDivElement>();
	<div>
		<div el={box} onPointerover={() => (hover = 'over')}>{hover}</div>
		<button onClick={() => { setTimeout(() => box?.dispatchEvent(new PointerEvent('pointerover', { bubbles: true })), 0); }}>Later</button>
		<button onClick={() => box?.dispatchEvent(new CustomEvent('dismiss', { detail: { reason: 'escape' } }))}>Close</button>
	</div>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.handlers.slice(1).map((handler) => handler.ops.map((op) => op.op))).toEqual(
			[['script'], ['script']],
		);
		const source = `import { element, state } from '@markless/core';
export function Keys() @{
	let heard = state('');
	const box = element<HTMLDivElement>();
	<div>
		<div el={box} onKeydown={(event) => (heard = event.key)}>{heard}</div>
		<button onClick={() => box?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }))}>Home</button>
	</div>
}`;
		const first = await nativeView(source);
		expect(first.diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual(
			[],
		);
		expect(first.raisesKeys).toBe(true);
		expect(first.payload!.events.map((event) => event.event)).toEqual(['activate']);
		const kept = await nativeView(source, { keyHandlers: true });
		expect(kept.raisesKeys).toBeUndefined();
		expect(kept.diagnostics).toEqual([]);
		expect(kept.payload!.events.map((event) => event.event)).toEqual(['keydown', 'activate']);
	});

	it("runs a pointer handler that keeps its event's elements as JavaScript, each element a proxy", async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Hover() @{
	let crossings = state(0);
	const box = element<HTMLDivElement>();
	<div
		el={box}
		onPointerover={(event) => {
			const came = event.relatedTarget as Node | null;
			for (const inside of [box]) if (inside !== undefined && came !== null && inside.contains(came)) return;
			if (event.target === event.currentTarget) crossings = crossings + 1;
		}}
	><span>Inside</span></div>
}`);
		expect(diagnostics.filter((diagnostic) => diagnostic.severity === 'error')).toEqual([]);
		expect(payload!.handlers[0]?.ops).toEqual([
			{
				op: 'script',
				fn: expect.any(String),
				type: 'pointerover',
				bindings: expect.objectContaining({ box: { elements: { literal: 'h0' } } }),
			},
		]);
	});

	it('lowers each pointer event a touch raises, the fields its handler reads, and capture', async () => {
		const { payload, diagnostics } =
			await nativeView(`import { element, state } from '@markless/core';
export function Drag() @{
	let x = state(0);
	let held = state(false);
	const track = element<HTMLDivElement>();
	<div
		el={track}
		onPointerdown={(event) => {
			track?.setPointerCapture(event.pointerId);
			held = track !== undefined && track.hasPointerCapture(event.pointerId);
		}}
		onPointermove={(event) => (x = event.clientX + event.clientY + event.timeStamp)}
		onPointerup={(event) => event.currentTarget.releasePointerCapture(event.pointerId)}
		onPointercancel={(event) => (held = event.isPrimary && event.pointerType === 'touch' && event.buttons === 0)}
		onPointerover={(event) => (held = event.relatedTarget === null)}
		onPointerout={() => (x = 0)}
		onPointerenter={() => (x = 1)}
		onPointerleave={() => (x = 2)}
	>{x}</div>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.events.map((event) => event.event)).toEqual([
			'pointerdown',
			'pointermove',
			'pointerup',
			'pointercancel',
			'pointerover',
			'pointerout',
			'pointerenter',
			'pointerleave',
		]);
		const ops = (event: number) => payload!.handlers[event]!.ops;
		expect(ops(0)).toEqual([
			{ op: 'capture', node: 'h0', pointer: { event: 'pointerId' } },
			{
				op: 'assign',
				cell: 'state:held',
				// `track !== undefined` on a bound handle is known when the app is built, so only the side that decides is kept.
				value: { captures: { literal: 'h0' }, pointer: { event: 'pointerId' } },
			},
		]);
		expect(ops(2)).toEqual([
			{
				op: 'capture',
				node: { event: 'currentTarget' },
				pointer: { event: 'pointerId' },
				release: true,
			},
		]);
		for (const field of ['clientX', 'clientY', 'timeStamp'])
			expect(JSON.stringify(ops(1))).toContain(JSON.stringify({ event: field }));
		for (const field of ['isPrimary', 'pointerType', 'buttons'])
			expect(JSON.stringify(ops(3))).toContain(JSON.stringify({ event: field }));
		expect(JSON.stringify(ops(4))).toContain(JSON.stringify({ event: 'relatedTarget' }));
	});

	it('gives a pointer handler that runs as JavaScript the touch fields and the elements it names', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Drag() @{
	let log = state('');
	<div
		onPointermove={(event) => {
			for (const part of [event.clientX, event.clientY, event.pointerId, event.pointerType]) log = log + part;
		}}
	>{log}</div>
}`);
		expect(diagnostics).toEqual([]);
		expect(payload!.handlers[0]!.ops.map((op) => op.op)).toEqual(['script']);
		const related = await nativeView(`import { state } from '@markless/core';
export function Drag() @{
	let log = state('');
	<div
		onPointerout={(event) => {
			for (const part of [event.relatedTarget]) log = log + String(part);
		}}
	>{log}</div>
}`);
		expect(related.diagnostics).toEqual([]);
		expect(related.payload!.handlers[0]!.ops.map((op) => op.op)).toEqual(['script']);
	});

	it('refuses by name a field a touch does not report yet', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Tilt() @{
	let p = state(0);
	<div onPointermove={(event) => (p = event.tiltX)}>{p}</div>
}`);
		expect(payload).toBeNull();
		expect(diagnostics.map((diagnostic) => diagnostic.message)).toEqual([
			'the pointermove handler reads `event.tiltX`, which a touch on a phone does not have',
		]);
	});
});

describe('context menu events', () => {
	const androidOnly = (where: string) => [
		'MARKLESS_NATIVE_ANDROID_ONLY',
		`the contextmenu handler on ${where} runs only on Android, which raises it for a long press as Chrome does; Safari on iOS raises none, so the iOS app never runs it`,
	];

	it('lowers a contextmenu handler to the long press Android raises, its point, and a preventDefault with nothing to prevent', async () => {
		const { payload, diagnostics } = await nativeView(
			`import { state } from '@markless/core';
export function Inbox() @{
	let picked = state('none');
	<main>
		<ul>
			<li onContextmenu={(event) => {
				event.preventDefault();
				picked = 'Milk at ' + event.clientX + ',' + event.clientY;
			}}>Milk</li>
		</ul>
		<p>{picked}</p>
	</main>
}`,
			dataOnly,
		);
		expect(diagnostics.map((d) => [d.code, d.message])).toEqual([androidOnly('<li> h2')]);
		expect(diagnostics[0]!.severity).toBe('warning');
		expect(payload!.events).toEqual([
			{ host: 'h2', event: 'contextmenu', handler: 'handler:event:0' },
		]);
		expect(payload!.handlers[0]!.ops).toEqual([
			{
				op: 'assign',
				cell: 'state:picked',
				value: {
					binary: '+',
					left: {
						binary: '+',
						left: {
							binary: '+',
							left: { literal: 'Milk at ' },
							right: { event: 'clientX' },
						},
						right: { literal: ',' },
					},
					right: { event: 'clientY' },
				},
			},
		]);
	});

	it('lowers another shape: a section whose handler names its event differently, never prevents, and one that runs as JavaScript', async () => {
		const { payload, diagnostics } = await nativeView(`import { state } from '@markless/core';
export function Board() @{
	let note = state('');
	let log = state('');
	<section>
		<article onContextmenu={(press) => (note = press.target === press.currentTarget ? 'own' : 'inner')}>
			<span>Card</span>
		</article>
		<div onContextmenu={(e) => {
			e.preventDefault();
			for (const part of [e.clientY, e.timeStamp]) log = log + part;
		}}>{log}</div>
		<em>{note}</em>
	</section>
}`);
		expect(diagnostics.map((d) => [d.code, d.message])).toEqual([
			androidOnly('<article> h1'),
			androidOnly('<div> h3'),
		]);
		expect(payload!.events.map((event) => [event.host, event.event])).toEqual([
			['h1', 'contextmenu'],
			['h3', 'contextmenu'],
		]);
		expect(payload!.handlers[0]!.ops).toEqual([
			{
				op: 'assign',
				cell: 'state:note',
				value: {
					if: {
						binary: '===',
						left: { event: 'target' },
						right: { event: 'currentTarget' },
					},
					whenTrue: { literal: 'own' },
					whenFalse: { literal: 'inner' },
				},
			},
		]);
		expect(payload!.handlers[1]!.ops.map((op) => op.op)).toEqual(['script']);
	});

	it('refuses by name a field a long press does not report yet', async () => {
		const source = `import { state } from '@markless/core';
export function Pressure() @{
	let p = state(0);
	<div onContextmenu={(event) => (p = event.pointerId)}>{p}</div>
}`;
		const data = await nativeView(source, dataOnly);
		expect(data.payload).toBeNull();
		expect(data.diagnostics.map((d) => d.message)).toContain(
			'the contextmenu handler reads `event.pointerId`, which a phone does not report yet',
		);
		const script = await nativeView(source);
		expect(script.payload).toBeNull();
		expect(script.diagnostics.map((d) => d.message)).toContain(
			'the contextmenu handler reads `event.pointerId`, which a long press on a phone does not have',
		);
		const element = await nativeView(`import { state } from '@markless/core';
export function Pressed() @{
	let log = state('');
	<div onContextmenu={(e) => {
		for (const part of [e.target]) log = log + String(part);
	}}>{log}</div>
}`);
		expect(element.payload).toBeNull();
		expect(element.diagnostics.map((d) => d.message)).toContain(
			'the contextmenu handler reads `event.target`, an element, which JavaScript on a phone cannot hold yet',
		);
	});

	it('draws a component by each name its file exports it under', async () => {
		const page = (used: string) =>
			`import Card, { Card as Named, Row } from './Card.tsrx';\nexport function App() @{ <main><${used} /></main> }`;
		const card = `export function First() @{ <i>first</i> }
export function Card() @{ <b>card</b> }
export const Row = Card;
export default Card;`;
		for (const used of ['Card', 'Named', 'Row']) {
			const { payload, diagnostics } = await payloadOf(
				{ 'src/Card.tsrx': card, 'src/App.tsrx': page(used) },
				'src/App.tsrx',
			);
			expect(diagnostics, used).toEqual([]);
			expect(JSON.stringify(payload!.nodes), used).toContain('"text":"card"');
		}
	});
});
