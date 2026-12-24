import { fieldWrites } from '../control-edit-hold.ts';
import { currentDispatch } from '../event-current-target.ts';
import type { FieldElement, FieldEvent, FieldSnapshot } from './field-capture.ts';
import type { FieldProperty } from './field-properties.ts';

type HandlerGraph = Partial<
	Record<(typeof WRITES)[number], (operation: { readonly graphNodeId: string }) => unknown>
> & {
	readonly read: (graphNodeId: string) => unknown;
	readonly pendingFlush?: () => Promise<void> | undefined;
	readonly marklessPageGraph?: object;
};
type HandlerContext = {
	readonly event?: unknown;
	readonly graph?: object;
	readonly invokeSymbol?: (symbolId: string, context: HandlerContext) => unknown;
	readonly invokeCallback?: (symbolId: string, args: ReadonlyArray<unknown>) => unknown;
};
/** A field the visitor edited past a handler still running: `handler` is the one in its synchronous run. */
type EditedField = {
	readonly running: FieldSnapshot[];
	handler?: FieldSnapshot | undefined;
	/** The event the write being painted answers, or null when it answers none. */
	painting?: FieldSnapshot | null | undefined;
	readonly restore: () => void;
};
/** A state a handler wrote that the page has not painted yet, with the event it ran for. */
type UnpaintedWrite = { readonly event: FieldEvent; readonly stands: () => boolean };

const WRITES = ['write', 'update', 'call', 'delete', 'changed'] as const;
const edited = new WeakMap<object, EditedField>();
const unpainted = new Set<UnpaintedWrite>();
// Events whose handler's writes are all noted, so a write that is not noted is not theirs.
const named = new WeakSet<object>();
const handedOn = new WeakSet<object>();

fieldWrites.land = (target, name, running) => {
	const own = [...unpainted].reverse().find(({ event, stands }) => event.target === target && stands());
	const answered = (own?.event ?? running.findLast((event) => event && !named.has(event))) as FieldEvent | undefined;
	const seen = answered?.__mF;
	const field = edited.get(target);
	if (field) {
		field.painting = answered ? seen : null;
		// The write follows in this task, unless it is held.
		queueMicrotask(() => (field.painting = undefined));
	}
	// An edited field puts the write under the later edits itself.
	if (!answered || (field && seen)) return true;
	if (!field)
		for (let later = seen?.next; later; later = later.next)
			if (later.at[name as FieldProperty] !== seen!.at[name as FieldProperty]) return false;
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
	const event = context.event as FieldEvent | undefined;
	const graph = context.graph as HandlerGraph | undefined;
	const noting = event && graph?.pendingFlush ? { ...context, ...notesWrites(context, graph, event) } : context;
	const snapshot = event?.__mF;
	if (!snapshot) return run(noting);
	const { field } = snapshot;
	// Choosing another radio of the group clears this one without an event of its own.
	const { type, checked } = field as Partial<HTMLInputElement>;
	const unchosen = type === 'radio' && checked !== snapshot.at.checked;
	if (!snapshot.next && !unchosen && !edited.has(field)) return run(noting);
	const entry = edited.get(field) ?? editField(field, snapshot);
	const outer = entry.handler;
	entry.running.push(snapshot);
	entry.handler = snapshot;
	const leave = () => {
		entry.running.splice(entry.running.indexOf(snapshot), 1);
		if (!entry.running.length) entry.restore();
	};
	const flushed = () => graph?.pendingFlush?.();
	let result: Result | undefined;
	try {
		return (result = run(noting));
	} finally {
		entry.handler = outer;
		// The handler's own promise is reported by its dispatcher; here it only ends the hold.
		void Promise.allSettled([result, flushed()]).then(flushed).then(leave, leave);
	}
}

/** The handler's own graph, noting its event on every state it writes, also after an `await`. */
function notesWrites(context: HandlerContext, graph: HandlerGraph, event: FieldEvent): Partial<HandlerContext> {
	if (!handedOn.has(event)) named.add(event);
	// Widgets and routes are filed under the page's graph, which a copy must still name.
	const noting = { ...graph, marklessPageGraph: graph.marklessPageGraph ?? graph } as HandlerGraph;
	for (const method of WRITES)
		noting[method] = (operation) => {
			const result = graph[method]!(operation);
			const value = graph.read(operation.graphNodeId);
			const write = { event, stands: () => Object.is(graph.read(operation.graphNodeId), value) };
			unpainted.add(write);
			const painted = () => unpainted.delete(write);
			void Promise.resolve(graph.pendingFlush!()).then(painted, painted);
			return result;
		};
	// A callback writes through the page's graph, so from here on not every write of this event is noted.
	const handOn =
		<Args extends unknown[]>(invoke: (...args: Args) => unknown) =>
		(...args: Args) => {
			handedOn.add(event);
			named.delete(event);
			return invoke(...args);
		};
	const { invokeCallback, invokeSymbol } = context;
	return {
		graph: noting,
		...(invokeCallback && { invokeCallback: handOn(invokeCallback) }),
		...(invokeSymbol && {
			invokeSymbol: handOn((symbolId: string, called: HandlerContext) =>
				invokeSymbol(symbolId, called.graph === noting ? { ...called, graph } : called),
			),
		}),
	};
}

function editField(field: FieldElement, first: FieldSnapshot): EditedField {
	const native = Object.getPrototypeOf(field) as object;
	const shadowed: string[] = [];
	const shadow = (name: string, descriptor: PropertyDescriptor) => {
		shadowed.push(name);
		Object.defineProperty(field, name, { configurable: true, ...descriptor });
	};
	const entry: EditedField = {
		running: [],
		restore() {
			for (const name of shadowed) Reflect.deleteProperty(field, name);
			edited.delete(field);
		},
	};
	for (const property of Object.keys(first.at) as FieldProperty[]) {
		const read = () => Reflect.get(native, property, field) as unknown;
		const write = (value: unknown) => void Reflect.set(native, property, value, field);
		shadow(property, {
			get: () => (entry.handler ? entry.handler.at[property] : read()),
			set(value: unknown) {
				const live = read();
				const { painting } = entry;
				let writer = entry.handler ?? painting;
				if (!writer) {
					// Painted for no event of this field, or another control's handler: both mean the field as it stands.
					if (painting === null || currentDispatch()) return write(value);
					// Which running handler wrote the field itself after an `await` is unknown, so the visitor's text stays.
					if (entry.running.length > 1) return;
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
		});
	}
	for (const name of ['select', 'setSelectionRange'])
		shadow(name, {
			value(...range: unknown[]) {
				// The caret stays where the visitor's later edits put it.
				if (!entry.handler?.next) Reflect.get(native, name, field).apply(field, range);
			},
		});
	edited.set(field, entry);
	return entry;
}
