// An edited block runs in a frame, so the page passes the frame its own document and window events of the types the code listens for.
import {
	PROTOCOL_PASSIVE_GLOBAL_EVENT_TYPES,
	protocolGlobalEvent,
	type ProtocolGlobalEventTarget,
} from '../../../../packages/serializer/src/protocol-global-events.ts';

type Forwarded = { target: ProtocolGlobalEventTarget; stop: AbortController };

/** Whether a key or text event comes from a field the reader is typing in, such as a block's editor. */
export function typedInField(event: Event): boolean {
	if (!(event instanceof KeyboardEvent) && !(event instanceof InputEvent)) return false;
	const target = event.target;
	return target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'));
}

/** The settable fields of `event` as an init dictionary, with its pointer position moved by `dx`, `dy`. */
export function eventInit(event: Event, view: Window, dx: number, dy: number): Record<string, unknown> {
	const init: Record<string, unknown> = {};
	for (const key in event) {
		const value = (event as unknown as Record<string, unknown>)[key];
		if (value === null || (typeof value !== 'object' && typeof value !== 'function')) init[key] = value;
	}
	if ('view' in event) init.view = view;
	if (typeof init.clientX === 'number') init.clientX = (init.clientX as number) - dx;
	if (typeof init.clientY === 'number') init.clientY = (init.clientY as number) - dy;
	return init;
}

/** Forwards the page's events named by relay records into `frame` while `live()` says the frame shows the result. */
export function forwardPageEvents(frame: HTMLIFrameElement, live: () => boolean, signal: AbortSignal) {
	const forwarded = new Map<string, Forwarded>();

	function forward(event: Event, target: ProtocolGlobalEventTarget): void {
		const view = frame.contentWindow;
		const document = frame.contentDocument;
		if (!live() || !view || !document || typedInField(event)) return;
		const rect = frame.getBoundingClientRect();
		const init = eventInit(event, view, rect.left + frame.clientLeft, rect.top + frame.clientTop);
		const kinds = view as unknown as Record<string, typeof Event | undefined>;
		const Kind = kinds[event.constructor.name] ?? kinds.Event!;
		const copy = new Kind(event.type, init);
		// A handler may run in a microtask after this dispatch, still before the page's default action.
		copy.preventDefault = () => {
			Event.prototype.preventDefault.call(copy);
			event.preventDefault();
		};
		(target === 'document' ? document : view).dispatchEvent(copy);
	}

	function listen(type: string, target: ProtocolGlobalEventTarget): void {
		const known = forwarded.get(type);
		// A document event bubbles on to the window, so one copy at the document reaches both kinds of owner.
		if (known && (known.target === 'document' || target === 'window')) return;
		known?.stop.abort();
		const stop = new AbortController();
		signal.addEventListener('abort', () => stop.abort(), { once: true, signal: stop.signal });
		forwarded.set(type, { target, stop });
		(target === 'document' ? globalThis.document : window).addEventListener(type, (event) => forward(event, target), {
			passive: PROTOCOL_PASSIVE_GLOBAL_EVENT_TYPES.includes(type),
			signal: stop.signal,
		});
	}

	return {
		/** Starts forwarding each record's event type; a record already forwarded is a no-op. */
		add(names: readonly string[]): void {
			for (const name of names) {
				const global = protocolGlobalEvent(name);
				if (global) listen(global.type, global.target);
			}
		},
	};
}
