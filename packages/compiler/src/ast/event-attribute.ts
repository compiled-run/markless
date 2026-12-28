// Apart from `events.ts`, whose event tables a chunk thread has no use for.
import { EXIT_ATTRIBUTE_NAME } from '@markless/web/fns/update-moment-names';

/** Whether a JSX attribute names an event handler: `on` followed by an upper-case letter, as in `onClick` or `onBeforeRemove`. */
export function isEventAttribute(attribute: string): boolean {
	return (
		attribute === EXIT_ATTRIBUTE_NAME ||
		(attribute.startsWith('on') && attribute.length > 2 && attribute[2] === attribute[2]!.toUpperCase())
	);
}
