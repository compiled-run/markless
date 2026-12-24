import type { RuntimeGraph } from '@markless/runtime';
import { PROTOCOL_PROPS_GRAPH_NODE_ID, protocolBoundSymbolBase } from '../../../serializer/src/protocol-constants.ts';
import { PROTOCOL_PROP_GRAPH_NODE_PREFIX as PROP } from '../../../serializer/src/protocol-prop-prefix.ts';
import { marklessReboundSymbolId } from '../fns/bound-symbol.ts';
import {
	marklessInstanceScopedGraph,
	marklessInstanceSegments,
	marklessPropRoute,
	type MarklessScopedGraph,
} from '../fns/instance-scope.ts';
import type { ComposedBranchGraph } from '../resume-branches.ts';
import type { PrerenderBoundComposer, PrerenderBoundModule, PrerenderRead } from './evaluator.ts';
import type { BranchOwnerPlacement } from './owner-placement.ts';

type BoundSymbols = Readonly<Record<string, string>>;
type PropRoutes = NonNullable<ComposedBranchGraph['composedGraphProps']>;
type PlacedEdge = {
	readonly id: string;
	readonly boundSymbols?: BoundSymbols;
	readonly props?: ReadonlyArray<{
		readonly name: string;
		readonly kind: string;
		readonly graphNodeId?: string;
		readonly path?: ReadonlyArray<string>;
		readonly excludeNames?: ReadonlyArray<string>;
	}>;
};

export type OwnerRootedRender = {
	readonly composer: PrerenderBoundComposer;
	readonly boundSymbols: BoundSymbols;
	// What one of the owner's edges binds, carried on through the edges above the owner, as a whole render's composition would.
	readonly placedAbove: (boundSymbols: BoundSymbols | undefined) => BoundSymbols | undefined;
	// The owner's compiled @if blocks name the children they draw from the owner; the same edges bind those names on.
	readonly placeBranches: (view: BranchView) => void;
};

type ArmRecords = {
	readonly events?: Array<{ symbolIds: ReadonlyArray<string> }>;
	readonly domUpdates?: Array<{ symbolId?: string }>;
	readonly branches?: ReadonlyArray<BranchRecord>;
};
type BranchRecord = { readonly armRecords?: ReadonlyArray<ArmRecords> };
type BranchView = {
	readonly branches?: ReadonlyArray<BranchRecord>;
	readonly asyncBoundaries?: ReadonlyArray<{ readonly armRecords?: ArmRecords | ReadonlyArray<ArmRecords> }>;
};

// A render rooted at an owner its file placed stands in for each component above it, read where it stands, so bound ids rebind through their edges as in a whole render.
export function ownerRootedRender(
	surface: {
		readonly components: Readonly<
			Record<string, { readonly edges?: ReadonlyArray<PlacedEdge> }>
		>;
	},
	owner: BranchOwnerPlacement,
	module: PrerenderBoundModule,
	graph: RuntimeGraph,
): OwnerRootedRender | undefined {
	const edges = new Map<string, PlacedEdge>();
	for (const component of Object.values(surface.components))
		for (const edge of component.edges ?? []) edges.set(edge.id, edge);
	const page = (graph as MarklessScopedGraph).marklessPageGraph ?? graph;
	const segments = marklessInstanceSegments(owner.ownerPath);
	let composer: PrerenderBoundComposer | undefined;
	let boundSymbols: BoundSymbols | undefined;
	const above: BoundSymbols[] = [];
	let at = 0;
	let path = '';
	const holderRoutes: PropRoutes[] = [];
	let routes = (graph as ComposedBranchGraph).composedGraphProps ?? [];
	for (const step of [...(owner.chain ?? [])].reverse())
		holderRoutes.unshift((routes = handedOnRoutes(edges.get(step.edgeId), routes)));
	for (const [index, step] of (owner.chain ?? []).entries()) {
		const scoped = marklessInstanceScopedGraph(page, owner.moduleRootPath + path);
		const read: PrerenderRead = (graphNodeId, readPath) => {
			const live = marklessPropRoute(holderRoutes[index], graphNodeId, readPath);
			return live ? page.read(live.graphNodeId, live.path) : scoped.read(graphNodeId, readPath);
		};
		module.instanceReads.set(path, read);
		composer = { symbolPrefix: '', read, module, ...(composer && boundSymbols && { bound: { boundSymbols, composer } }) };
		boundSymbols = edges.get(step.edgeId)?.boundSymbols ?? {};
		above.unshift(boundSymbols);
		const next = at + (step.rows ?? 0) + marklessInstanceSegments(step.prefix).length;
		path += segments.slice(at, next).join('');
		at = next;
	}
	const place = (symbolId: string) =>
		above.reduce((id, edge) => marklessReboundSymbolId(edge, id) ?? id, symbolId);
	const placeBranch = (branch: BranchRecord): void => {
		for (const arm of branch.armRecords ?? []) {
			for (const event of arm.events ?? [])
				event.symbolIds = event.symbolIds.map((id) => (protocolBoundSymbolBase(id) ? place(id) : id));
			for (const update of arm.domUpdates ?? [])
				if (update.symbolId && protocolBoundSymbolBase(update.symbolId)) update.symbolId = place(update.symbolId);
			arm.branches?.forEach(placeBranch);
		}
	};
	return (
		composer &&
		boundSymbols && {
			composer,
			boundSymbols,
			placedAbove: (edgeSymbols) =>
				edgeSymbols &&
				Object.fromEntries(
					Object.entries(edgeSymbols).map(([symbolId, bound]) => [symbolId, place(bound)]),
				),
			placeBranches: (view) => {
				view.branches?.forEach(placeBranch);
				for (const boundary of view.asyncBoundaries ?? [])
					for (const arm of [boundary.armRecords ?? []].flat() as ReadonlyArray<ArmRecords>)
						arm.branches?.forEach(placeBranch);
			},
		}
	);
}

// The page tells the owner alone where its props live, so a prop the holder passed straight on is found through the owner's.
function handedOnRoutes(edge: PlacedEdge | undefined, routes: PropRoutes): PropRoutes {
	const handed: Array<PropRoutes[number]> = [];
	for (const prop of edge?.props ?? []) {
		if (prop.kind === 'spread' && prop.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID && !prop.path?.length)
			handed.push(
				...routes.filter(
					({ name }) => !prop.excludeNames?.includes(name) && !edge!.props!.some((own) => own.name === name && own.kind !== 'absent'),
				),
			);
		const route = prop.kind === 'graph-reference' && routes.find((one) => one.name === prop.name);
		if (!route) continue;
		const [name, ...below] =
			prop.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID
				? (prop.path ?? [])
				: prop.graphNodeId?.startsWith(PROP)
					? [prop.graphNodeId.slice(PROP.length), ...(prop.path ?? [])]
					: [];
		const path = route.path ?? [];
		const kept = path.length - below.length;
		// A route that does not end in what was read below the prop says nothing about the prop itself.
		if (name && kept >= 0 && below.every((key, at) => path[kept + at] === key))
			handed.push({ name, graphNodeId: route.graphNodeId, path: path.slice(0, kept) });
	}
	return handed;
}
