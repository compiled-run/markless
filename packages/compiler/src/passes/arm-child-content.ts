import type {
	ModuleGraphInterfaceArtifact,
	RenderDataArtifact,
	SemanticComponentEdge,
	SemanticGraphArtifact,
	SemanticMarkupChunk,
	SemanticMarkupSlot,
	SemanticSyncPolicy,
	SemanticSyncPolicyCondition,
} from '../artifacts.ts';
import { readStaticPath } from './semantic-graph/collect-sync-policy.ts';
import { elementAddress } from './semantic-graph/projection-placement.ts';

type ChildComponentSlot = Extract<SemanticMarkupSlot, { readonly kind: 'child-component' }>;

/** The interfaces of the modules this one imports, keyed by import specifier. */
export type ArmImportedInterfaces = Readonly<Record<string, ModuleGraphInterfaceArtifact>>;

/** How a flip answers one prop the child's markup reads. */
export type ArmChildProp =
	| { readonly kind: 'constant'; readonly value: unknown }
	| {
			readonly kind: 'read';
			readonly graphNodeId: string;
			readonly path: ReadonlyArray<string>;
	  }
	// A function the caller passed: it wires the child's records, and markup that
	// tries to show it refuses instead.
	| { readonly kind: 'unreadable' };

export type ArmChildDescent = {
	readonly chunkId: string;
	readonly props: ReadonlyMap<string, ArmChildProp>;
	/**
	 * Where the child's markup lives: this module's own render data for a child
	 * written here, the imported module's published arm material for one that
	 * comes from another file.
	 */
	readonly chunks: ReadonlyArray<SemanticMarkupChunk>;
	/**
	 * An imported child's host ids are its own module's, so they name nothing in
	 * this module's records and are never addressed from this module's arms.
	 */
	readonly imported: boolean;
};

/**
 * The child template a flip can rebuild in place, or null when it cannot.
 *
 * Both the arm-parts emitter and the arm-record planner ask this one question,
 * so the markup a flip writes and the records it rewires always describe the
 * same DOM. A child qualifies when its markup lives in this module's render
 * data, its props are values the flip can recompute, and it contributes exactly
 * one top-level node (every coordinate inside it starts at index 0), which is
 * what keeps the composed host paths of its siblings stable.
 */
export function armChildDescent(
	renderData: RenderDataArtifact,
	semanticGraph: SemanticGraphArtifact | undefined,
	slot: ChildComponentSlot,
	interfaces?: ArmImportedInterfaces,
): ArmChildDescent | null {
	if (!semanticGraph || slot.projectionChunkId) return null;
	const edge = semanticGraph.componentEdges.find(
		(candidate) => candidate.id === slot.componentEdgeId,
	);
	if (!edge || edge.children.childCount > 0) return null;
	const material = edge.importSource
		? importedArmMaterial(interfaces, edge)
		: armChildOwnValueRefusal(semanticGraph, edge.childComponentName)
			? null
			: { chunkId: slot.childTemplateId, chunks: renderData.chunks };
	if (!material) return null;
	const props = new Map<string, ArmChildProp>();
	for (const prop of edge.props) {
		if (prop.kind === 'graph-reference') {
			props.set(prop.name, { kind: 'read', graphNodeId: prop.graphNodeId, path: prop.path });
			continue;
		}
		if (prop.kind === 'serializable') {
			props.set(prop.name, { kind: 'constant', value: prop.value });
			continue;
		}
		if (prop.kind === 'opaque' && prop.buildTimeValue && !prop.rowRead) {
			props.set(prop.name, { kind: 'constant', value: prop.buildTimeValue.value });
			continue;
		}
		// A function the caller passed wires the child's records through a bound
		// symbol minted for this edge whether or not the arm is open; markup that
		// tries to SHOW it refuses instead (see scopedPropPart).
		if (prop.kind === 'callback') {
			props.set(prop.name, { kind: 'unreadable' });
			continue;
		}
		return null;
	}
	if (!singleRootChunk(material.chunks, material.chunkId)) return null;
	return {
		chunkId: material.chunkId,
		props,
		chunks: material.chunks,
		imported: edge.importSource !== undefined,
	};
}

/**
 * Why a flip cannot rebuild a same-module child from its own values, in author
 * words, naming the value that blocked it — `undefined` when nothing does.
 *
 * A value a component keeps of its own reaches the page under the instance name
 * its render mints (`c0:state:hits`), while an arm the PARENT rebuilds addresses
 * the plain one, so a closed arm has no value to read and an open one reads a
 * node the child never wrote. Both stay refused until the two spellings agree.
 */
export function armChildOwnValueRefusal(
	semanticGraph: SemanticGraphArtifact,
	componentName: string,
): string | undefined {
	const own = semanticGraph.graphBindings.find(
		(binding) => binding.componentName === componentName && binding.kind !== 'prop',
	);
	if (own) return `keeps a \`${own.name}\` of its own that only running it works out`;
	// Its rows read its own props, which markup copied into the caller has lost.
	const holdsList = semanticGraph.markup.chunks.some(
		(chunk) =>
			chunk.componentName === componentName &&
			chunk.slots.some((slot) => slot.kind === 'repeat'),
	);
	return holdsList ? 'shows a list that only running it keeps up to date' : undefined;
}

/**
 * The chunks an imported child's own module published for it, or null when that
 * module published none: a component that has to run to produce its content has
 * no arm material, and the caller refuses the flip in author words.
 */
function importedArmMaterial(
	interfaces: ArmImportedInterfaces | undefined,
	edge: SemanticComponentEdge,
): { readonly chunkId: string; readonly chunks: ReadonlyArray<SemanticMarkupChunk> } | null {
	const moduleInterface = edge.importSource ? interfaces?.[edge.importSource] : undefined;
	const component = moduleInterface?.render.components.find(
		(candidate) =>
			candidate.componentName === edge.childComponentName ||
			(edge.importedName !== undefined && candidate.exportName === edge.importedName),
	);
	return component?.armMaterial
		? { chunkId: component.rootChunkId, chunks: component.armMaterial.chunks }
		: null;
}

function singleRootChunk(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	chunkId: string,
): boolean {
	const chunk = chunks.find((candidate) => candidate.id === chunkId);
	if (!chunk || chunk.hosts.length === 0) return false;
	return (
		chunk.hosts.every((host) => host.coordinate.path[0] === 0) &&
		chunk.slots.every((slot) => slot.coordinate.path[0] === 0)
	);
}

/**
 * Arm-relative host paths for everything an arm shows, including the markup of
 * the child components the flip rebuilds. `materializeBranchArmRecords` walks
 * these paths from the nodes between the branch anchors, so a child's hosts
 * must be addressed in the arm's coordinate space rather than the child's own.
 */
export type ArmHostPlacement = {
	/** Null when no element address can name the host; see elementAddress. */
	readonly path: ReadonlyArray<number> | null;
	/** The props of the child this host belongs to; empty for the arm's own hosts. */
	readonly props: ReadonlyMap<string, ArmChildProp>;
	/** The component edges from the arm's own component down to the one holding this host. */
	readonly componentEdgePath: ReadonlyArray<string>;
};

export function armHostPaths(
	renderData: RenderDataArtifact,
	semanticGraph: SemanticGraphArtifact | undefined,
	chunkId: string,
	interfaces?: ArmImportedInterfaces,
): ReadonlyMap<string, ArmHostPlacement> {
	const paths = new Map<string, ArmHostPlacement>();
	const noProps: ReadonlyMap<string, ArmChildProp> = new Map();
	// Render data folds unaddressed elements into counts, so siblings are counted from the full markup.
	const markup = semanticGraph?.markup.chunks ?? [];
	const branchSites = semanticGraph?.branchSites ?? [];
	const imports = semanticGraph && interfaces
		? { componentEdges: semanticGraph.componentEdges, importedModuleInterfaces: interfaces }
		: {};
	collect(chunkId, [], noProps, [], new Set());
	return paths;

	function collect(
		id: string,
		offset: ReadonlyArray<number>,
		props: ReadonlyMap<string, ArmChildProp>,
		componentEdgePath: ReadonlyArray<string>,
		seen: Set<string>,
	): void {
		if (seen.has(id)) return;
		seen.add(id);
		const chunk = renderData.chunks.find((candidate) => candidate.id === id);
		if (!chunk) return;
		// A single-root child starts at the slot that placed it, so its own first step is the slot's.
		const at = (path: ReadonlyArray<number>) => {
			const address = elementAddress({ chunks: markup, branchSites, ...imports, chunkId: id, path });
			return address && (offset.length ? [...offset, ...address.slice(1)] : address);
		};
		for (const host of chunk.hosts)
			paths.set(host.hostNodeId, { path: at(host.coordinate.path), props, componentEdgePath });
		for (const slot of chunk.slots) {
			if (slot.kind !== 'child-component') continue;
			const descent = armChildDescent(renderData, semanticGraph, slot, interfaces);
			// An imported child brings no record of this module's to address: its
			// module publishes arm material only for markup nothing here wired.
			if (!descent || descent.imported) continue;
			const placed = at(slot.coordinate.path);
			if (placed)
				collect(
					descent.chunkId,
					placed,
					componentEdgePath.length > 0 ? handedOnProps(props, descent.props) : descent.props,
					[...componentEdgePath, slot.componentEdgeId],
					seen,
				);
		}
	}
}

// A child inside another child names its parent's props, so each one is answered by what that parent was given.
function handedOnProps(
	given: ReadonlyMap<string, ArmChildProp>,
	props: ReadonlyMap<string, ArmChildProp>,
): ReadonlyMap<string, ArmChildProp> {
	return new Map(
		[...props].map(([name, prop]): [string, ArmChildProp] => {
			if (prop.kind !== 'read') return [name, prop];
			const constant = armChildConstant(given, prop.graphNodeId, prop.path);
			const live = armChildRead(given, prop.graphNodeId, prop.path);
			return [name, constant ? { kind: 'constant', ...constant } : live ? { kind: 'read', ...live } : prop];
		}),
	);
}

/** An event's sync policy inside a rebuilt child, each prop its guard reads answered by what the caller passed. */
export function armChildSyncPolicy(
	{ props, componentEdgePath }: ArmHostPlacement,
	policy: SemanticSyncPolicy | undefined,
): SemanticSyncPolicy | undefined {
	if (!policy || componentEdgePath.length === 0) return policy;
	const answered = (when: SemanticSyncPolicyCondition): SemanticSyncPolicyCondition => {
		if (when.type === 'and' || when.type === 'or')
			return { ...when, conditions: when.conditions.map(answered) };
		if (when.type === 'not') return { ...when, condition: answered(when.condition) };
		if (when.type !== 'graph-truthy' || !when.graphNodeId.startsWith('prop:')) return when;
		const live = armChildRead(props, when.graphNodeId, when.path);
		if (live) return { ...when, ...live };
		const [name, ...rest] =
			when.graphNodeId === 'prop:props'
				? when.path
				: [when.graphNodeId.slice('prop:'.length), ...when.path];
		const prop = name === undefined ? undefined : props.get(name);
		const value =
			prop?.kind === 'constant'
				? readStaticPath(prop.value, rest)
				: // The caller passed a function, which only its presence answers here.
					prop?.kind === 'unreadable' && rest.length === 0 && !('equals' in when);
		return { type: 'constant-truthy', value: 'equals' in when ? value === when.equals : Boolean(value) };
	};
	return 'branches' in policy
		? { branches: policy.branches.map((branch) => ({ ...branch, when: answered(branch.when) })) }
		: { ...policy, when: answered(policy.when) };
}

/**
 * The live read behind a child's prop read, so a record inside a rebuilt child
 * subscribes to the caller's node instead of the child-local `prop:` id that
 * only exists while the child is rendering.
 */
export function armChildRead(
	props: ReadonlyMap<string, ArmChildProp>,
	graphNodeId: string,
	path: ReadonlyArray<string>,
): { readonly graphNodeId: string; readonly path: ReadonlyArray<string> } | null {
	if (props.size === 0 || !graphNodeId.startsWith('prop:')) return null;
	const name = graphNodeId === 'prop:props' ? path[0] : graphNodeId.slice('prop:'.length);
	const rest = graphNodeId === 'prop:props' ? path.slice(1) : path;
	if (name === undefined) return null;
	const prop = props.get(name);
	if (prop?.kind !== 'read') return null;
	return { graphNodeId: prop.graphNodeId, path: [...prop.path, ...rest] };
}

type BehaviorInputs = {
	readonly inputSources: ReadonlyArray<string>;
	readonly inputValues?: ReadonlyArray<unknown>;
	readonly inputGraphReads?: ReadonlyArray<{
		readonly inputIndex: number;
		readonly source: string;
		readonly graphNodeId: string;
		readonly path: ReadonlyArray<string>;
	}>;
};

/** A behavior's inputs inside a rebuilt child, each prop read answered by what the caller passed it. */
export function armChildBehaviorInputs<T extends BehaviorInputs>(
	props: ReadonlyMap<string, ArmChildProp>,
	behavior: T,
): T {
	const reads = behavior.inputGraphReads;
	if (props.size === 0 || !reads?.length) return behavior;
	let values: unknown[] | undefined;
	const kept = reads.flatMap((read) => {
		const constant = armChildConstant(props, read.graphNodeId, read.path);
		if (constant) {
			values ??= behavior.inputValues
				? [...behavior.inputValues]
				: Array.from({ length: behavior.inputSources.length }, () => undefined);
			values[read.inputIndex] = constant.value;
			return [];
		}
		const live = armChildRead(props, read.graphNodeId, read.path);
		return [live ? { ...read, ...live } : read];
	});
	const { inputGraphReads: _reads, ...rest } = behavior;
	return {
		...rest,
		...(values ? { inputValues: values } : {}),
		...(kept.length > 0 ? { inputGraphReads: kept } : {}),
	} as T;
}

function armChildConstant(
	props: ReadonlyMap<string, ArmChildProp>,
	graphNodeId: string,
	path: ReadonlyArray<string>,
): { readonly value: unknown } | null {
	if (!graphNodeId.startsWith('prop:')) return null;
	const name = graphNodeId === 'prop:props' ? path[0] : graphNodeId.slice('prop:'.length);
	const rest = graphNodeId === 'prop:props' ? path.slice(1) : path;
	const prop = name === undefined ? undefined : props.get(name);
	return prop?.kind === 'constant' && rest.length === 0 ? { value: prop.value } : null;
}
