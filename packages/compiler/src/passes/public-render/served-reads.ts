import type { ServedValueRead } from '@markless/serializer';
import type { PublicRenderModuleInput } from '../../artifacts.ts';

/** The attach call's last argument: what code reads of each async value this component settles, or nothing to add. */
export function servedValueReadsArgument(
	input: PublicRenderModuleInput,
	componentName: string,
): string {
	const rootComponentName = input.renderData.root?.componentName;
	const reads: ServedValueRead[] = (input.semanticGraph.servedValueReads ?? []).flatMap((read) =>
		(read.componentName ?? rootComponentName) === componentName
			? [[read.graphNodeId, read.paths, read.errorRead ? 1 : 0] as const]
			: [],
	);
	return reads.length === 0 ? '' : `, ${JSON.stringify(reads)}`;
}
