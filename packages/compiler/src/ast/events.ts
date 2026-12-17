import {
	protocolEventPropType,
	protocolGlobalEventName,
	protocolGlobalEventProp,
	type ProtocolGlobalEventTarget,
} from '@markless/serializer/protocol-global-events';
import { DOCUMENT_EVENT_TYPES, WINDOW_EVENT_TYPES } from './global-event-types.generated.ts';
import { EXIT_ATTRIBUTE_NAME, EXIT_EVENT_NAME } from '@markless/web/fns/update-moment-names';

/** Whether a JSX attribute names an event handler: `on` followed by an upper-case letter, as in `onClick` or `onBeforeRemove`. */
export function isEventAttribute(attribute: string): boolean {
	return (
		attribute === EXIT_ATTRIBUTE_NAME ||
		(attribute.startsWith('on') && attribute.length > 2 && attribute[2] === attribute[2]!.toUpperCase())
	);
}

/** The page-wide target and DOM type an `on*` attribute names, undefined for an element's own event. */
export const globalEventAttribute = protocolGlobalEventProp;

/** Whether `type` is a DOM event that reaches `target`: dispatched at it, or bubbling up to it. */
export function isGlobalEventType(target: ProtocolGlobalEventTarget, type: string): boolean {
	return (target === 'document' ? DOCUMENT_EVENT_TYPES : WINDOW_EVENT_TYPES).has(type);
}

const BUBBLING_COUNTERPART: Readonly<Record<string, readonly [type: string, spelled: string]>> = {
	focus: ['focusin', 'FocusIn'],
	blur: ['focusout', 'FocusOut'],
	mouseenter: ['mouseover', 'MouseOver'],
	mouseleave: ['mouseout', 'MouseOut'],
	pointerenter: ['pointerover', 'PointerOver'],
	pointerleave: ['pointerout', 'PointerOut'],
};

/**
 * The prop to write instead of a document or window prop whose event never reaches its target:
 * the bubbling form on the same target (`onDocumentFocus` is `onDocumentFocusIn`), or the same
 * event on the other target (`onDocumentResize` is `onWindowResize`).
 */
export function globalEventAlternative(
	attribute: string,
):
	| { readonly attribute: string; readonly type: string; readonly reason: 'bubbles' | 'other-target' }
	| undefined {
	const global = globalEventAttribute(attribute);
	if (!global) return undefined;
	const counterpart = BUBBLING_COUNTERPART[global.type];
	if (counterpart && isGlobalEventType(global.target, counterpart[0]))
		return { attribute: global.prefix + counterpart[1], type: counterpart[0], reason: 'bubbles' };
	const other = global.target === 'document' ? 'window' : 'document';
	if (isGlobalEventType(other, global.type))
		return {
			attribute: (other === 'document' ? 'onDocument' : 'onWindow') + attribute.slice(global.prefix.length),
			type: global.type,
			reason: 'other-target',
		};
	return undefined;
}

/** The event an `on*` attribute listens to: `onPointerDownCapture` is `pointerdown`, `onDocumentKeyDown` is `document.keydown`. */
export function normalizeEventName(attribute: string): string {
	if (attribute === EXIT_ATTRIBUTE_NAME) return EXIT_EVENT_NAME;
	const global = globalEventAttribute(attribute);
	if (global) return protocolGlobalEventName(global.target, global.type);
	return protocolEventPropType(attribute.slice(2));
}
