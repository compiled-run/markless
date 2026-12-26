import { marklessRepeatingTimer } from './repeating-timer.ts';

type QuietContext = Parameters<typeof marklessRepeatingTimer>[0];
type Listener = ((event: Event) => unknown) | { handleEvent(event: Event): unknown };
type Target = {
	addEventListener?: (type: string, listener: unknown, options?: unknown) => void;
	removeEventListener?: (type: string, listener: unknown, options?: unknown) => void;
};

const HANDLER_PROPERTIES = ['onmessage', 'onopen', 'onerror', 'onclose'] as const;

function nativeHandler(source: object, name: string): PropertyDescriptor | undefined {
	for (let owner = Object.getPrototypeOf(source); owner; owner = Object.getPrototypeOf(owner)) {
		const found = Object.getOwnPropertyDescriptor(owner, name);
		if (found) return found.set ? found : undefined;
	}
	return undefined;
}

/** Wraps an EventSource or WebSocket the author constructed: what its listeners write refreshes quietly, as a poll's tick does. */
export function marklessMessageSource<Source extends object>(context: QuietContext, source: Source): Source {
	const target = source as Target;
	const add = target.addEventListener;
	const remove = target.removeEventListener;
	if (!context.graph?.markQuietStart || typeof add !== 'function' || typeof remove !== 'function') return source;
	const quiet = new WeakMap<object, (event: Event) => unknown>();
	const wrap = (listener: unknown) => {
		if (!listener || (typeof listener !== 'function' && typeof listener !== 'object')) return listener;
		let wrapped = quiet.get(listener);
		if (!wrapped) {
			const run =
				typeof listener === 'function'
					? (listener as (event: Event) => unknown)
					: (event: Event) => (listener as Exclude<Listener, Function>).handleEvent(event);
			quiet.set(listener, (wrapped = marklessRepeatingTimer(context, run)));
		}
		return wrapped;
	};
	target.addEventListener = function (this: unknown, type, listener, options) {
		return add.call(this, type, wrap(listener), options);
	};
	target.removeEventListener = function (this: unknown, type, listener, options) {
		return remove.call(this, type, (listener && quiet.get(listener as object)) ?? listener, options);
	};
	for (const name of HANDLER_PROPERTIES) {
		const native = nativeHandler(source, name);
		if (!native) continue;
		let current: unknown = null;
		Object.defineProperty(source, name, {
			configurable: true,
			enumerable: true,
			get: () => current,
			set(listener: unknown) {
				current = listener;
				native.set!.call(source, typeof listener === 'function' ? wrap(listener) : listener);
			},
		});
	}
	return source;
}
