import { savedEdits } from '../control-edit-hold.ts';
import type { FieldEvent } from './field-capture.ts';

type Lands = NonNullable<typeof savedEdits.lands>;

/** The rule of handlers that read their field, whenever their code loads. */
let fieldLands: Lands | undefined;

const waiting = new WeakMap<object, Set<Event>>();

/** On a served page the events behind the first one wait in front of the runtime, so text typed meanwhile is only known there. */
export function installMarklessQueuedEdits(): void {
	if (savedEdits.lands === landsBesideQueued) return;
	fieldLands = savedEdits.lands;
	Object.defineProperty(savedEdits, 'lands', {
		get: () => landsBesideQueued,
		set: (lands: Lands) => (fieldLands = lands),
	});
}

/** Called by the page's event queue for each event it takes in, also one on an element the server did not send. */
export function marklessNoteQueuedEdit(event: Event, handled: Promise<unknown>): void {
	const field = event?.target;
	if (!field || !/^(?:input|change)$/.test(event.type)) return;
	const events = waiting.get(field) ?? new Set();
	waiting.set(field, events.add(event));
	const done = () => events.delete(event);
	handled.then(done, done);
}

const landsBesideQueued: Lands = (target, name, notes) => {
	const field = target as HTMLInputElement;
	if (
		name === 'value'
			? field.value !== field.defaultValue
			: name === 'checked' && field.checked !== field.defaultChecked
	)
		for (const event of waiting.get(field) ?? [])
			if (
				// What a handler of the field writes lands under the later text (field-at-event.ts).
				!notes?.some((note) => {
					const handled = note.get('event') as FieldEvent | undefined;
					return handled === event || handled?.__mF;
				})
			)
				return false;
	return fieldLands?.(target, name, notes);
};
