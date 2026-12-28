/** A call that changed state in place: each path it wrote is marked changed once it returns, and the whole state once a promise it returned settles. */
export function marklessChanged<T>(
	graph: {
		read(graphNodeId: string, path?: ReadonlyArray<string>): unknown;
		changed(change: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> }): void;
	},
	changes: ReadonlyArray<readonly [graphNodeId: string, path: ReadonlyArray<string>]>,
	result: T,
): T {
	for (const [graphNodeId, path] of changes) {
		const parent = path.slice(0, -1);
		// A changed array length is a change to the array, as a graph write of it is.
		const array = path.at(-1) === 'length' && Array.isArray(graph.read(graphNodeId, parent));
		graph.changed({ graphNodeId, path: array ? parent : path });
	}
	if (!(result instanceof Promise)) return result;
	// By then a path can name another row, so all of the state counts as changed.
	const settled = () => changes.forEach(([graphNodeId]) => graph.changed({ graphNodeId, path: [] }));
	return result.finally(settled) as T;
}
