import { createRuntimeGraph } from '@markless/runtime';
import { expect, test } from 'vitest';
import { marklessNoteControlEdits } from '../src/control-edit-hold.ts';
import { applyDirectJournalEntries } from '../src/dom-journal-direct.ts';
import { runAsDispatchOwn } from '../src/event-current-target.ts';
import { marklessFieldAtEvent } from '../src/fns/field-at-event.ts';

// Handlers that always write in their own run note nothing: what the field paints answers the one that ran last.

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

/** `text` typed letter by letter before any handler ran, and what runs the handler of each event. */
function typedAhead(text: string, write: (value: string) => string) {
	const field = new Field();
	const graph = createRuntimeGraph({ cells: [{ graphNodeId: 'state:draft', value: '' }] });
	graph.subscribe({
		id: 'field',
		graphNodeId: 'state:draft',
		path: [],
		run: (value) => ({ type: 'setProp', locator: 'field', name: 'value', value }),
	});
	graph.subscribeJournal((entries) => void applyDirectJournalEntries(entries, () => field));
	const draft = (value: string) => graph.write({ graphNodeId: 'state:draft', value });
	const snapshots: Array<{ field: Field; at: { value: string }; next?: object }> = [];
	for (let length = 1; length <= text.length; length++) {
		const snapshot = { field, at: { value: text.slice(0, length) } };
		if (snapshots.length) snapshots.at(-1)!.next = snapshot;
		snapshots.push(snapshot);
	}
	/** A handler of the first event that writes nothing and still waits. */
	const waits = () => {
		const event = { type: 'keydown', target: field, __mF: snapshots[0] };
		void marklessFieldAtEvent({ event, graph } as never, () => new Promise(() => {}));
	};
	const handlers = snapshots.map((snapshot) => {
		const event = { type: 'input', target: field, __mF: snapshot };
		field.live = snapshot.at.value;
		const release = marklessNoteControlEdits(field, event);
		return () => {
			runAsDispatchOwn({ open: true }, () => marklessFieldAtEvent({ event, graph } as never, () => draft(write(field.value))));
			void Promise.resolve(graph.pendingFlush?.()).then(release);
		};
	});
	return { field, waits, handlers, draft, landed: async () => void (await graph.pendingFlush?.()) };
}

test('a clear lands right after the handlers of what was typed ahead of them', async () => {
	const { field, handlers, draft, landed } = typedAhead('xyz', (value) => value);
	for (const run of handlers) run();
	draft('');
	await landed();
	expect(field.live).toBe('');
});

test('a clear lands while a handler of the first letter still waits', async () => {
	const { field, waits, handlers, draft, landed } = typedAhead('xyz', (value) => value);
	waits();
	for (const run of handlers) run();
	await landed();
	await new Promise((done) => setTimeout(done));
	draft('');
	await landed();
	expect(field.live).toBe('');
});

test('what the last of them wrote is shown when one paint covers them all', async () => {
	const { field, handlers, landed } = typedAhead('xyz', (value) => value.toUpperCase());
	for (const run of handlers) run();
	await landed();
	expect(field.live).toBe('XYZ');
});

test('text whose handler has not run yet stays after what an earlier one wrote', async () => {
	const { field, handlers, landed } = typedAhead('xyz', (value) => value.toUpperCase());
	const seen: string[] = [];
	for (const run of handlers) {
		run();
		await landed();
		seen.push(field.live);
	}
	expect(seen).toEqual(['Xyz', 'XYz', 'XYZ']);
});
