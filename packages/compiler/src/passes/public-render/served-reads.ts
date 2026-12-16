import type { ServedValueRead } from '@markless/serializer';
import type { PublicRenderModuleInput } from '../../artifacts.ts';

/** The snapshots the attach call serves: cut to what code reads of each async value this component settles, when it settles one. */
export function servedSnapshotsExpression(
	input: PublicRenderModuleInput,
	componentName: string,
	snapshots: string,
): string {
	const rootComponentName = input.renderData.root?.componentName;
	const reads: ServedValueRead[] = (input.semanticGraph.servedValueReads ?? []).flatMap((read) =>
		(read.componentName ?? rootComponentName) === componentName
			? [[read.graphNodeId, read.paths, read.errorRead ? 1 : 0] as const]
			: [],
	);
	return reads.length === 0
		? snapshots
		: `marklessSsrServedSnapshots(${snapshots}, ${JSON.stringify(reads)})`;
}
