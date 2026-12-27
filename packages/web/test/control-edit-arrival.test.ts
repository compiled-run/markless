import { expect, test } from 'vitest';
import { emitQueuedResumeContainerEvent } from '../../bundler/src/source-module.ts';
import {
	marklessControlEditsRead,
	marklessControlWriteHeld,
	marklessNoteArrivingControlEdits,
	marklessNoteControlEdits,
} from '../src/control-edit-hold.ts';
import { marklessNoteQueuedEdit } from '../src/fns/queued-edits.ts';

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

/** The event queue of a served page whose first press is still handled, and the handler's turn for what waits behind it. */
function servedQueue() {
	const source = emitQueuedResumeContainerEvent(
		'export async function resumeContainerEvent(input) { return handle(input.event); }',
		{ censusRepair: false, holdsEdits: true },
	).replace('export function resumeContainerEvent', 'return function resumeContainerEvent');
	let finish!: () => void;
	const first = new Promise<void>((resolve) => (finish = resolve));
	const press = { type: 'click', target: {}, timeStamp: 1 };
	const handled: object[] = [];
	const enter = new Function('handle', 'marklessNoteQueuedEdit', source)(
		(event: object) => (event === press ? first : void handled.push(event)),
		marklessNoteQueuedEdit,
	) as (input: { root: object; event: object }) => Promise<void>;
	const root = {};
	let at = 1;
	void enter({ root, event: press });
	return {
		handled,
		finish,
		queue: (type: string, target: object) => enter({ root, event: { type, target, timeStamp: ++at } }),
	};
}
const emptied = { name: 'value', value: '' };

test('text whose input event waits behind the first press of a served page is held until its handler ran', async () => {
	const page = servedQueue();
	const input = field('typed');
	const done = page.queue('input', input);

	expect(marklessControlWriteHeld(input, emptied)).toBe(true);
	expect(page.handled).toEqual([]);
	page.finish();
	await done;
	expect(page.handled).toHaveLength(1);
	await Promise.resolve();
	expect(marklessControlWriteHeld(input, emptied)).toBe(false);
});

test('the key press ahead of a waiting input event does not let a write through', () => {
	const page = servedQueue();
	const input = field('typed');
	void page.queue('keydown', input);
	void page.queue('input', input);
	const release = marklessNoteControlEdits(input, { type: 'keydown', target: input });

	expect(marklessControlWriteHeld(input, emptied)).toBe(true);
	release();
});

test('a waiting event of another kind or of an untouched field holds nothing', () => {
	const page = servedQueue();
	const typed = field('typed');
	const untouched = field('');
	void page.queue('click', typed);
	void page.queue('input', untouched);

	expect(marklessControlWriteHeld(typed, emptied)).toBe(false);
	expect(marklessControlWriteHeld(untouched, { name: 'value', value: 'a' })).toBe(false);
});
