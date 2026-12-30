import type {
	ModuleGraphInterfaceArtifact,
	SemanticBranchSite,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	SemanticGraphDiagnostic,
	SemanticKeyedRepeat,
} from '../../artifacts.ts';
import { componentEdgeHostSegment } from '../../component-edge-instance.ts';
import { isRepeatChunkId } from './collect-markup.ts';
import { projectedRepeatHoleRepeatedDiagnostic } from './diagnostics.ts';
import { childProjection, projectionReceiver } from './projection-placement.ts';
import { writtenCollection } from './repeat-item-binding.ts';

/** Retarget a projected `@for` to the child element that renders its rows. */
export function retargetProjectedRepeatHosts(input: {
	readonly graph: SemanticGraphArtifact;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
}): void {
	const repeats = input.graph.keyedRepeats as SemanticKeyedRepeat[];
	const diagnostics = input.graph.diagnostics as SemanticGraphDiagnostic[];
	for (let index = 0; index < repeats.length; index++) {
		const repeat = repeats[index]!;
		const placement = projectedRepeatPlacement(input, repeat.id);
		if (!placement) continue;
		if (placement.kind === 'repeated-hole') {
			diagnostics.push(
				projectedRepeatHoleRepeatedDiagnostic({
					childComponentName: placement.childComponentName,
					collectionSource: writtenCollection(repeat),
					span: placement.span,
				}),
			);
			continue;
		}
		repeats[index] = {
			...repeat,
			parentHostNodeId: placement.parentHostNodeId,
			...(repeat.parentHostNodeId ? { ownerHostNodeId: repeat.parentHostNodeId } : {}),
			...(placement.elementsBefore !== 0
				? { projectedElementsBefore: placement.elementsBefore }
				: {}),
			...(placement.elementsAfter !== 'unknown'
				? { projectedElementsAfter: placement.elementsAfter }
				: {}),
		};
	}
	const unplaced = repeats.filter((repeat) => repeat.parentHostNodeId === '');
	if (unplaced.length === 0) return;
	for (let index = repeats.length - 1; index >= 0; index--)
		if (repeats[index]!.parentHostNodeId === '') repeats.splice(index, 1);
	(input.graph as { unplacedProjectedRepeats?: SemanticKeyedRepeat[] }).unplacedProjectedRepeats = unplaced;
}

type ProjectedRepeatPlacement =
	| {
			readonly kind: 'element';
			readonly parentHostNodeId: string;
			readonly elementsBefore: number | 'unknown';
			readonly elementsAfter: number | 'unknown';
	  }
	| {
			readonly kind: 'repeated-hole';
			readonly childComponentName: string;
			readonly span: SemanticComponentEdge['sourceSpan'];
	  };

function projectedRepeatPlacement(
	input: {
		readonly graph: SemanticGraphArtifact;
		readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
	},
	repeatId: string,
): ProjectedRepeatPlacement | undefined {
	const chunks = input.graph.markup.chunks;
	const owner = chunks.find((chunk) =>
		chunk.slots.some((slot) => slot.kind === 'repeat' && slot.repeatId === repeatId),
	);
	if (owner?.kind !== 'component-projection') return undefined;
	const anchor = owner.slots.find((slot) => slot.kind === 'repeat' && slot.repeatId === repeatId);
	// A repeat under the projection's own element already names its parent.
	if (anchor?.coordinate.kind !== 'comment-anchor' || anchor.coordinate.path.length !== 1)
		return undefined;

	const placed = {
		chunks,
		branchSites: input.graph.branchSites as ReadonlyArray<SemanticBranchSite>,
		componentEdges: input.graph.componentEdges,
		importedModuleInterfaces: input.importedModuleInterfaces,
	};
	const edge = projectionReceiver(placed, owner);
	if (!edge) return undefined;

	const projection = childProjection(placed, edge);
	if (projection?.projectionChunkId && isRepeatChunkId(projection.projectionChunkId))
		return {
			kind: 'repeated-hole',
			childComponentName: edge.childComponentName,
			span: edge.sourceSpan,
		};
	if (!projection?.parentHostNodeId) return undefined;
	return {
		kind: 'element',
		parentHostNodeId: componentEdgeHostSegment(edge, placed.componentEdges) + projection.parentHostNodeId,
		elementsBefore: projection.elementsBeforeProjection,
		elementsAfter: projection.elementsAfterProjection,
	};
}
