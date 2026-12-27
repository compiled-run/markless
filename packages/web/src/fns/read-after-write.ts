import type { RuntimeGraph } from '@markless/runtime';

type Read = RuntimeGraph['read'];
type Capture = {
	readonly read: (slotId: string) => unknown;
	readonly invoke: (slotId: string, args: ReadonlyArray<unknown>) => unknown;
};
type HandlerContext = { readonly graph?: RuntimeGraph; readonly capture?: Capture };
type Derive = (context: Record<string, unknown>) => unknown;
/** A sync computed: its node, its derive, what the derive reads, and the suffix of its prop slots in the handler. */
type DeriveEntry = readonly [
	graphNodeId: string,
	derive: Derive,
	dependencies: ReadonlyArray<readonly [graphNodeId: string, path: ReadonlyArray<string>]>,
	slotSuffix?: string,
];

const KEEP = Symbol('keep');
const WRITES = ['write', 'update', 'call', 'delete', 'changed'] as const;

/** Spec 03: after a write this handler makes, the next read of each computed over it derives first. */
export function marklessReadsAfterWrite<T extends HandlerContext>(
	context: T,
	entries: ReadonlyArray<DeriveEntry>,
): T {
	const graph = context.graph;
	// A small handler's own store derives every computed when it is read.
	if (!graph?.pullBeforeRead) return context;
	const scope = (graph as { marklessQualifyGraphNodeId?: (id: string) => string })
		.marklessQualifyGraphNodeId;
	const qualify = (id: string) => (scope ? scope(id) : id);
	// `outer` answers page ids; a prop is always read through the handler's own routes.
	const through =
		(outer: Read): Read =>
		(id, path) =>
			id.startsWith('prop:') ? graph.read(id, path) : outer(qualify(id), path);

	const derive = ([id, run, dependencies, slotSuffix]: DeriveEntry): void => {
		const pageId = qualify(id);
		if (graph.armShown?.(pageId) === false) return;
		const shown = graph
			.asyncPlane?.()
			?.shownRead(dependencies.map(([node, path]) => ({ graphNodeId: qualify(node), path })));
		if (shown === false) return;
		const valueFrom = (read: Read) =>
			run({
				...context,
				...(slotSuffix && {
					capture: { read: (slotId: string) => context.capture!.read(slotId + slotSuffix) },
				}),
				graph: { ...graph, read },
				read,
			});
		const value = valueFrom(shown ? through(shown) : graph.read);
		const write = (next: { readonly value: unknown }) => graph.write({ graphNodeId: id, value: next.value, derived: true });
		const hold = graph.paintHold?.();
		if (!hold) return void write({ value });
		void hold.derived(
			{ write },
			pageId,
			value,
			(painted) =>
				valueFrom((node, path) =>
					painted(shown && !node.startsWith('prop:') ? shown : (_, at) => graph.read(node, at))(
						qualify(node),
						path,
					),
				),
			KEEP,
		);
	};
	const wrote = <R>(result: R): R => {
		for (const entry of entries) graph.pullBeforeRead!(qualify(entry[0]), () => derive(entry));
		return result;
	};
	const writes = Object.fromEntries(
		WRITES.map((name) => [
			name,
			(operation: never) => wrote((graph[name] as (operation: never) => unknown)(operation)),
		]),
	);
	const after = (result: unknown) => {
		wrote(undefined);
		return result instanceof Promise ? result.then(wrote) : result;
	};
	// What a called callback wrote is behind this handler's own computeds too.
	const called = (value: unknown) =>
		typeof value === 'function' ? (...args: unknown[]) => after(value(...args)) : value;
	return {
		...context,
		graph: {
			...graph,
			// Widgets and routes are filed under the page's graph, which a copy must still name.
			marklessPageGraph: (graph as { marklessPageGraph?: RuntimeGraph }).marklessPageGraph ?? graph,
			...writes,
			read: (id: string, path?: ReadonlyArray<string>) =>
				id.startsWith('prop:') ? called(graph.read(id, path)) : graph.read(id, path),
		},
		...(context.capture && {
			capture: {
				...context.capture,
				read: (slotId: string) => called(context.capture!.read(slotId)),
				invoke: (slotId: string, args: ReadonlyArray<unknown>) =>
					after(context.capture!.invoke(slotId, args)),
			},
		}),
	};
}
