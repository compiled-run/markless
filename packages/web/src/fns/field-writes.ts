import { savedEdits, type ControlNote } from '../control-edit-hold.ts';
import { PROTOCOL_PROPS_GRAPH_NODE_ID as PROPS } from '../../../serializer/src/protocol/constants.ts';
import { edited } from './field-at-event.ts';
import type { FieldElement, FieldEvent } from './field-capture.ts';
import type { FieldProperty } from './field-properties.ts';

// Loaded by a handler that may write the state its field shows after an `await`, only at times, or out of the build's sight.

type NotingGraph = Partial<
	Record<(typeof WRITES)[number], (operation: { readonly graphNodeId: string }) => unknown>
> & {
	readonly read: (graphNodeId: string, path?: ReadonlyArray<string>) => unknown;
	readonly pendingFlush?: () => Promise<void> | undefined;
	readonly marklessPageGraph?: object;
};
type NotingContext = {
	readonly event?: unknown;
	readonly graph?: object;
	readonly invokeSymbol?: (symbolId: string, context: NotingContext) => unknown;
	readonly invokeCallback?: (symbolId: string, args: ReadonlyArray<unknown>) => unknown;
	/** The props of the component the handler stands in, its callbacks among them. */
	readonly capture?: {
		readonly read: (slotId: string) => unknown;
		readonly invoke: (slotId: string, args: ReadonlyArray<unknown>) => unknown;
	};
};
/** A state a handler wrote that the page has not painted yet, with the event it ran for. */
type UnpaintedWrite = { readonly event: FieldEvent; readonly stands: () => boolean };

const WRITES = ['write', 'update', 'call', 'delete', 'changed'] as const;
const unpainted = new Set<UnpaintedWrite>();
// Events whose handler's writes are all noted, so a write that is not noted is not theirs.
const named = new WeakSet<object>();
const handedOn = new WeakSet<object>();

const running = (notes: ReadonlyArray<ControlNote> | undefined) =>
	notes?.map((note) => note.get('event') as FieldEvent | undefined).findLast((event) => event && !named.has(event));

savedEdits.lands = (target, name, notes) => {
	const own = [...unpainted].reverse().find(({ event, stands }) => event.target === target && stands());
	const answered = own?.event ?? running(notes);
	const seen = answered?.__mF;
	const field = edited.get(target);
	// A write that answers no event of the field means it as it stands.
	if (field && name in field.running[0]!.at)
		field.painting = answered ? seen : { field: target as FieldElement, at: { [name]: Reflect.get(target, name) } };
	// An edited field puts the write under the later edits itself.
	if (!answered || (field && seen)) return true;
	if (!field)
		for (let later = seen?.next; later; later = later.next)
			if (later.at[name as FieldProperty] !== seen!.at[name as FieldProperty]) return false;
};

/** A handler's context whose graph notes its event on every state it writes, also after an `await`. */
export function marklessNoteFieldWrites<Context extends NotingContext>(context: Context): Context {
	const event = context.event as FieldEvent | undefined;
	const graph = context.graph as NotingGraph | undefined;
	if (!event || !graph?.pendingFlush) return context;
	if (!handedOn.has(event)) named.add(event);
	// A callback writes through the page's graph, so from here on not every write of this event is noted.
	const handEventOn = () => {
		handedOn.add(event);
		named.delete(event);
	};
	const handOn =
		<Args extends unknown[]>(invoke: (...args: Args) => unknown) =>
		(...args: Args) => {
			handEventOn();
			return invoke(...args);
		};
	const callable = (value: unknown) => (typeof value === 'function' ? handOn(value as (...args: unknown[]) => unknown) : value);
	const noting = {
		...graph,
		// Props read whole hold callbacks that are called out of sight.
		read(graphNodeId, path) {
			const value = graph.read(graphNodeId, path);
			if (graphNodeId.endsWith(PROPS) && value && Object.values(value).some((held) => typeof held === 'function')) handEventOn();
			return callable(value);
		},
		// Widgets and routes are filed under the page's graph, which a copy must still name.
		marklessPageGraph: graph.marklessPageGraph ?? graph,
	} as NotingGraph;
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
	const { capture, invokeCallback, invokeSymbol } = context;
	return {
		...context,
		graph: noting,
		...(capture && {
			capture: {
				...capture,
				read: (slotId: string) => callable(capture.read(slotId)),
				invoke: handOn(capture.invoke),
			},
		}),
		...(invokeCallback && { invokeCallback: handOn(invokeCallback) }),
		...(invokeSymbol && {
			invokeSymbol: handOn((symbolId: string, called: NotingContext) =>
				invokeSymbol(symbolId, called.graph === noting ? { ...called, graph } : called),
			),
		}),
	};
}
