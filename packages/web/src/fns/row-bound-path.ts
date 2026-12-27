import {
	marklessComposedGraphNodeId,
	marklessInstancePath,
	marklessInstanceScopedGraph,
	marklessInstanceSegments,
	marklessPageSpaceId,
	type MarklessWidgetRegistry,
} from './instance-scope.ts';
import type { RuntimeGraph } from '@markless/runtime';
import type { ProtocolRepeatKeyParts } from '@markless/serializer/protocol';

// False when no @for of the app joins its key from fields, so each joined-key branch folds away.
declare const __MARKLESS_JOINED_KEYS__: boolean;

export type RowBoundRow = {
	readonly instancePath?: string;
	readonly rowPieces?: ReadonlyArray<
		readonly [hostSegment: string, instanceSegment: string, rows: number]
	>;
};

/**
 * A bound row inside a keyed repeat, placed in the row the dispatching record sits in.
 *
 * The row's id names only its component edges; the record's host path names the
 * rows. Host ids spell each edge by its place among its parent's edges and
 * instance paths by module edge and projection, so the two are matched edge by
 * edge from the end, and a host path the row's edges do not describe leaves the
 * build-time path as it was.
 */
export function marklessRowBoundPath(
	bound: RowBoundRow,
	graph: { readonly marklessRowHostPath?: string } | undefined,
): string {
	const path = bound.instancePath ?? '';
	const host = graph?.marklessRowHostPath;
	if (!host || !bound.rowPieces) return path;
	const segments = marklessInstanceSegments(host);
	let at = segments.length;
	// Rows past the last edge belong to the part's own repeats.
	while (segments[at - 1]?.startsWith('r:')) at -= 1;
	let rowed = '';
	let spelled = 0;
	for (let index = bound.rowPieces.length - 1; index >= 0; index -= 1) {
		const [hostSegment, instanceSegment, rows] = bound.rowPieces[index]!;
		if (segments[--at] !== hostSegment) return path;
		let rowSegments = '';
		for (let row = 0; row < rows; row += 1) {
			const segment = segments[--at];
			if (!segment?.startsWith('r:')) return path;
			rowSegments = segment + rowSegments;
		}
		rowed = rowSegments + instanceSegment + rowed;
		spelled += instanceSegment.length;
	}
	return rowed + path.slice(spelled);
}

/**
 * The id a bound row's callback prop answers to, in the row the dispatch sits in.
 *
 * The callback was written by a component this row's edges pass through, so its
 * row-free path is a prefix of the row's own; the rows above that component's
 * edge are the ones its captures were rendered with.
 */
export function marklessRowBoundCallbackId(
	bound: RowBoundRow,
	graph:
		| { readonly marklessRowHostPath?: string; readonly marklessInstancePath?: string }
		| undefined,
	callbackSymbolId: string,
): string {
	const outer = graph?.marklessInstancePath ?? '';
	const callbackPath = marklessInstancePath(callbackSymbolId);
	// Rows ending the composer's own path are its @for rows, which own no nodes: the row item reaches the callback as a local.
	if (!callbackPath) return outer.replace(/(r:[^:]*:)+$/, '') + callbackSymbolId;
	const rowed = outer.includes('r:') ? '' : marklessRowBoundPath(bound, graph);
	if (!rowed.includes('r:')) return outer + callbackSymbolId;
	return outer + withRowsOf(rowed, callbackPath) + callbackSymbolId.slice(callbackPath.length);
}

// A path the rowed one starts with, spelled with the rows on its way; any other path as it was.
function withRowsOf(rowed: string, path: string): string {
	let rowFree = '';
	let withRows = '';
	for (const segment of marklessInstanceSegments(rowed)) {
		if (rowFree === path) break;
		withRows += segment;
		if (!segment.startsWith('r:')) rowFree += segment;
	}
	return rowFree === path ? withRows : path;
}

/** The node a bound row's prop reads, in the row the dispatch sits in: a component written into another's content has a path its host ids do not share. */
export function marklessRowBoundRouteId(
	bound: RowBoundRow,
	graph: { readonly marklessRowHostPath?: string } | undefined,
	graphNodeId: string,
): string {
	const path = marklessInstancePath(graphNodeId);
	if (!path || marklessPageSpaceId(graphNodeId)) return graphNodeId;
	return withRowsOf(marklessRowBoundPath(bound, graph), path) + graphNodeId.slice(path.length);
}

/**
 * The graph a callback's own keyed bound row runs on: the dispatching record's
 * row host path cut back to the pieces that row was placed by, so it reads its
 * rows from the instance that wrote it rather than from the part that called it.
 */
export function marklessRowBoundCallbackGraph<T extends { readonly marklessRowHostPath?: string }>(
	bound: RowBoundRow,
	graph: T,
	pieces: number,
): T {
	const host = graph?.marklessRowHostPath;
	if (!host || !bound.rowPieces) return graph;
	const segments = marklessInstanceSegments(host);
	let at = segments.length;
	while (segments[at - 1]?.startsWith('r:')) at -= 1;
	for (let index = bound.rowPieces.length - 1; index >= pieces; index -= 1) {
		const [hostSegment, , rows] = bound.rowPieces[index]!;
		if (segments[--at] !== hostSegment) return graph;
		for (let row = 0; row < rows; row += 1)
			if (!segments[--at]?.startsWith('r:')) return graph;
	}
	return { ...graph, marklessRowHostPath: segments.slice(0, at).join('') };
}

type WriterGraph = { readonly marklessRowHostPath?: string; readonly marklessPageGraph?: object; readonly marklessWidgetHostGraph?: object };

// The page graph, saying which row a callback's writer stands in.
function writerGraph(graph: WriterGraph, marklessRowHostPath: string | undefined): object {
	const page = graph.marklessPageGraph ?? graph;
	return marklessRowHostPath
		? { ...page, marklessRowHostPath, marklessWidgetHostGraph: graph.marklessWidgetHostGraph ?? page }
		: page;
}

/** The page graph a callback written in a keyed row runs on, still saying which row its writer stands in. */
export function marklessRowWriterGraph(bound: RowBoundRow, graph: WriterGraph, pieces: number): object {
	return writerGraph(graph, marklessRowBoundCallbackGraph(bound, graph, pieces).marklessRowHostPath);
}

/** The page graph a callback runs on when a component below its writer calls it: the caller's edges leave from the end, each with the rows around it. */
export function marklessWriterRowGraph(graph: WriterGraph, edges: number): object {
	return writerGraph(
		graph,
		graph.marklessRowHostPath?.replace(RegExp(`((r:[^:]*:)*[cpm]\\d+:){0,${edges}}(r:[^:]*:)*$`), ''),
	);
}

type RowLocalRoute = {
	readonly rowPiece?: number;
	readonly rows?: ReadonlyArray<{
		readonly rowIndex: number;
		readonly keyPath: ReadonlyArray<string>;
		readonly keyParts?: ProtocolRepeatKeyParts;
		readonly indexKey?: true;
		readonly graphNodeId?: string;
		readonly collectionPath?: ReadonlyArray<string>;
		readonly itemPath?: ReadonlyArray<string>;
	}>;
};

/**
 * The item of a keyed row a bound row's edge sits in, found by the keys the
 * dispatching record's path spells for that edge's rows: the outermost row's
 * item from the graph, each inner row's from the item around it.
 */
export function marklessRowLocal(
	bound: RowBoundRow,
	graph: {
		readonly marklessRowHostPath?: string;
		readonly marklessInstancePath?: string;
		readonly marklessPageGraph?: object;
		read(graphNodeId: string, path?: ReadonlyArray<string>): unknown;
	},
	route: RowLocalRoute,
): unknown {
	const keys = rowKeysOf(bound, graph, route.rowPiece ?? -1);
	// Without a host path the graph is scoped inside the rows, and the lists live above them.
	const lists = graph.marklessRowHostPath
		? graph
		: marklessInstanceScopedGraph(
				(graph.marklessPageGraph ?? graph) as RuntimeGraph,
				(graph.marklessInstancePath ?? '').replace(/(r:[^:]*:)+$/, ''),
			);
	let item: unknown;
	for (const step of route.rows ?? []) {
		const key = keys?.[step.rowIndex];
		if (key === undefined) return undefined;
		const collection = step.graphNodeId
			? lists.read(step.graphNodeId, step.collectionPath ?? [])
			: valueAt(item, step.itemPath ?? []);
		const items = collection == null ? [] : Array.from(collection as Iterable<unknown>);
		item = step.indexKey
			? items[Number(key)]
			: (typeof __MARKLESS_JOINED_KEYS__ === 'undefined' || __MARKLESS_JOINED_KEYS__) && step.keyParts
				? items.find((candidate) => step.keyParts!.map((p) => (typeof p == 'string' ? p : `${valueAt(candidate, p)}`)).join('') === key)
				: items.find((candidate) => String(valueAt(candidate, step.keyPath)) === key);
	}
	return item;
}

/** The row items a callback reads by name, for a call from a row of the component it was handed to. */
export function marklessRowItems(
	bound: RowBoundRow,
	graph: Parameters<typeof marklessRowLocal>[1],
	route: { readonly rowPiece?: number; readonly rowItems?: ReadonlyArray<{ readonly name: string } & RowLocalRoute> },
): Record<string, unknown> {
	return Object.fromEntries(
		(route.rowItems ?? []).map((item) => [
			item.name,
			marklessRowLocal(bound, graph, { rowPiece: route.rowPiece, rows: item.rows }),
		]),
	);
}

// The keys of one piece's rows, outermost first, matched edge by edge from the end as marklessRowBoundPath matches them.
function rowKeysOf(
	bound: RowBoundRow,
	graph: { readonly marklessRowHostPath?: string; readonly marklessInstancePath?: string },
	piece: number,
): string[] | undefined {
	const pieces = bound.rowPieces;
	if (!pieces?.[piece]) return undefined;
	const host = graph.marklessRowHostPath;
	const segments = marklessInstanceSegments(host ?? graph.marklessInstancePath ?? '');
	// A widget's slot calls on the page graph, whose instance path ends in the rows around the first piece.
	if (!host) {
		const rows = segments.slice(-pieces[0]![2]);
		return piece === 0 && rows.every((row) => row.startsWith('r:')) ? rows.map(rowKey) : undefined;
	}
	let at = segments.length;
	while (segments[at - 1]?.startsWith('r:')) at -= 1;
	for (let index = pieces.length - 1; index >= piece; index -= 1) {
		const [hostSegment, , rows] = pieces[index]!;
		if (segments[--at] !== hostSegment) return undefined;
		const keys: string[] = [];
		for (let row = 0; row < rows; row += 1) {
			const segment = segments[--at];
			if (!segment?.startsWith('r:')) return undefined;
			keys.unshift(rowKey(segment));
		}
		if (index === piece) return keys;
	}
	return undefined;
}

function rowKey(segment: string): string {
	return decodeURIComponent(segment.slice(2, -1));
}

function valueAt(value: unknown, path: ReadonlyArray<string>): unknown {
	let current = value;
	for (const key of path) current = current == null ? current : (current as Record<string, unknown>)[key];
	return current;
}

// A widget rooted in this row answers to the rowed path, since the dispatch's row scope is spelled in host ids that a projected part's instance path does not share; any other widget or page id keeps the row-free path.
export function marklessRowBoundGraphNodeId(
	graphNodeId: string,
	path: string,
	rowedPath: string,
	registry?: MarklessWidgetRegistry,
): string {
	if (!marklessPageSpaceId(graphNodeId)) return rowedPath + graphNodeId;
	if (!registry) return path + graphNodeId;
	if (rowedPath !== path) {
		const rowed = marklessComposedGraphNodeId(graphNodeId, rowedPath, registry);
		if (marklessInstancePath(rowed).includes('r:')) return rowed;
	}
	return marklessComposedGraphNodeId(graphNodeId, path, registry);
}
