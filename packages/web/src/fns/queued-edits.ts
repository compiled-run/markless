import { savedEdits } from '../control-edit-hold.ts';
import { CONTAINER_HANDLING_PROPERTY, type HandlingRoot } from '../event-current-target.ts';
import { CONTAINER_ATTRIBUTE } from './container-region.ts';
import type { FieldEvent } from './field-capture.ts';

type Lands = NonNullable<typeof savedEdits.lands>;

/** The rule of handlers that read their field, whenever their code loads. */
let fieldLands: Lands | undefined;

/** On a served page the events behind the first one wait in front of the runtime, so text typed meanwhile is only known there. */
export function installMarklessQueuedEdits(): void {
	if (savedEdits.lands === landsBesideQueued) return;
	fieldLands = savedEdits.lands;
	Object.defineProperty(savedEdits, 'lands', {
		get: () => landsBesideQueued,
		set: (lands: Lands) => (fieldLands = lands),
	});
}

const landsBesideQueued: Lands = (target, name, notes) => {
	const field = target as HTMLInputElement;
	const handled = notes?.map((note) => note.get('event') as FieldEvent);
	if (
		(name === 'value'
			? field.value !== field.defaultValue
			: name === 'checked' && field.checked !== field.defaultChecked) &&
		// What a handler of the field writes lands under the later text (field-at-event.ts).
		!handled?.some((event) => event?.__mF)
	)
		for (const event of ((
			field.closest?.(`[${CONTAINER_ATTRIBUTE}]`) as HandlingRoot | null | undefined
		)?.[CONTAINER_HANDLING_PROPERTY]?.keys() ?? []) as Iterable<Event>)
			if (
				event.target === field &&
				/^(?:input|change)$/.test(event.type) &&
				!handled?.includes(event)
			)
				return false;
	return fieldLands?.(target, name, notes);
};
