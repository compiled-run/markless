/** A behavior on an element of a keyed row: `inputPaths[i]` is argument i's path in the row item, null for a constant (`inputValues[i]`) or a graph read. */
export type RowBehaviorRecord = {
	readonly hostPath: ReadonlyArray<number>;
	readonly symbolId: string;
	readonly inputPaths: ReadonlyArray<ReadonlyArray<string> | null>;
	readonly inputValues?: ReadonlyArray<unknown>;
	readonly inputGraphReads?: ReadonlyArray<{
		readonly inputIndex: number;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
};

export function rowBehaviorInputs(
	behavior: RowBehaviorRecord,
	item: unknown,
	read: (graphNodeId: string, path: ReadonlyArray<string>) => unknown,
): unknown[] {
	return behavior.inputPaths.map((path, index) => {
		if (path) {
			let value = item;
			for (const key of path) value = (value as Readonly<Record<string, unknown>> | null | undefined)?.[key];
			return value;
		}
		const graphRead = behavior.inputGraphReads?.find((each) => each.inputIndex === index);
		return graphRead ? read(graphRead.graphNodeId, graphRead.path) : behavior.inputValues?.[index];
	});
}
