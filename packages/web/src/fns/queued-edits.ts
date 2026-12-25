import { arrived, edited, savedEdits } from '../control-edit-hold.ts';
import { CONTAINER_HANDLING_PROPERTY, type HandlingRoot } from '../event-current-target.ts';
import { CONTAINER_ATTRIBUTE } from './container-region.ts';
import type { FieldEvent } from './field-capture.ts';

/** On a served page the events behind the first one wait in front of the runtime, so text typed meanwhile is only known there. */
export function installMarklessQueuedEdits(): void {
	savedEdits.queued = (target, name, value, notes) => {
		if (target[name] === value || !edited(target)) return false;
		// What a handler of the field writes lands under the later text (field-at-event.ts).
		if (notes?.some((note) => (note.get('event') as FieldEvent | undefined)?.__mF)) return false;
		const root = (target as unknown as Element).closest?.(`[${CONTAINER_ATTRIBUTE}]`) as HandlingRoot | null | undefined;
		for (const event of (root?.[CONTAINER_HANDLING_PROPERTY]?.keys() ?? []) as Iterable<Event>)
			if ((event.target as unknown) === target && /^(?:input|change)$/.test(event.type) && !arrived.has(event)) return true;
		return false;
	};
}
