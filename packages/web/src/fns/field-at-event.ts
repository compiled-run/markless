import { currentDispatch } from '../event-current-target.ts';
import type { FieldElement, FieldEvent, FieldSnapshot } from './field-capture.ts';
import type { FieldProperty } from './field-properties.ts';

type HandlerContext = {
	readonly event?: unknown;
	readonly graph?: { readonly pendingFlush?: () => Promise<void> | undefined };
};
/** A field the visitor edited past a handler still running: `handler` is the one in its synchronous run. */
type EditedField = {
	readonly running: FieldSnapshot[];
	handler?: FieldSnapshot;
	readonly restore: () => void;
};

const edited = new WeakMap<FieldElement, EditedField>();
// An `<input>` type that is not listed holds text the visitor types into.
const PICKED_TYPE = /^(?:checkbox|color|date|datetime-local|month|radio|range|time|week)$/;

/**
 * Runs a handler with its event's field as it was at the event, when the visitor has edited it since.
 * What the handler and the flush after it write lands under those later edits, and in the later
 * events' snapshots, as if the handler had run before them.
 */
export function marklessFieldAtEvent<Context extends HandlerContext, Result>(
	context: Context,
	run: (context: Context) => Result,
): Result {
	const snapshot = (context.event as FieldEvent | undefined)?.__mF;
	if (!snapshot || (!snapshot.next && !edited.has(snapshot.field))) return run(context);
	const { field } = snapshot;
	const entry = edited.get(field) ?? editField(field, snapshot);
	const outer = entry.handler;
	entry.running.push(snapshot);
	entry.handler = snapshot;
	const leave = () => {
		entry.running.splice(entry.running.indexOf(snapshot), 1);
		if (entry.running.length) return;
		entry.restore();
		edited.delete(field);
	};
	const flushed = () => context.graph?.pendingFlush?.();
	let result: Result | undefined;
	try {
		return (result = run(context));
	} finally {
		entry.handler = outer;
		// The handler's own promise is reported by its dispatcher; here it only ends the hold.
		void Promise.allSettled([result, flushed()]).then(flushed).then(leave, leave);
	}
}

function editField(field: FieldElement, first: FieldSnapshot): EditedField {
	const native = Object.getPrototypeOf(field) as object;
	const properties = Object.keys(first.at) as FieldProperty[];
	const own = properties.map((property) => Object.getOwnPropertyDescriptor(field, property));
	const entry: EditedField = {
		running: [],
		restore() {
			properties.forEach((property, index) => {
				if (own[index]) Object.defineProperty(field, property, own[index]);
				else delete (field as unknown as Record<string, unknown>)[property];
			});
		},
	};
	for (const property of properties)
		Object.defineProperty(field, property, {
			configurable: true,
			enumerable: true,
			get: () =>
				entry.handler ? entry.handler.at[property] : Reflect.get(native, property, field),
			set(value: unknown) {
				const live = Reflect.get(native, property, field) as unknown;
				const writer = entry.handler ?? entry.running.at(-1)!;
				// Another control's handler means the field as it stands.
				if (!entry.handler && currentDispatch())
					return void Reflect.set(native, property, value, field);
				// Which running handler this flush answers is unknown, so the visitor's text stays.
				if (!entry.handler && entry.running.some((snapshot) => snapshot !== writer)) return;
				const base = writer.at[property];
				const written =
					typeof live === 'string'
						? String(value ?? '')
						: typeof live === 'boolean'
							? !!value
							: value;
				const over = (later: unknown) => editOver(field, property, base, later, written);
				for (let later = writer.next; later; later = later.next)
					later.at[property] = over(later.at[property]);
				writer.at[property] = written;
				const next = over(live);
				if (next !== live) Reflect.set(native, property, next, field);
			},
		});
	edited.set(field, entry);
	return entry;
}

/** `later` is `base` after the visitor's edits: the same edits made to `written` instead. */
function editOver(
	field: FieldElement,
	property: FieldProperty,
	base: unknown,
	later: unknown,
	written: unknown,
): unknown {
	if (later === base) return written;
	if (
		property !== 'value' ||
		typeof base !== 'string' ||
		typeof later !== 'string' ||
		typeof written !== 'string' ||
		field.localName === 'select' ||
		PICKED_TYPE.test((field as Partial<HTMLInputElement>).type ?? '')
	)
		return later;
	const shorter = Math.min(base.length, later.length);
	let head = 0;
	while (head < shorter && base[head] === later[head]) head++;
	let tail = 0;
	while (tail < shorter - head && base.at(-1 - tail) === later.at(-1 - tail)) tail++;
	const typed = later.slice(head, later.length - tail);
	const removed = base.length - tail - head;
	// An edit at the end stays at the end, whatever length the written text has.
	return tail
		? written.slice(0, head) + typed + written.slice(head + removed)
		: written.slice(0, Math.max(0, written.length - removed)) + typed;
}
