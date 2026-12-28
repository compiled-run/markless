import { createRuntimeGraph } from '@markless/runtime';
import { afterEach, expect, test } from 'vitest';
import { marklessNoteControlEdits, savedEdits } from '../src/control-edit-hold.ts';
import { applyDirectJournalEntries } from '../src/dom-journal-direct.ts';
import { runAsDispatchOwn } from '../src/event-current-target.ts';
import { savedEditParts } from '../src/fns/async-refresh.ts';
import { marklessFieldAtEvent } from '../src/fns/field-at-event.ts';
import { marklessNoteFieldWrites } from '../src/fns/field-writes.ts';
import { registerWriteRefresh } from '../src/resume-return-reask.ts';

// A write to a field lands, unless it answers text the person has changed since; then their text stays.

class Field {
	readonly tagName = 'INPUT';
	live = '';
	get selectionStart() {
		return 0;
	}
	get value() {
		return this.live;
	}
	set value(text: string) {
		this.live = text;
	}
}
type Context = { readonly graph: { write(write: { graphNodeId: string; value: unknown }): unknown } };

const releases: Array<() => void> = [];
afterEach(() => {
	for (const release of releases.splice(0)) release();
	savedEdits.fields = undefined;
	savedEdits.hold = undefined;
});

/** A field that shows `state:draft`, and a dispatch of an event on it as the page runs one. */
function page(start = '') {
	const field = new Field();
	field.live = start;
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:draft', value: start }] });
	graph.subscribe({
		id: 'field',
		graphNodeId: 'state:draft',
		path: [],
		run: (value) => ({ type: 'setProp', locator: 'field', name: 'value', value, graphNodeId: 'state:draft' }),
	});
	graph.subscribeJournal((entries) => void applyDirectJournalEntries(entries, () => field));
	let last: { next?: object } | undefined;
	const typed = (text: string) => {
		field.live = text;
		const snapshot = { field, at: { value: text } };
		if (last) last.next = snapshot;
		last = snapshot;
		return { type: 'input', target: field, __mF: snapshot };
	};
	const handle = (event: object, run: (context: Context) => unknown, compiled = true) => {
		const release = marklessNoteControlEdits(field, event);
		const context = { event, graph } as never;
		const result = runAsDispatchOwn({ open: true }, () =>
			compiled ? marklessFieldAtEvent(marklessNoteFieldWrites(context), run as never) : run(context),
		);
		const done = Promise.resolve(result).then(() => graph.pendingFlush?.()).then(release);
		return done;
	};
	const draft = (context: Context, value: string) => context.graph.write({ graphNodeId: 'state:draft', value });
	const landed = () => graph.pendingFlush?.() ?? Promise.resolve();
	return { field, graph, typed, handle, draft, landed };
}
const gate = () => {
	let open = () => {};
	const opened = new Promise<void>((resolve) => (open = resolve));
	return { open, opened };
};

test.each([
	['wrote the state before it waited', true],
	['only waits', false],
])('a clear lands while each handler of earlier typing %s', async (_, writes) => {
	const { field, graph, typed, handle, draft, landed } = page();
	const answer = gate();
	const events = ['x', 'xy', 'xyz'].map(typed);
	for (const event of events)
		void handle(event, async (context) => {
			if (writes) draft(context, event.__mF.at.value);
			await answer.opened;
		});
	await landed();
	expect(field.live).toBe('xyz');
	if (!writes) graph.write({ graphNodeId: 'state:draft', value: 'xyz' });
	await landed();
	graph.write({ graphNodeId: 'state:draft', value: '' });
	await landed();
	expect(field.live).toBe('');
	answer.open();
});

test('a clear lands beside handlers that ran as they were typed', async () => {
	const { field, graph, typed, handle, draft, landed } = page();
	const answer = gate();
	for (const text of ['x', 'xy']) {
		void handle(typed(text), async (context) => {
			draft(context, text);
			await answer.opened;
		});
		await landed();
	}
	graph.write({ graphNodeId: 'state:draft', value: '' });
	await landed();
	expect(field.live).toBe('');
	answer.open();
});

test('what each waiting handler writes after its await goes under the later text', async () => {
	const { field, typed, handle, draft } = page();
	const answers = [gate(), gate(), gate()];
	const seen: string[] = [];
	const done = ['x', 'xy', 'xyz'].map(typed).map((event, at) =>
		handle(event, async (context) => {
			await answers[at]!.opened;
			draft(context, event.__mF.at.value.toUpperCase());
		}),
	);
	for (const [at, answer] of answers.entries()) {
		answer.open();
		await done[at];
		seen.push(field.live);
	}
	expect(seen).toEqual(['Xyz', 'XYz', 'XYZ']);
});

test('a handler that cannot be told apart from another writer leaves the text', async () => {
	const { field, graph, typed, handle, landed } = page();
	const answer = gate();
	const events = ['x', 'xy'].map(typed);
	void handle(events[0]!, () => answer.opened, false);
	void handle(events[1]!, () => answer.opened);
	graph.write({ graphNodeId: 'state:draft', value: 'other' });
	await landed();
	expect(field.live).toBe('xy');
	answer.open();
});

test('after a save, only a loaded value is kept off a field typed in meanwhile', async () => {
	const { field, graph, typed, handle, landed } = page();
	const loaded = { withInputs: ([id]: string[]) => (id === 'computed:note' ? [{}] : []) };
	releases.push(registerWriteRefresh({ ...graph, asyncPlane: () => loaded } as never, new Map() as never));
	Object.assign(savedEdits, savedEditParts, { fields: new Set([field]) });
	field.live = 'typed';
	// An unrelated handler still waits, which says nothing about whose write this is.
	const answer = gate();
	void handle({ type: 'click', target: {} }, () => answer.opened, false);
	const paint = (graphNodeId: string | undefined, value: string) =>
		applyDirectJournalEntries([{ type: 'setProp', locator: 'field', name: 'value', value, ...(graphNodeId && { graphNodeId }) }], () => field);
	paint('computed:note', 'saved');
	expect(field.live).toBe('typed');
	paint('prop:text', 'from a prop');
	expect(field.live).toBe('from a prop');
	// The build names no value that cannot be a loaded one.
	paint(undefined, '');
	expect(field.live).toBe('');
	answer.open();
	void typed;
	await landed();
});

test.each(['invoke', 'read', 'prop', 'props'] as const)("text typed after an event stays when the component's callback writes the state (%s)", async (route) => {
	const { field, graph, typed, draft } = page('A');
	const events = ['Ab', 'Abc'].map(typed);
	const seen: string[] = [];
	for (const event of events) {
		const release = marklessNoteControlEdits(field, event);
		const invoke = (_: string, [text]: ReadonlyArray<unknown>) => draft({ graph }, text as string);
		const capture = { invoke, read: () => (text: string) => invoke('onText', [text]) };
		const props = { onText: capture.read() };
		graph.write({ graphNodeId: 'c0:prop:props', value: props });
		marklessFieldAtEvent(marklessNoteFieldWrites({ event, graph, capture }), (context) => {
			if (route === 'invoke') context.capture.invoke('onText', [field.value]);
			else if (route === 'read') context.capture.read()(field.value);
			else if (route === 'prop') (context.graph.read('c0:prop:props', ['onText']) as typeof props.onText)(field.value);
			else (context.graph.read('c0:prop:props') as typeof props).onText(field.value);
		});
		await graph.pendingFlush?.();
		release();
		seen.push(field.live);
	}
	expect(seen).toEqual(['Abc', 'Abc']);
	expect(graph.read('state:draft')).toBe('Abc');
});
