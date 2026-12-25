import type {
	ModuleGraphInterfaceArtifact,
	PublicRenderModuleInput,
	SemanticComponentEdge,
} from '../../artifacts.ts';
import { readsOnlyCallerProps } from '../symbol-modules.ts';
import { withComposingComponents } from './row-slot-readers.ts';

type StateBranchInput = Pick<
	PublicRenderModuleInput,
	'semanticGraph' | 'renderData' | 'protocolView' | 'source'
>;

function stateBranchComponents(input: StateBranchInput): ReadonlySet<string> {
	const { semanticGraph, renderData } = input;
	const holding = new Set<string>();
	// A row's component that keeps state stays when its item changes, so an @if its props decide flips in place.
	const keepsState = (componentName: string) =>
		semanticGraph.graphBindings.some((binding) => binding.kind === 'state' && binding.componentName === componentName) ||
		semanticGraph.componentEdges.some((edge) => edge.parentComponentName === componentName);
	for (const site of semanticGraph.branchSites) {
		const branch = renderData.branches.find((entry) => entry.branchSiteId === site.id);
		if (
			site.componentName &&
			branch?.testReads.some(
				(read) =>
					!readsOnlyCallerProps(read, site.componentName, semanticGraph) || keepsState(site.componentName!),
			)
		)
			holding.add(site.componentName);
	}
	// Its lists stay with it too, and read the row's values where the @if does.
	for (const { componentName, slots } of renderData.chunks)
		if (slots.some((slot) => slot.kind === 'repeat') && keepsState(componentName)) holding.add(componentName);
	return withComposingComponents(
		holding,
		{
			componentEdges: semanticGraph.componentEdges,
			protocolView: input.protocolView,
			importedModuleInterfaces: input.source?.importedModuleInterfaces,
		},
		'stateBranch',
	);
}

/** Answers, per placed child, whether its tree holds an @if or a list that can change while its row stays; a child nothing is known of may. */
export function stateBranchChildren(
	input: StateBranchInput,
): (edge: SemanticComponentEdge) => boolean {
	const own = stateBranchComponents(input);
	return (edge) => {
		if (edge.importSource === undefined) return own.has(edge.childComponentName);
		const linked = input.source?.importedModuleInterfaces?.[edge.importSource];
		return (
			!linked ||
			linked.render.components.some(
				(component) =>
					component.componentName === edge.childComponentName && component.stateBranch === true,
			)
		);
	};
}

export function withStateBranches(
	moduleGraphInterface: ModuleGraphInterfaceArtifact,
	input: StateBranchInput,
): ModuleGraphInterfaceArtifact {
	const holding = stateBranchComponents(input);
	if (holding.size === 0) return moduleGraphInterface;
	return {
		...moduleGraphInterface,
		render: {
			...moduleGraphInterface.render,
			components: moduleGraphInterface.render.components.map((component) =>
				holding.has(component.componentName)
					? { ...component, stateBranch: true as const }
					: component,
			),
		},
	};
}
