import type {
	ElementOwnId,
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceOwnId,
	SemanticComponentEdge,
	SemanticGraphArtifact,
} from '../../artifacts.ts';
import { PROTOCOL_PROP_GRAPH_NODE_PREFIX } from '@markless/serializer';
import { importedEdgeComponent } from '../link/component-target.ts';
import { elementOwnIds } from '../public-render/residue-reader.ts';
import { nestedChunkIds } from '../public-render/row-surroundings.ts';
import { childrenProjectionChain, enclosingProjectingEdgeIds } from '../public-render/shared-seed-pass.ts';
import { subtreeRootComponents } from './collect-shared.ts';

type Graph = Pick<
	SemanticGraphArtifact,
	| 'markup'
	| 'componentEdges'
	| 'moduleId'
	| 'sharedDefinitions'
	| 'sharedInstances'
	| 'stateWrites'
	| 'graphBindings'
	| 'aliases'
	| 'sharedCallbackBindings'
>;
type ImportedInterfaces = Readonly<Record<string, ModuleGraphInterfaceArtifact>> | undefined;
type OwnId = ModuleGraphInterfaceOwnId;

export type OwnIdFacts = {
	/** The ids one component puts on elements a shared() handle names, and that a caller can tell before it is drawn. */
	readonly ofComponent: (componentName: string) => ReadonlyArray<OwnId>;
	/** The ids one placement gives its child's elements, each as a text or where the child's props hold it. */
	readonly ofEdge: (edge: SemanticComponentEdge) => ReadonlyArray<OwnId>;
	/** The elements a component puts a made-up id on, whatever its caller hands it. */
	readonly withoutOwnId: (componentName: string) => ReadonlyArray<string>;
	/** The elements of a widget around the component that it, or a child it places, carries or names. */
	readonly namesElements: (componentName: string) => ReadonlyArray<string>;
	/** The blocks and lists of the component, which the browser can draw by themselves, that hold a part of a widget that starts outside them. */
	readonly partsDrawnLater: (componentName: string) => ReadonlyArray<string>;
	/** Pairs of placements of one element, each in another branch, that do not give it the same id. */
	readonly disagreements: ReadonlyArray<OwnIdDisagreement>;
	/** What a placement's id is read from, where that can change and the element is drawn again without what names it. */
	readonly changingId: (edge: SemanticComponentEdge) => string | undefined;
	/** Whether a placement works out an id for an element that its component's caller may name, and could not read. */
	readonly hidesOwnId: (edge: SemanticComponentEdge) => boolean;
	/** The widget families every rendered instance of the component starts. */
	readonly startedBy: (componentName: string) => ReadonlyArray<string>;
	/** The widget families one placement starts, for what is written into it. */
	readonly startedByEdge: (edge: SemanticComponentEdge) => ReadonlyArray<string>;
};

export type OwnIdDisagreement = {
	readonly edges: readonly [SemanticComponentEdge, SemanticComponentEdge];
	readonly handle: string;
	/** Each side's id as it is written; undefined where it has none. */
	readonly ids: readonly [string | undefined, string | undefined];
};

/** Which id lands on which element, worked out from the markup and the interfaces of the files it imports. */
export function collectOwnIds(graph: Graph, importedModuleInterfaces: ImportedInterfaces): OwnIdFacts {
	const { chunks } = graph.markup;
	const edgeById = new Map(graph.componentEdges.map((edge) => [edge.id, edge]));
	const rooted = subtreeRootComponents(graph);
	const imported = (edge: SemanticComponentEdge) =>
		importedEdgeComponent(edge, importedModuleInterfaces?.[edge.importSource!]);
	const composedAround = (componentName: string) =>
		childrenProjectionChain(chunks, componentName, () => '').flatMap(
			({ componentEdgeId }) => edgeById.get(componentEdgeId) ?? [],
		);

	const startedBy = perComponent((componentName): string[] => [
		...new Set([
			...[...rooted].flatMap(([definitionId, name]) => (name === componentName ? [definitionId] : [])),
			...composedAround(componentName).flatMap(startedByEdge),
		]),
	]);
	function startedByEdge(edge: SemanticComponentEdge): ReadonlyArray<string> {
		return edge.importSource ? (imported(edge)?.startsWidgets ?? []) : startedBy(edge.childComponentName);
	}

	const ofComponent = perComponent((componentName): OwnId[] => {
		const own = [...elementOwnIds(chunks.filter((chunk) => chunk.componentName === componentName))].flatMap(
			([handle, id]): OwnId[] => (handle.startsWith('shared:') ? [[handle, writtenOwnId(id)]] : []),
		);
		const placed = graph.componentEdges.flatMap((edge) =>
			edge.parentComponentName !== componentName || edge.keyedRepeatScopeIds.length > 0
				? []
				: callerIds(edge).flatMap((id): OwnId[] => {
						const [handle, from] = id;
						if (disagrees(edge, handle)) return [];
						const known = throughEdge(edge, from);
						if (known === undefined) return [];
						return [redrawnApart(edge, id) ? [handle, known, true] : [handle, known]];
					}),
		);
		return [...own, ...placed];
	});
	/** The child's ids that land in a widget the caller of this component sees, not in one started here. */
	function callerIds(edge: SemanticComponentEdge): ReadonlyArray<OwnId> {
		return givenIds(edge).filter(([handle]) => reachesCaller(edge, handle));
	}
	function reachesCaller(edge: SemanticComponentEdge, handle: string): boolean {
		const widget = widgetOf(edge, handle);
		// The child a component composes around its own children is the widget its caller sees.
		return widget === undefined || composedAround(edge.parentComponentName).includes(widget);
	}
	/** The placement around this one, or itself, that starts the widget the element belongs to; undefined where the caller does. */
	function widgetOf(edge: SemanticComponentEdge, handle: string): SemanticComponentEdge | undefined {
		return [edge, ...enclosingProjectingEdgeIds(chunks, edge.id).flatMap((id) => edgeById.get(id) ?? [])].find((around) =>
			startedByEdge(around).some((family) => handle.startsWith(`${family}/`)),
		);
	}

	const withoutOwnId = perComponent((componentName): string[] => {
		const given = new Set(ofComponent(componentName).map(([handle]) => handle));
		const own = chunks.flatMap((chunk) =>
			chunk.componentName !== componentName
				? []
				: chunk.slots.flatMap((slot) =>
						slot.kind === 'attribute' &&
						slot.residue.kind === 'element-handle-id' &&
						!slot.residue.idref &&
						slot.residue.handleGraphNodeId.startsWith('shared:')
							? [slot.residue.handleGraphNodeId]
							: [],
					),
		);
		const placed = graph.componentEdges.flatMap((edge) =>
			edge.parentComponentName === componentName ? carriedBy(edge).filter((handle) => reachesCaller(edge, handle)) : [],
		);
		return [...new Set([...own, ...placed])].filter((handle) => !given.has(handle));
	});
	/** Every element of a placement that something else names. */
	function carriedBy(edge: SemanticComponentEdge): ReadonlyArray<string> {
		return [
			...givenIds(edge).map(([handle]) => handle),
			...(edge.importSource ? (imported(edge)?.withoutOwnId ?? []) : withoutOwnId(edge.childComponentName)),
		];
	}

	const namedBy = (edge: SemanticComponentEdge): ReadonlyArray<string> =>
		edge.importSource ? (imported(edge)?.namesElements ?? []) : namesElements(edge.childComponentName);
	const named = new Map<string, Set<string>>();
	function namesElements(componentName: string): ReadonlyArray<string> {
		if (named.size === 0) {
			for (const name of [...chunks.map((chunk) => chunk.componentName), ...graph.componentEdges.map((edge) => edge.parentComponentName)]) named.set(name, new Set());
			for (const chunk of chunks) for (const handle of sharedHandlesOf(chunk)) named.get(chunk.componentName)!.add(handle);
			// Until nothing is added, so components that place each other all pass on the whole of it.
			for (let grew = true; grew; ) {
				grew = false;
				for (const edge of graph.componentEdges) {
					const known = named.get(edge.parentComponentName)!;
					for (const handle of namedBy(edge)) {
						if (known.has(handle) || !reachesCaller(edge, handle)) continue;
						known.add(handle);
						grew = true;
					}
				}
			}
		}
		return [...(named.get(componentName) ?? [])];
	}

	const heldBy = new Map(
		chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) => nestedChunkIds(slot).map((id) => [id, { chunkId: chunk.id, drawnBy: drawnBy(slot) }] as const)),
		),
	);
	/** The blocks and lists around this chunk that the browser can draw by themselves. */
	function drawnAlone(chunkId: string | undefined): ReadonlyArray<string> {
		const found: string[] = [];
		for (let held = heldBy.get(chunkId!); held; held = heldBy.get(held.chunkId)) if (held.drawnBy !== undefined) found.push(held.drawnBy);
		return found;
	}
	const chunkOf = (edge: SemanticComponentEdge): string | undefined =>
		chunks.find((chunk) => chunk.slots.some((slot) => slot.kind === 'child-component' && slot.componentEdgeId === edge.id))?.id;
	const partsDrawnLater = perComponent((componentName): string[] => [
		...new Set([
			...chunks.flatMap((chunk) => (chunk.componentName === componentName && sharedHandlesOf(chunk).length > 0 ? drawnAlone(chunk.id) : [])),
			...graph.componentEdges.flatMap((edge) =>
				edge.parentComponentName === componentName
					? namedBy(edge).flatMap((handle) => {
							const widget = widgetOf(edge, handle);
							const beside = widget ? drawnAlone(chunkOf(widget)) : [];
							return drawnAlone(chunkOf(edge)).filter((id) => !beside.includes(id));
						})
					: [],
			),
		]),
	]);

	const inBranches = graph.componentEdges.filter((edge) => edge.branchArms?.length);
	const disagreementsOf = new Map<SemanticComponentEdge, OwnIdDisagreement[]>();
	/** What names the element is written once for every branch, so an id only some branches give it cannot be used. */
	function disagreementsAt(edge: SemanticComponentEdge): ReadonlyArray<OwnIdDisagreement> {
		const known = disagreementsOf.get(edge);
		if (known) return known;
		const found: OwnIdDisagreement[] = [];
		disagreementsOf.set(edge, found);
		if (!edge.branchArms?.length) return found;
		const others = inBranches.filter(
			(other) => other.parentComponentName === edge.parentComponentName && inOtherArm(edge, other),
		);
		if (others.length === 0) return found;
		for (const handle of new Set(carriedBy(edge)))
			for (const other of others) {
				if (!carriedBy(other).includes(handle) || widgetOf(edge, handle) !== widgetOf(other, handle)) continue;
				const ids = [writtenId(edge, handle), writtenId(other, handle)] as const;
				if (ids[0] !== ids[1]) found.push({ edges: [edge, other], handle, ids });
			}
		return found;
	}
	/** The branch the element stands in does not hold the widget, whose other parts can name the element from outside it. */
	const redrawnApart = (edge: SemanticComponentEdge, [handle, , redrawn]: OwnId): boolean => {
		const arms = widgetOf(edge, handle)?.branchArms ?? [];
		return (
			redrawn === true ||
			(edge.branchArms ?? []).some(({ branchSiteId }) => !arms.some((held) => held.branchSiteId === branchSiteId))
		);
	};
	/** Drawn again, the element would write the id as it is by then, and what names it the one from before. */
	const changesApart = (edge: SemanticComponentEdge, id: OwnId): string | undefined => {
		const [, from] = id;
		if (typeof from === 'string' || !redrawnApart(edge, id)) return undefined;
		const prop = edge.props.findLast((candidate) => givesProp(candidate, from[0]!));
		// What names the element is drawn before a block that is still closed, so the id has to be known by then.
		const known = prop?.kind === 'graph-reference' ? !changes(prop.graphNodeId) : prop?.kind !== 'opaque' || prop.rowKeyText || prop.buildTimeValue;
		return known ? undefined : prop!.source;
	};
	const changes = (graphNodeId: string, seen = new Set<string>()): boolean => {
		if (graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX) || seen.has(graphNodeId)) return false;
		seen.add(graphNodeId);
		const binding = graph.graphBindings.find((candidate) => candidate.id === graphNodeId);
		if (binding?.kind === 'computed')
			return (binding.dependencies ?? []).some((dependency) => !dependency.armGuard && changes(dependency.graphNodeId, seen));
		return true;
	};
	const disagrees = (edge: SemanticComponentEdge, handle: string): boolean =>
		disagreementsAt(edge).some((one) => one.handle === handle);
	function writtenId(edge: SemanticComponentEdge, handle: string): string | undefined {
		const from = givenIds(edge).find((id) => id[0] === handle)?.[1];
		if (from === undefined) return undefined;
		const known = throughEdge(edge, from);
		if (typeof known === 'string') return JSON.stringify(known);
		return known ? known.join('.') : edge.props.findLast((prop) => givesProp(prop, from[0]!))?.source;
	}

	/** The caller's label is drawn from what the caller could read, so the element must not carry more than that. */
	const hidden = (edge: SemanticComponentEdge): ReadonlyArray<OwnId> =>
		callerIds(edge).filter(([, from]) => givesPath(edge, from) && throughEdge(edge, from) === undefined);
	function givenIds(edge: SemanticComponentEdge): ReadonlyArray<OwnId> {
		return edge.importSource ? (imported(edge)?.ownIds ?? []) : ofComponent(edge.childComponentName);
	}

	return {
		ofComponent,
		startedBy,
		startedByEdge,
		withoutOwnId,
		namesElements,
		partsDrawnLater,
		changingId: (edge) =>
			givenIds(edge)
				.filter((id) => !disagrees(edge, id[0]))
				.map((id) => changesApart(edge, id))
				.find((source) => source !== undefined),
		disagreements: inBranches.flatMap(disagreementsAt),
		ofEdge: (edge) => {
			const left = hidden(edge);
			return givenIds(edge).flatMap((id): OwnId[] => {
				const [handle, from] = id;
				if (left.includes(id) || disagrees(edge, handle) || changesApart(edge, id) !== undefined || (typeof from !== 'string' && !givesPath(edge, from))) return [];
				const known = throughEdge(edge, from);
				return [[handle, typeof known === 'string' ? known : from]];
			});
		},
		// A spread or a plain value may hold no id at all, so only one worked out by name is worth a word.
		hidesOwnId: (edge) =>
			hidden(edge).some(([, from]) =>
				edge.props.some(
					({ name, kind }) => name === from[0] && (kind === 'opaque' || kind === 'graph-reference'),
				),
			),
	};
}

/** The block or list a slot draws by itself. */
function drawnBy(slot: Graph['markup']['chunks'][number]['slots'][number]): string | undefined {
	if (slot.kind === 'branch') return slot.branchSiteId;
	if (slot.kind === 'repeat') return slot.repeatId;
	return slot.kind === 'async' ? slot.boundaryId : undefined;
}

/** Every shared() element this chunk's own markup carries or names. */
function sharedHandlesOf(chunk: Graph['markup']['chunks'][number]): ReadonlyArray<string> {
	return chunk.slots
		.flatMap((slot) =>
			slot.kind === 'attribute' ? [slot.residue] : slot.kind === 'dynamic-host' ? slot.attributeSlots.map(({ residue }) => residue) : [],
		)
		.flatMap((residue) =>
			residue.kind === 'element-handle-id'
				? [residue.handleGraphNodeId]
				: residue.kind === 'element-handle-id-list'
					? residue.handleGraphNodeIds
					: [],
		)
		.filter((handle) => handle.startsWith('shared:'));
}

/** One answer per component; one that places itself answers nothing for the inner copy. */
function perComponent<Answer>(answer: (componentName: string) => Answer[]) {
	const known = new Map<string, Answer[]>();
	return (componentName: string): Answer[] => {
		const held = known.get(componentName);
		if (held) return held;
		known.set(componentName, []);
		const found = answer(componentName);
		known.set(componentName, found);
		return found;
	};
}

function writtenOwnId(id: ElementOwnId): OwnId[1] {
	return 'value' in id ? id.value : propPath(id.graphNodeId, id.path);
}

/** The path a prop read takes from the component's whole props. */
function propPath(graphNodeId: string, path: ReadonlyArray<string>): ReadonlyArray<string> {
	const name = graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length);
	return name === 'props' ? path : [name, ...path];
}

const inOtherArm = (one: SemanticComponentEdge, other: SemanticComponentEdge): boolean =>
	one.branchArms!.some(({ branchSiteId, arm }) =>
		other.branchArms!.some((held) => held.branchSiteId === branchSiteId && held.arm !== arm),
	);

type Prop = SemanticComponentEdge['props'][number];

const givesProp = (prop: Prop, name: string): boolean =>
	prop.kind === 'spread' ? !prop.excludeNames.includes(name) : prop.name === name;

const givesPath = (edge: SemanticComponentEdge, from: OwnId[1]): boolean =>
	typeof from !== 'string' && edge.props.some((prop) => givesProp(prop, from[0]!));

/** Where a child's prop comes from in the component that places it: a text, one of its own props, or neither. */
function throughEdge(edge: SemanticComponentEdge, from: OwnId[1]): OwnId[1] | undefined {
	if (typeof from === 'string') return from;
	const [name, ...rest] = from;
	const prop = name === undefined ? undefined : edge.props.findLast((candidate) => givesProp(candidate, name));
	if (!prop) return undefined;
	if (prop.kind === 'spread' || prop.kind === 'graph-reference')
		return prop.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)
			? propPath(prop.graphNodeId, [...prop.path, ...(prop.kind === 'spread' ? from : rest)])
			: undefined;
	const written = 'value' in prop ? prop.value : 'buildTimeValue' in prop ? prop.buildTimeValue?.value : undefined;
	return rest.length === 0 && (typeof written === 'string' || typeof written === 'number')
		? String(written)
		: undefined;
}
