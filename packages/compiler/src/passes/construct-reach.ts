import type {
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceConstructReach,
	SemanticComponentEdge,
	SemanticMarkupChunk,
	SemanticMarkupArtifact,
} from '../artifacts.ts';

export type ConstructReachInput = {
	readonly chunks: SemanticMarkupArtifact['chunks'];
	readonly componentEdges: ReadonlyArray<SemanticComponentEdge>;
	readonly componentNames: ReadonlyArray<string>;
	readonly importedModuleInterfaces?: Readonly<Record<string, ModuleGraphInterfaceArtifact>>;
};

/**
 * Which constructs one component's whole reachable tree carries, answered from
 * this module's chunks and the interfaces of the modules it imports.
 *
 * A chunk this compile cannot see, an edge it cannot resolve, or an imported
 * child whose own answer is unknown all make the whole answer unknown - never a
 * pass. Severity wins over silence, so a caller that wants to explain a refusal
 * gets the definite reason when there is one: a boundary found outright outranks
 * an unknown, and an unknown outranks branches, because the chunk nobody could
 * read might have held a boundary.
 */
export function componentConstructReach(
	input: ConstructReachInput,
	rootChunkId: string,
): ModuleGraphInterfaceConstructReach {
	return chunkTreeConstructReach(input, rootChunkId, new Set());
}

const REACH_RANK: Readonly<Record<ModuleGraphInterfaceConstructReach, number>> = {
	free: 0,
	branches: 1,
	repeats: 2,
	unknown: 3,
	boundaries: 4,
};

function worseReach(
	left: ModuleGraphInterfaceConstructReach,
	right: ModuleGraphInterfaceConstructReach,
): ModuleGraphInterfaceConstructReach {
	return REACH_RANK[right] > REACH_RANK[left] ? right : left;
}

/** The answer for the component one edge reaches, local or behind an import. */
export function childConstructReach(
	input: ConstructReachInput,
	edge: SemanticComponentEdge,
	childTemplateId: string,
	seen: Set<string>,
): ModuleGraphInterfaceConstructReach {
	if (edge.importSource === undefined) {
		return input.componentNames.includes(edge.childComponentName)
			? chunkTreeConstructReach(input, childTemplateId, seen)
			: 'unknown';
	}
	const entry = input.importedModuleInterfaces?.[edge.importSource]?.render.components.find(
		(candidate) => candidate.componentName === edge.childComponentName,
	);
	return entry?.constructReach ?? 'unknown';
}

function chunkTreeConstructReach(
	input: ConstructReachInput,
	chunkId: string,
	seen: Set<string>,
): ModuleGraphInterfaceConstructReach {
	if (seen.has(chunkId)) return 'free';
	seen.add(chunkId);
	const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
	if (!chunk) return 'unknown';
	let reach: ModuleGraphInterfaceConstructReach = 'free';
	for (const slot of chunk.slots) {
		if (slot.kind === 'async') return 'boundaries';
		// A branch is admissible on its own, but an arm of it can still hold a
		// boundary, so the arms are walked rather than short-circuited.
		if (slot.kind === 'branch') {
			reach = worseReach(reach, 'branches');
			for (const armChunkId of slot.armTemplateIds) {
				const arm = chunkTreeConstructReach(input, armChunkId, seen);
				if (arm === 'boundaries') return 'boundaries';
				reach = worseReach(reach, arm);
			}
			continue;
		}
		if (slot.kind === 'child-component') {
			if (slot.projectionChunkId) {
				const projected = chunkTreeConstructReach(input, slot.projectionChunkId, seen);
				if (projected === 'boundaries') return 'boundaries';
				reach = worseReach(reach, projected);
			}
			const childEdge = input.componentEdges.find(
				(candidate) => candidate.id === slot.componentEdgeId,
			);
			if (!childEdge) {
				reach = worseReach(reach, 'unknown');
				continue;
			}
			const child = childConstructReach(input, childEdge, slot.childTemplateId, seen);
			if (child === 'boundaries') return 'boundaries';
			reach = worseReach(reach, child);
			continue;
		}
		// How many nodes either one renders is a render-time fact, so a tree rebuilt
		// around one has no count to place its own nodes against.
		if (slot.kind === 'repeat' || slot.kind === 'dynamic-host')
			reach = worseReach(reach, 'repeats');
		const childChunkIds =
			slot.kind === 'repeat'
				? [slot.rowTemplateId, ...(slot.emptyTemplateId ? [slot.emptyTemplateId] : [])]
				: slot.kind === 'dynamic-host'
					? [slot.childChunkId]
					: [];
		for (const childChunkId of childChunkIds) {
			const nested = chunkTreeConstructReach(input, childChunkId, seen);
			if (nested === 'boundaries') return 'boundaries';
			reach = worseReach(reach, nested);
		}
	}
	return reach;
}

/**
 * Whether a @try stands at the top level of what a component renders, outside
 * every element: its anchors then sit beside the component's element, so a row
 * the browser builds from it cannot be moved or settled as one element.
 */
export function componentRootBoundary(input: ConstructReachInput, rootChunkId: string): boolean {
	return chunkRootBoundary(input, rootChunkId, new Set());
}

/** The same question for the component one edge reaches, local or behind an import. */
export function childRootBoundary(
	input: ConstructReachInput,
	edge: SemanticComponentEdge,
	childTemplateId: string,
	seen: Set<string>,
): boolean {
	if (edge.importSource === undefined) return chunkRootBoundary(input, childTemplateId, seen);
	const entry = input.importedModuleInterfaces?.[edge.importSource]?.render.components.find(
		(candidate) => candidate.componentName === edge.childComponentName,
	);
	return entry?.rootBoundary === true;
}

function chunkRootBoundary(
	input: ConstructReachInput,
	chunkId: string,
	seen: Set<string>,
): boolean {
	if (seen.has(chunkId)) return false;
	seen.add(chunkId);
	const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
	return (chunk?.slots ?? []).some((slot) => {
		if (slot.coordinate.path.length !== 1) return false;
		if (slot.kind === 'async') return true;
		if (slot.kind === 'branch')
			return slot.armTemplateIds.some((armChunkId) =>
				chunkRootBoundary(input, armChunkId, seen),
			);
		if (slot.kind !== 'child-component') return false;
		const edge = input.componentEdges.find(
			(candidate) => candidate.id === slot.componentEdgeId,
		);
		return edge !== undefined && childRootBoundary(input, edge, slot.childTemplateId, seen);
	});
}

const FORM_FIELDS = new Set(['input', 'textarea', 'select']);

const holdsOwnField = ({ hosts }: SemanticMarkupChunk): boolean =>
	hosts.some(({ tagName, editable }) => editable || FORM_FIELDS.has(tagName));

/** Whether a row's markup, down through its components, holds a form field, or else an @if or @switch below the row's own ones. A nested list answers for its own @ifs. */
export function rowHolds(
	input: ConstructReachInput,
	chunkId: string,
	branches: 'below' | 'any' | 'none' = 'below',
	seen = new Set<string>(),
): 'field' | 'branches' | undefined {
	const at = `${branches} ${chunkId}`;
	if (seen.has(at)) return undefined;
	seen.add(at);
	const chunk = input.chunks.find((candidate) => candidate.id === chunkId);
	if (!chunk) return undefined;
	if (holdsOwnField(chunk)) return 'field';
	const inside = branches === 'none' ? 'none' : 'any';
	const below = (id: string | undefined, counted: typeof branches = inside) =>
		id === undefined ? undefined : rowHolds(input, id, counted, seen);
	const found = chunk.slots.flatMap((slot) => {
		switch (slot.kind) {
			case 'branch':
				return [branches === 'any' ? 'branches' : undefined, ...slot.armTemplateIds.map((arm) => below(arm))];
			case 'async':
				return Object.values(slot.armTemplateIds).map((arm) => below(arm));
			case 'repeat':
				return [below(slot.rowTemplateId, 'none'), below(slot.emptyTemplateId, 'none')];
			case 'dynamic-host':
				return [below(slot.childChunkId)];
			case 'child-component': {
				const edge = input.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId);
				if (edge?.importSource === undefined) return [below(slot.projectionChunkId), below(slot.childTemplateId)];
				const imported = input.importedModuleInterfaces?.[edge.importSource]?.render.components.find(
					(candidate) => candidate.componentName === edge.childComponentName,
				)?.rowHolds;
				return [below(slot.projectionChunkId), inside === 'none' && imported === 'branches' ? undefined : imported];
			}
			default:
				return [];
		}
	});
	return found.includes('field') ? 'field' : found.includes('branches') ? 'branches' : undefined;
}
