// The props `onBeforeUpdate`, `onAfterUpdate` and `onBeforeRemove` lower to these events.
export const BEFORE_UPDATE_EVENT_NAME = 'beforeupdate';
export const AFTER_UPDATE_EVENT_NAME = 'afterupdate';
export const EXIT_EVENT_NAME = 'exit';
export const BEFORE_UPDATE_ATTRIBUTE_NAME = 'onBeforeUpdate';
export const AFTER_UPDATE_ATTRIBUTE_NAME = 'onAfterUpdate';
/** The prop that hands an element Markless is about to remove to a function; it lowers to `EXIT_EVENT_NAME`. */
export const EXIT_ATTRIBUTE_NAME = 'onBeforeRemove';

/** Whether an event record is one of the moments Markless calls with positional arguments rather than a browser event object. */
export function isUpdateMomentEvent(eventName: string | undefined): boolean {
	return (
		eventName === BEFORE_UPDATE_EVENT_NAME ||
		eventName === AFTER_UPDATE_EVENT_NAME ||
		eventName === EXIT_EVENT_NAME
	);
}
