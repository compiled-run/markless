/**
 * A record for a document or window event is named `<target>.<type>`
 * (`document.keydown`, `window.resize`); no element event name contains the separator.
 */
export const PROTOCOL_GLOBAL_EVENT_SEPARATOR = '.';

/** Written on every element that owns a document or window record, naming them space-separated; a relay finds the owners still on the page by it. */
export const PROTOCOL_GLOBAL_EVENT_OWNER_ATTRIBUTE = 'm:g';

/** The two page-wide targets an element can own a listener on: `onDocumentKeyDown`, `onWindowResize`. */
export type ProtocolGlobalEventTarget = 'document' | 'window';

export function protocolGlobalEventName(target: ProtocolGlobalEventTarget, type: string): string {
	return target + PROTOCOL_GLOBAL_EVENT_SEPARATOR + type;
}

const GLOBAL_EVENT_PROP_PREFIXES = [
	['onDocument', 'document'],
	['onWindow', 'window'],
] as const;

/**
 * The page-wide target an `on*` prop listens on and the DOM type it names:
 * `onDocumentKeyDown` is `document` and `keydown`, `onWindowResize` is `window`
 * and `resize`. Undefined for an element's own event.
 */
export function protocolGlobalEventProp(prop: string):
	| {
			readonly target: ProtocolGlobalEventTarget;
			readonly type: string;
			/** The written prefix, `onDocument` or `onWindow`. */
			readonly prefix: string;
	  }
	| undefined {
	for (const [prefix, target] of GLOBAL_EVENT_PROP_PREFIXES) {
		const first = prop[prefix.length];
		if (prop.startsWith(prefix) && first !== undefined && first !== first.toLowerCase())
			return { target, type: protocolEventPropType(prop.slice(prefix.length)), prefix };
	}
	return undefined;
}

/** The DOM type an event prop names after its `on` (or `onDocument`/`onWindow`): `PointerDownCapture` is `pointerdown`. */
export function protocolEventPropType(spelled: string): string {
	let name = spelled;
	const lower = name.toLowerCase();
	if (name.endsWith('Capture') && lower !== 'gotpointercapture' && lower !== 'lostpointercapture') {
		name = name.slice(0, -7);
	}
	return name.toLowerCase();
}
