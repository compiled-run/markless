import { resolveSharedInstanceGraphPath } from '../semantic-graph/collect-shared.ts';
import type { SemanticGraphArtifact, SemanticGraphBinding } from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	runtimeGraphReadPath,
	templateReadPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';

export const TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX = 'computed:templateExpression:';

export type BoundaryRunnerRead = {
	readonly source: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
};

export type BoundaryRunnerResolution = {
	readonly authored: BoundaryRunnerRead | null;
	readonly runnerGraphNodeId: string | null;
	readonly reads: ReadonlyArray<BoundaryRunnerRead>;
	// Joined template values and @if/@switch tests the settled block reads, computed once its gate settles.
	readonly derivedGraphNodeIds: ReadonlyArray<string>;
	readonly unresolvedSources: ReadonlyArray<string>;
	// No async value to wait for: the @try is settled when it first renders.
	readonly waitsOnNothing: boolean;
};

export const ASYNC_GATE_GRAPH_NODE_PREFIX = 'computed:asyncGate:';

type BoundaryGateReads = {
	readonly reads: ReadonlyArray<BoundaryRunnerRead>;
	readonly derivedGraphNodeIds: ReadonlyArray<string>;
	readonly unresolvedSources: ReadonlyArray<string>;
	readonly unresolvedInTryArm: boolean;
};

// Async boundary runner identity is a semantic-graph fact. Emitters must not
// infer it from payload or protocol lists, which intentionally have different
// ordering after the protocol expands dependency closures.
export function resolveBoundaryRunners(
	semanticGraph: SemanticGraphArtifact,
): ReadonlyMap<string, BoundaryRunnerResolution> {
	const bindingsById = new Map(
		semanticGraph.graphBindings.map((binding) => [binding.id, binding]),
	);
	const gateReads = collectBoundaryGateReads(semanticGraph);
	return new Map(
		semanticGraph.asyncBoundaries.map((boundary) => {
			const { reads, derivedGraphNodeIds, unresolvedSources, unresolvedInTryArm } = gateReads.get(boundary.id)!;
			const joined = boundary.gateGraphNodeId
				? bindingsById.get(boundary.gateGraphNodeId)
				: undefined;
			const authored: BoundaryRunnerRead | null = joined
				? { source: joined.name, graphNodeId: joined.id, path: [] }
				: (coveringGateRead(reads, bindingsById) ?? null);
			return [
				boundary.id,
				{
					authored,
					runnerGraphNodeId: authored?.graphNodeId ?? null,
					// An async gate is the boundary's own: it is watched so a handler's rejection shows.
					reads: joined?.async ? [...reads, authored!] : reads,
					derivedGraphNodeIds,
					unresolvedSources,
					waitsOnNothing: reads.length === 0 && !unresolvedInTryArm && !boundary.waitsForInner,
				},
			] as const;
		}),
	);
}

type MintingGraph = Omit<SemanticGraphArtifact, 'graphBindings' | 'asyncBoundaries'> & {
	graphBindings: SemanticGraphBinding[];
	asyncBoundaries: Array<SemanticGraphArtifact['asyncBoundaries'][number]>;
};

/** A @try reading several async values settles on one minted sync computed over all of them, so every reader gates on the whole set. */
export function mintAsyncBoundaryGates(semanticGraph: MintingGraph): void {
	const bindingsById = new Map(
		semanticGraph.graphBindings.map((binding) => [binding.id, binding]),
	);
	const gateReads = collectBoundaryGateReads(semanticGraph);
	const handlerTargets = handlerCatchBoundaryIds(semanticGraph);
	semanticGraph.asyncBoundaries = semanticGraph.asyncBoundaries.map((boundary) => {
		const { reads } = gateReads.get(boundary.id)!;
		// A handler's rejection fails the boundary's own gate, never a value other blocks read too.
		const ownGate = handlerTargets.has(boundary.id);
		if (!ownGate && (reads.length < 2 || coveringGateRead(reads, bindingsById))) return boundary;
		const gates = reads.flatMap((read) => {
			const binding = bindingsById.get(read.graphNodeId);
			return binding ? [binding] : [];
		});
		return withGate(semanticGraph, boundary, gates, ownGate);
	});
}

/** A block that loads nothing shows its `@pending` for a @try inside it only when it has something to settle on. */
export function mintGatesForInnerWaits(semanticGraph: MintingGraph, waiting: ReadonlySet<string>): void {
	if (waiting.size === 0) return;
	const runners = resolveBoundaryRunners(semanticGraph);
	semanticGraph.asyncBoundaries = semanticGraph.asyncBoundaries.map((boundary) =>
		waiting.has(boundary.id) && runners.get(boundary.id)!.waitsOnNothing
			? {
					...(boundary.gateGraphNodeId ? boundary : withGate(semanticGraph, boundary, [], true)),
					waitsForInner: true as const,
				}
			: boundary,
	);
}

function withGate(
	semanticGraph: MintingGraph,
	boundary: MintingGraph['asyncBoundaries'][number],
	gates: ReadonlyArray<SemanticGraphBinding>,
	async: boolean,
): MintingGraph['asyncBoundaries'][number] {
	const index = boundary.id.slice(boundary.id.lastIndexOf(':') + 1);
	const graphNodeId = `${ASYNC_GATE_GRAPH_NODE_PREFIX}${index}`;
	const componentName = gates.find((gate) => gate.componentName)?.componentName ?? boundary.componentName;
	semanticGraph.graphBindings.push({
		id: graphNodeId,
		name: `marklessAsyncGate${index}`,
		kind: 'computed',
		writable: false,
		async,
		asyncCapable: true,
		functionSource: `${async ? 'async ' : ''}() => [${gates.map((gate) => gate.name).join(', ')}]`,
		dependencies: gates.map((gate) => ({
			source: gate.name,
			graphNodeId: gate.id,
			path: [],
			local: { name: gate.name, members: [] },
		})),
		...(componentName ? { componentName } : {}),
	});
	return { ...boundary, gateGraphNodeId: graphNodeId };
}

/** Boundaries whose `@catch` a handler, callback prop or child component inside their @try arm rejects into. */
export function handlerCatchBoundaryIds(
	semanticGraph: Pick<SemanticGraphArtifact, 'events' | 'componentEdges'>,
): ReadonlySet<string> {
	const ids = new Set<string>();
	for (const event of semanticGraph.events)
		for (const id of [event.handlerCatchBoundaryId, event.dispatchCatchBoundaryId]) if (id) ids.add(id);
	for (const edge of semanticGraph.componentEdges) {
		if (edge.catchBoundaryId) ids.add(edge.catchBoundaryId);
		for (const prop of edge.props)
			if ('catchBoundaryId' in prop && prop.catchBoundaryId) ids.add(prop.catchBoundaryId);
	}
	return ids;
}

// One read settles the boundary alone when it reaches every other read through sync computeds only; an async value keeps its last answer past a failed input.
function coveringGateRead(
	reads: ReadonlyArray<BoundaryRunnerRead>,
	bindingsById: ReadonlyMap<string, SemanticGraphBinding>,
): BoundaryRunnerRead | undefined {
	return reads.find((candidate) => {
		const closure = new Set<string>();
		const visit = (graphNodeId: string): void => {
			const binding = bindingsById.get(graphNodeId);
			if (binding?.async === true && graphNodeId !== candidate.graphNodeId) return;
			for (const dependency of binding?.dependencies ?? []) {
				if (closure.has(dependency.graphNodeId)) continue;
				closure.add(dependency.graphNodeId);
				visit(dependency.graphNodeId);
			}
		};
		if (bindingsById.get(candidate.graphNodeId)?.async !== true) visit(candidate.graphNodeId);
		return reads.every(
			(read) => read === candidate || closure.has(read.graphNodeId),
		);
	});
}

function collectBoundaryGateReads(
	semanticGraph: SemanticGraphArtifact,
): ReadonlyMap<string, BoundaryGateReads> {
	const bindingsById = new Map(
		semanticGraph.graphBindings.map((binding) => [binding.id, binding]),
	);
	// A boundary's names are its own component's: same-file components may each declare one.
	const scopes = new Map<string | undefined, ReturnType<typeof scopeOf>>();
	const scopeOf = (componentName: string | undefined) => ({
		bindings: graphBindingMap(semanticGraph, undefined, componentName),
		aliases: semanticAliasMap(semanticGraph, undefined, componentName),
	});
	const scoped = (componentName: string | undefined) => {
		let scope = scopes.get(componentName);
		if (!scope) scopes.set(componentName, (scope = scopeOf(componentName)));
		return scope;
	};
	const boundaryComponent = new Map(
		semanticGraph.asyncBoundaries.map((boundary) => [boundary.id, boundary.componentName]),
	);
	type GateRead = {
		readonly source: string;
		readonly pathSource?: string;
		readonly asyncBoundaryId?: string | undefined;
		readonly computedGraphNodeId?: string | undefined;
		// The edge already names the node, so a same-named local elsewhere in the module cannot shadow it.
		readonly graphNodeId?: string;
		readonly path?: ReadonlyArray<string>;
		// An `@if`/`@switch` test: the settled block picks its arm from it.
		readonly branchTest?: true;
		// One value of a joined text: the server writes it into its own place in the arm's markup.
		readonly joinedValue?: true;
		// A read inside an attach function: a name that is not a graph value is the function's own JS.
		readonly attachRead?: true;
		readonly hostNodeId?: string;
	};
	// attach on a @try arm element runs once the block settles, so its async reads gate the block.
	const tryArmHosts = new Map(
		semanticGraph.hostNodes.flatMap((host) =>
			host.asyncBoundaryId && host.asyncBoundaryArm === 0
				? [[host.id, host.asyncBoundaryId] as const]
				: [],
		),
	);
	const boundaryReads: ReadonlyArray<GateRead> = [
		...semanticGraph.templateReads.flatMap((read): ReadonlyArray<GateRead> =>
			read.asyncGateReads &&
			!resolveGraphPath(
				templateReadPath(read),
				scoped(boundaryComponent.get(read.asyncBoundaryId ?? '')).bindings,
				scoped(boundaryComponent.get(read.asyncBoundaryId ?? '')).aliases,
			)
				? read.asyncGateReads.map((gate) => ({
						source: gate.source,
						asyncBoundaryId: read.asyncBoundaryId,
						graphNodeId: gate.graphNodeId,
						path: [],
						hostNodeId: read.hostNodeId,
					}))
				: [read],
		),
		...semanticGraph.templateReads.flatMap((read) =>
			(read.armHoles ?? []).flatMap((hole): ReadonlyArray<GateRead> =>
				hole.computedGraphNodeId
					? [
							{
								source: read.source,
								asyncBoundaryId: read.asyncBoundaryId,
								computedGraphNodeId: hole.computedGraphNodeId,
								joinedValue: true,
								hostNodeId: read.hostNodeId,
							},
						]
					: [],
			),
		),
		...semanticGraph.keyedRepeats.map((repeat) => ({
			source: repeat.collectionSource,
			asyncBoundaryId: repeat.asyncBoundaryId,
			...(repeat.collectionGraphNodeId
				? { graphNodeId: repeat.collectionGraphNodeId, path: repeat.collectionPath }
				: {}),
		})),
		...semanticGraph.componentEdges.flatMap((edge) =>
			edge.props.flatMap((prop) =>
				prop.kind === 'graph-reference'
					? [
							{
								source: prop.source,
								asyncBoundaryId: edge.asyncBoundaryId,
								graphNodeId: prop.graphNodeId,
								path: prop.path,
							},
						]
					: [],
			),
		),
		...semanticGraph.behaviors.flatMap((behavior): ReadonlyArray<GateRead> => {
			const host = tryArmHosts.get(behavior.hostNodeId);
			return host
				? (behavior.readSources ?? []).map((source) => ({
						source,
						asyncBoundaryId: host,
						attachRead: true as const,
					}))
				: [];
		}),
		...semanticGraph.branchSites.flatMap((site): ReadonlyArray<GateRead> =>
			site.asyncBoundaryId && site.asyncBoundaryArm === 0 && !site.testReadsRowItem
				? [
						{
							source: site.testReadPath ?? site.testSource,
							asyncBoundaryId: site.asyncBoundaryId,
							computedGraphNodeId: site.testComputedGraphNodeId,
							branchTest: true,
						},
					]
				: [],
		),
	];

	const hostArm = new Map(semanticGraph.hostNodes.map((host) => [host.id, host.asyncBoundaryArm]));
	return new Map(
		semanticGraph.asyncBoundaries.map((boundary) => {
			const { bindings, aliases } = scoped(boundary.componentName);
			const reads: BoundaryRunnerRead[] = [];
			const unresolvedSources: string[] = [];
			let unresolvedInTryArm = false;
			const seenGraphNodeIds = new Set<string>();
			const derivedGraphNodeIds = new Set<string>();
			for (const read of boundaryReads) {
				if (read.asyncBoundaryId !== boundary.id) continue;
				const composite = read.computedGraphNodeId
					? bindingsById.get(read.computedGraphNodeId)
					: undefined;
				const named = read.graphNodeId ? bindingsById.get(read.graphNodeId) : undefined;
				const resolved = composite
					? { binding: composite, path: [] }
					: named
						? { binding: named, path: read.path ?? [] }
						: (resolveGraphPath(templateReadPath(read), bindings, aliases) ??
							resolveSharedInstanceGraphPath(
								templateReadPath(read),
								semanticGraph,
								boundary.componentName,
							));
				if (!resolved) {
					if (!read.branchTest && !read.attachRead) unresolvedSources.push(read.source);
					// A @pending or @catch read waits on nothing the @try arm shows.
					const arm = read.hostNodeId ? hostArm.get(read.hostNodeId) : undefined;
					if (!read.branchTest && !read.attachRead && (arm === undefined || arm === 0)) unresolvedInTryArm = true;
					continue;
				}
				if (resolved.binding.kind !== 'computed' || resolved.binding.asyncCapable !== true)
					continue;
				const asyncInputs = (resolved.binding.dependencies ?? []).flatMap((dependency) => {
					const binding = bindingsById.get(dependency.graphNodeId);
					return binding?.kind === 'computed' && binding.asyncCapable === true
						? [{ binding, read: dependency }]
						: [];
				});
				// A template value that also reads state is gated by its async inputs alone, so a
				// write to that state updates it in place instead of settling the block again.
				// A test is derived once its async inputs settle, so the arm the server picks reads their values.
				const derived =
					resolved.binding.id.startsWith(TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX) &&
					asyncInputs.length > 0 &&
					(read.branchTest === true ||
						read.joinedValue === true ||
						resolved.binding.joinsText === true ||
						asyncInputs.length < (resolved.binding.dependencies ?? []).length);
				if (derived) derivedGraphNodeIds.add(resolved.binding.id);
				const gates = derived
					? asyncInputs
					: [
							{
								binding: resolved.binding,
								read: { source: read.source, path: resolved.path },
							},
						];
				for (const gate of gates) {
					if (seenGraphNodeIds.has(gate.binding.id)) continue;
					seenGraphNodeIds.add(gate.binding.id);
					reads.push({
						source: gate.read.source,
						graphNodeId: gate.binding.id,
						path: runtimeGraphReadPath(gate.binding, gate.read.path),
					});
				}
			}

			return [
				boundary.id,
				{ reads, derivedGraphNodeIds: [...derivedGraphNodeIds], unresolvedSources, unresolvedInTryArm },
			] as const;
		}),
	);
}

// The names a component's `@catch (name)` arms bind the rejection to; `error` stays bound as before.
export function componentCatchErrorNames(
	semanticGraph: SemanticGraphArtifact,
	componentName: string,
): ReadonlyArray<string> {
	return [
		...new Set([
			'error',
			...semanticGraph.asyncBoundaries.flatMap((boundary) =>
				boundary.componentName === componentName && boundary.errorName ? [boundary.errorName] : [],
			),
		]),
	];
}
