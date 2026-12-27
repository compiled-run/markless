type SelectedOperand = {
	readonly literal?: string;
	readonly itemPath?: ReadonlyArray<string>;
	readonly read?: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
};
type Graph = { readonly read: (graphNodeId: string, path: ReadonlyArray<string>) => unknown };

/** The mark a rebuilt arm writes on the option its select's value names; browsers ignore `value` on the select itself. */
export function marklessSelectedHtml(
	operands: ReadonlyArray<SelectedOperand>,
	graph: Graph,
	item?: unknown,
): string {
	const [select, option] = operands.map(({ literal, itemPath, read }) =>
		String(
			literal ??
				(read
					? graph.read(read.graphNodeId, read.path)
					: itemPath!.reduce((value, key) => (value == null ? value : Reflect.get(Object(value), key)), item)),
		),
	);
	return select === option ? ' selected=""' : '';
}
