import { savedEdits } from '../control-edit-hold.ts';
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
	handler?: FieldSnapshot | undefined;
	/** The one that ran last, which may have ended while an earlier one still waits. */
	last?: FieldSnapshot;
	/** The event the write about to be painted answers. */
	painting?: FieldSnapshot | undefined;
	readonly restore: () => void;
};

export const edited = new WeakMap<object, EditedField>();

// A handler that may write later than its own run, or not every time, notes its writes instead (field-writes.ts).
savedEdits.lands = (target) => {
	const field = edited.get(target);
	return field && !!(field.painting = field.last);
};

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
	// Choosing another radio of the group clears this one without an event of its own.
	if (!snapshot || (!snapshot.next && (snapshot.field as Partial<HTMLInputElement>).type !== 'radio' && !edited.has(snapshot.field)))
		return run(context);
	const { field } = snapshot;
	const entry = edited.get(field) ?? editField(field, snapshot);
	const outer = entry.handler;
	entry.running.push(snapshot);
	entry.handler = entry.last = snapshot;
	const leave = () => {
		entry.running.splice(entry.running.indexOf(snapshot), 1);
		if (!entry.running.length) entry.restore();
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
	const shadows: PropertyDescriptorMap = {};
	const entry: EditedField = {
		running: [],
		restore() {
			for (const name in shadows) delete (field as typeof field & Record<string, unknown>)[name];
			edited.delete(field);
		},
	};
	for (const property of Object.keys(first.at) as FieldProperty[]) {
		const read = () => Reflect.get(native, property, field) as unknown;
		const write = (value: unknown) => void Reflect.set(native, property, value, field);
		shadows[property] = {
			configurable: true,
			get: () => (entry.handler ? entry.handler.at[property] : read()),
			set(value: unknown) {
				const live = read();
				let writer = entry.handler ?? entry.painting;
				entry.painting = undefined;
				if (!writer) {
					// Another control's handler means the field as it stands.
					if (currentDispatch()) return write(value);
					// Which running handler wrote the field itself after an `await` is unknown, so the visitor's text stays.
					if (entry.running[1]) return;
					writer = entry.running[0]!;
				}
				const base = writer.at[property];
				const written = typeof live === 'string' ? String(value ?? '') : value;
				// Only a control with a caret holds typed text; any other keeps the visitor's later pick.
				const typed =
					property === 'value' && Reflect.get(native, 'selectionStart', field) != null;
				const over = (later: unknown) =>
					later === base
						? written
						: typed && (later as string).startsWith(base as string)
							? written + (later as string).slice((base as string).length)
							: later;
				for (let later = writer.next; later; later = later.next)
					later.at[property] = over(later.at[property]);
				writer.at[property] = written;
				const next = over(live);
				if (next !== live) write(next);
			},
		};
	}
	for (const name of ['select', 'setSelectionRange'])
		shadows[name] = {
			configurable: true,
			value(...range: unknown[]) {
				// The caret stays where the visitor's later edits put it.
				if (!entry.handler?.next) Reflect.get(native, name, field).apply(field, range);
			},
		};
	Object.defineProperties(field, shadows);
	edited.set(field, entry);
	return entry;
}
