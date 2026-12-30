import { createRuntimeGraph } from '@markless/runtime';
import { afterEach, expect, test } from 'vitest';
import { marklessNoteControlEdits, savedEdits } from '../src/control-edit-hold.ts';
import { applyDirectJournalEntries } from '../src/dom-journal-direct.ts';
import { marklessFieldFollows } from '../src/fns/field-follows.ts';
import { marklessNumberHeld } from '../src/fns/number-field.ts';

// A handler that writes the state its field shows puts the field right, also when the state stays as it was.

afterEach(() => {
	savedEdits.fields = undefined;
	savedEdits.hold = undefined;
});

type Context = { readonly graph: { write(write: { graphNodeId: string; value: unknown }): unknown } };

/** A field that shows `state:shown`, and one run of its handler after `text` was typed. */
function page(start: unknown, field: { value: string; type?: string; validity?: { badInput: boolean } }) {
	const control = { tagName: 'INPUT', type: 'text', defaultValue: String(start), addEventListener() {}, ...field };
	const graph = createRuntimeGraph({
		cells: [
			{ graphNodeId: 'state:shown', value: start },
			{ graphNodeId: 'state:other', value: 0 },
		],
	});
	graph.subscribe({
		id: 'field',
		graphNodeId: 'state:shown',
		path: [],
		run: (value) => ({ type: 'setProp', locator: 'field', name: 'value', value, graphNodeId: 'state:shown' }),
	});
	graph.subscribeJournal((entries) => void applyDirectJournalEntries(entries, () => control));
	const handle = (event: object = {}) =>
		marklessFieldFollows({ event: { target: control, ...event }, element: control, graph } as never, 'value', [
			'state:shown',
		]) as Context;
	return { control, graph, handle };
}
const settled = () => new Promise((resolve) => setTimeout(resolve));
const store = (context: Context, value: unknown, graphNodeId = 'state:shown') => context.graph.write({ graphNodeId, value });

test('a write that leaves the state as it was puts the field back', async () => {
	const { control, handle } = page('10', { value: '100' });
	store(handle(), '10');
	await settled();
	expect(control.value).toBe('10');
});

test('it goes back to what was painted last, not to what the page was drawn with', async () => {
	const { control, graph, handle } = page('a', { value: 'a' });
	graph.write({ graphNodeId: 'state:shown', value: 'b' });
	await settled();
	control.value = 'b ';
	store(handle(), 'b');
	await settled();
	expect(control.value).toBe('b');
});

test('a write after a wait counts too', async () => {
	const { control, handle } = page('10', { value: '100' });
	const context = handle();
	await settled();
	expect(control.value).toBe('100');
	store(context, '10');
	await settled();
	expect(control.value).toBe('10');
});

test.each([
	['nothing', () => {}],
	['another state', (context: Context) => void store(context, 1, 'state:other')],
])('what was typed stays when the handler writes %s', async (_, run) => {
	const { control, handle } = page('10', { value: '100' });
	run(handle());
	await settled();
	expect(control.value).toBe('100');
});

test('text typed since stays', async () => {
	const { control, handle } = page('a', { value: 'a ' });
	store(handle(), 'a');
	control.value = 'a b';
	await settled();
	expect(control.value).toBe('a b');
});

test('text a later event of the same field carries stays', async () => {
	const { control, handle } = page('a', { value: 'a b' });
	store(handle({ __mF: { at: { value: 'a ' }, next: { at: { value: 'a b' } } } }), 'a');
	await settled();
	expect(control.value).toBe('a b');
});

test.each([
	['text an input method is composing', 'a', { value: 'ab' }, { isComposing: true }],
	['half a number', 5, { value: '', type: 'number', validity: { badInput: true } }, {}],
	['another spelling of the number', 1, { value: '1.0', type: 'number' }, {}],
	['another spelling of a number in a text field', 1, { value: '1.' }, {}],
	['an empty field for no number', NaN, { value: '', type: 'number' }, {}],
] as const)('%s stays', async (_, start, field, event) => {
	const { control, handle } = page(start, field);
	store(handle(event), start);
	await settled();
	expect(control.value).toBe(field.value);
});

test('text a composition ends with goes back once it is over', async () => {
	let over = () => {};
	const { control, handle } = page('10', { value: '10日本' });
	control.addEventListener = ((type: string, run: () => void) => void (type === 'compositionend' && (over = run))) as never;
	store(handle({ isComposing: true }), '10');
	await settled();
	expect(control.value).toBe('10日本');
	over();
	await settled();
	expect(control.value).toBe('10');
});

test('text goes back when the handler writes only after the composition ended', async () => {
	const over = new Set<() => void>();
	const { control, handle } = page('10', { value: '10日本' });
	control.addEventListener = ((_: string, run: () => void) => void over.add(run)) as never;
	const context = handle({ isComposing: true });
	for (const run of over) run();
	over.clear();
	await settled();
	store(context, '10');
	await settled();
	expect(control.value).toBe('10');
});

test('a refused radio button gives the mark back in its own shadow tree only', async () => {
	const radio = (value: string) => ({ tagName: 'INPUT', type: 'radio', name: 'size', form: null, defaultChecked: true, checked: false, value });
	const inside = radio('s');
	const outside = radio('s');
	const { control, graph } = page('s', { value: 'm' });
	Object.assign(control, radio('m'), {
		defaultChecked: false,
		checked: true,
		ownerDocument: { querySelectorAll: () => [outside] },
		getRootNode: () => ({ querySelectorAll: () => [inside, control] }),
	});
	const context = marklessFieldFollows({ event: { target: control }, element: control, graph } as never, 'checked', ['state:shown']) as Context;
	store(context, 's');
	await settled();
	expect([control, inside, outside].map((field) => (field as { checked?: boolean }).checked)).toEqual([false, true, false]);
});

test.each([
	['the option the page was drawn with', [{ value: 'a' }, { value: 'b', defaultSelected: true }], 'b'],
	['the first option when none was', [{ value: 'a' }, { value: 'b' }], 'a'],
])('a select goes back to %s', async (_, options, shown) => {
	const { control, handle } = page(shown, { value: 'c' });
	Object.assign(control, { tagName: 'SELECT', type: 'select-one', options: [...options, { value: 'c' }], defaultValue: undefined });
	store(handle(), shown);
	await settled();
	expect(control.value).toBe(shown);
});

test('a select whose state is 0 does not stay on its empty option', async () => {
	const { control, handle } = page(0, { value: '' });
	Object.assign(control, { tagName: 'SELECT', type: 'select-one', options: [{ value: '' }, { value: '0', defaultSelected: true }], defaultValue: undefined });
	store(handle(), 0);
	await settled();
	expect(control.value).toBe('0');
});

// The write of a state that did change, for a field that may show a number.
test.each([
	['12.', 12, '12.'],
	['1.0', 1, '1.0'],
	['12,5', 12.5, '12,5'],
	['-', 0, '-'],
	['1e', 0, '1e'],
	['100', 10, '10'],
	['', 0, ''],
	['', 5, '5'],
	['abc', 0, '0'],
])('a field that reads %s and is given %s shows %s while it is typed in, and the state once it is left', async (typed, value, shown) => {
	const leave: Array<(event: unknown) => void> = [];
	let left = false;
	const field = {
		tagName: 'INPUT',
		type: 'text',
		defaultValue: '5',
		value: typed,
		matches: () => !left,
		addEventListener: (_type: string, run: (event: unknown) => void) => void leave.push(run),
	};
	const write = (event: object | undefined) => {
		const release = marklessNoteControlEdits(field, event);
		if (!marklessNumberHeld(field, value))
			applyDirectJournalEntries([{ type: 'setProp', locator: 'field', name: 'value', value }], () => field);
		release();
	};
	write({ type: 'input' });
	expect(String(field.value)).toBe(shown);
	for (const run of leave) run({ target: field });
	expect(String(field.value)).toBe(String(value));

	field.value = typed;
	left = true;
	write({ type: 'input' });
	expect(String(field.value)).toBe(String(value));
});
