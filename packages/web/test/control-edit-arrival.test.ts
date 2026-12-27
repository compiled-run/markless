import { expect, test } from 'vitest';
import { emitQueuedResumeContainerEvent } from '../../bundler/src/source-module.ts';
import {
	marklessControlEditsRead,
	marklessControlWriteHeld,
	marklessNoteArrivingControlEdits,
	marklessNoteControlEdits,
	savedEdits,
} from '../src/control-edit-hold.ts';
import { installMarklessQueuedEdits, marklessNoteQueuedEdit } from '../src/fns/queued-edits.ts';

function field(value: string, defaultValue = '') {
	return { tagName: 'INPUT', value, defaultValue };
}

test('a flush that would rewind text typed before any handler read it is held until one does', () => {
	const input = field('typed');
	const event = { type: 'input', target: input };
	const release = marklessNoteArrivingControlEdits(event);

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(true);
	marklessControlEditsRead(event);
	expect(marklessControlWriteHeld(input, { name: 'value', value: 'typed' })).toBe(false);
	release();
});

test('an input event that carries no edit holds nothing back', () => {
	const input = field('');
	const event = { type: 'input', target: input };
	const release = marklessNoteArrivingControlEdits(event);

	expect(marklessControlWriteHeld(input, { name: 'value', value: 'a' })).toBe(false);
	release();
});

test('a value the runtime wrote is not mistaken for an edit', () => {
	const input = field('');
	expect(marklessControlWriteHeld(input, { name: 'value', value: 'a' })).toBe(false);
	input.value = 'a';
	const event = { type: 'input', target: input };
	const release = marklessNoteArrivingControlEdits(event);

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(false);
	release();
});

test('a key event never holds a write', () => {
	const input = field('typed');
	const release = marklessNoteArrivingControlEdits({ type: 'keyup', target: input });

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(false);
	release();
});

test('releasing the event lets the write through', () => {
	const input = field('typed');
	const release = marklessNoteArrivingControlEdits({ type: 'input', target: input });
	release();

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(false);
});

installMarklessQueuedEdits();

/** A field with events that wait in the queue of a served page, whose first press is still handled until `finish`. */
function queuedOn(value: string, types: ReadonlyArray<string>) {
	const source = emitQueuedResumeContainerEvent(
		'export async function resumeContainerEvent(input) { return handle(input.event); }',
		{ censusRepair: false, holdsEdits: true },
	).replace('export function resumeContainerEvent', 'return function resumeContainerEvent');
	let finish!: () => void;
	const first = new Promise<void>((resolve) => (finish = resolve));
	const press = { type: 'click', target: {}, timeStamp: 1 };
	const enter = new Function('handle', 'marklessNoteQueuedEdit', source)(
		(event: object) => (event === press ? first : undefined),
		marklessNoteQueuedEdit,
	) as (input: { root: object; event: object }) => Promise<void>;
	const root = {};
	const input = field(value);
	const events = types.map((type, at) => ({ type, target: input, timeStamp: at + 2 }));
	void enter({ root, event: press });
	const handled = Promise.all(events.map((event) => enter({ root, event })));
	return { input, events, finish, handled };
}

test('text whose input event still waits in front of the runtime is held until its handler ran', async () => {
	const { input, finish, handled } = queuedOn('typed', ['input']);

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(true);
	finish();
	await handled;
	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(false);
});

test('a handler that knows its field as it was at its event writes under the text still waiting', () => {
	const { input, events } = queuedOn('typed', ['keydown', 'input']);
	const release = marklessNoteControlEdits(input, { ...events[0], __mF: { field: input, at: { value: 'typed' } } });

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(false);
	release();
});

test('the key press ahead of a waiting input event does not let a write through', () => {
	const { input, events } = queuedOn('typed', ['keydown', 'input']);
	const release = marklessNoteControlEdits(input, events[0]);

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(true);
	release();
});

test('an input event the runtime has read holds nothing while its handler still waits', () => {
	const { input, events } = queuedOn('typed', ['input']);
	const release = marklessNoteControlEdits(input, events[0]);
	marklessNoteArrivingControlEdits(events[0]!);
	marklessControlEditsRead(events[0]!);

	expect(marklessControlWriteHeld(input, { name: 'value', value: '' })).toBe(false);
	release();
});

test('a waiting event of another kind or of an untouched field holds nothing', () => {
	expect(
		marklessControlWriteHeld(queuedOn('typed', ['click']).input, { name: 'value', value: '' }),
	).toBe(false);
	expect(
		marklessControlWriteHeld(queuedOn('', ['input']).input, { name: 'value', value: 'a' }),
	).toBe(false);
});

test('the rule of handlers that read their field still decides when nothing waits, also when their code loads later', () => {
	const asked: string[] = [];
	savedEdits.lands = (_target, name) => (asked.push(name), false);
	installMarklessQueuedEdits();

	expect(marklessControlWriteHeld(field('a', 'a'), { name: 'value', value: 'b' })).toBe(true);
	expect(asked).toEqual(['value']);
	savedEdits.lands = undefined;
	expect(marklessControlWriteHeld(field('a', 'a'), { name: 'value', value: 'b' })).toBe(false);
});
