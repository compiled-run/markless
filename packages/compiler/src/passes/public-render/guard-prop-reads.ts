import type { PublicRenderModuleInput, SemanticSyncPolicyCondition } from '../../artifacts.ts';

type GraphRead = { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };

/** What the guards of a component's handlers read: the page answers them before a handler loads, so whichever component hands a prop down has to serve it. */
export function guardPropReads(
	{ semanticGraph, renderData }: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<GraphRead> {
	return semanticGraph.events.flatMap(({ syncPolicy, componentName: owner = renderData.root?.componentName }) =>
		!syncPolicy || owner !== componentName
			? []
			: ('branches' in syncPolicy ? syncPolicy.branches : [syncPolicy]).flatMap(({ when }) => conditionReads(when)),
	);
}

function conditionReads(when: SemanticSyncPolicyCondition): ReadonlyArray<GraphRead> {
	if (when.type === 'graph-truthy') return [when];
	if (when.type === 'and' || when.type === 'or') return when.conditions.flatMap(conditionReads);
	return when.type === 'not' ? conditionReads(when.condition) : [];
}
