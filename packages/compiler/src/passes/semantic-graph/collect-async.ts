import type { JSXTryExpression } from '@markless/yuku';
import { walk, type AwaitExpression, type Node } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { forEachChildNode, isFunctionNode, walkNode } from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { leadingName } from '../../artifact-helpers/names.ts';
import type {
	SemanticGraphAlias,
	SemanticGraphBinding,
	SemanticGraphDependency,
	SemanticStateRead,
} from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	uniqueBy,
	templateReadPath,
} from '../../artifact-helpers/graph-paths.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import { placeAsyncArmText } from './collect-elements.ts';
import { readLocal } from './composite-reads.ts';
import { repeatItemBindsName } from './collect-repeat.ts';
import { readsHidingName } from './row-body-names.ts';
import { resolveSharedInstanceGraphPath } from './collect-shared.ts';
import {
	readRoot,
	resolvedSymbolAt,
	rootBindsInsideRegion,
	type ReadRegion,
} from './collect-expressions.ts';
import {
	asyncBoundaryRequiredDiagnostic,
	asyncPostAwaitDependentReadDiagnostic,
	computedDependencyGraphCycleDiagnostic,
	stateInitialAsyncValueDiagnostic,
} from './diagnostics.ts';
import type { MutableSemanticGraphArtifact, SemanticGraphWalk, WalkState } from './types.ts';

export function collectAsyncBoundary(
	node: JSXTryExpression,
	state: WalkState,
	walk: SemanticGraphWalk,
): void {
	const boundaryId = `boundary:${state.nextBoundaryId++}`;
	const previousBoundaryId = state.currentAsyncBoundaryId;
	const previousArm = state.currentAsyncBoundaryArm;
	const previousArmHost = state.currentAsyncArmHostNodeId;
	const previousCatchBoundaryId = state.currentCatchBoundaryId;
	const { block, handler, pending } = node;
	const errorParam = handler?.param;
	state.graph.asyncBoundaries.push({
		id: boundaryId,
		anchorOrder: state.nextAnchorOrder++,
		...(previousBoundaryId ? { parentBoundaryId: previousBoundaryId } : {}),
		...(previousBoundaryId && previousArm ? { parentBoundaryArm: previousArm } : {}),
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		...(errorParam?.type === 'Identifier' ? { errorName: errorParam.name } : {}),
		keywordSpan: {
			filename: state.filename,
			start: node.start,
			end: node.start + '@try'.length,
		},
	});
	state.currentAsyncBoundaryId = boundaryId;
	state.currentAsyncArmHostNodeId = state.currentHostNodeId;
	const resetParam = handler?.resetParam;
	if (resetParam?.type === 'Identifier')
		state.catchResetBoundaries.set(resetParam.start, boundaryId);
	if (errorParam?.type === 'Identifier')
		state.catchErrorBoundaries.set(errorParam.start, boundaryId);

	// Arm index inside this boundary: 0 = @try, 1 = @pending, 2 = @catch.
	for (const [arm, child] of [[0, block], [2, handler], [1, pending]] as const) {
		if (!child) continue;
		state.currentAsyncBoundaryArm = arm;
		state.currentCatchBoundaryId =
			handler && child === block ? boundaryId : previousCatchBoundaryId;
		placeAsyncArmText(node, child, state);
		walk(child, state);
	}

	state.currentAsyncBoundaryId = previousBoundaryId;
	state.currentAsyncBoundaryArm = previousArm;
	state.currentAsyncArmHostNodeId = previousArmHost;
	state.currentCatchBoundaryId = previousCatchBoundaryId;
}

export function propagateAsyncComputedCapability(graph: MutableSemanticGraphArtifact): void {
	const asyncCapableIds = new Set(
		graph.graphBindings
			.filter((binding) => binding.kind === 'computed' && binding.async === true)
			.map((binding) => binding.id),
	);
	let changed = true;

	while (changed) {
		changed = false;

		for (const binding of graph.graphBindings) {
			if (binding.kind !== 'computed' || asyncCapableIds.has(binding.id)) continue;

			const dependsOnAsync = (binding.dependencies ?? []).some((dependency) =>
				asyncCapableIds.has(dependency.graphNodeId),
			);
			if (!dependsOnAsync) continue;

			asyncCapableIds.add(binding.id);
			changed = true;
		}
	}

	graph.graphBindings = graph.graphBindings.map((binding) => {
		if (binding.kind !== 'computed') return binding;

		return {
			...binding,
			asyncCapable: asyncCapableIds.has(binding.id),
		};
	});
}

// Runs after propagateAsyncComputedCapability: a state() whose initial value reads an async value is refused, and keeps no initializer to emit.
export function refuseStatesStartingFromAsync(state: WalkState): void {
	const graph = state.graph;
	const bindingsById = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));
	const asyncRoot = (binding: SemanticGraphBinding): SemanticGraphBinding | undefined => {
		const seen = new Set<string>();
		const queue = [binding];
		while (queue.length > 0) {
			const next = queue.shift()!;
			if (seen.has(next.id)) continue;
			seen.add(next.id);
			if (next.async === true) return next;
			for (const dependency of next.dependencies ?? []) {
				const read = bindingsById.get(dependency.graphNodeId);
				if (read?.kind === 'computed' && read.asyncCapable === true) queue.push(read);
			}
		}
		return undefined;
	};
	const refused = new Set<string>();

	for (const record of state.stateInitializerReads) {
		const stateBinding = bindingsById.get(record.graphNodeId);
		if (!stateBinding) continue;
		for (const dependency of record.reads) {
			const read = bindingsById.get(dependency.graphNodeId);
			if (read?.kind !== 'computed' || read.asyncCapable !== true) continue;
			const root = asyncRoot(read) ?? read;
			graph.diagnostics.push(
				stateInitialAsyncValueDiagnostic({
					stateName: stateBinding.name,
					asyncName: root.name,
					...(root.id === read.id ? {} : { viaName: read.name }),
					source: expressionSource(record.initial, state.source),
					sourceSpan: sourceSpan(record.initial, state.filename),
				}),
			);
			refused.add(stateBinding.id);
			break;
		}
	}
	if (refused.size === 0) return;

	graph.graphBindings = graph.graphBindings.map((binding) => {
		if (!refused.has(binding.id)) return binding;
		const { initializerSource: _source, initialValue: _value, nativeExpression: _tree, ...rest } =
			binding;
		return rest;
	});
}

export function finalizeComputedDependencies(state: WalkState): void {
	for (const pending of state.pendingComputedDependencies) {
		const owner = pendingDeriveOwner(pending, state);
		const previousSharedDefinitionId = state.currentSharedDefinitionId;
		state.currentSharedDefinitionId = pending.sharedDefinitionId;
		const declaringComponentName = owner?.componentName;
		const directBindingNames = new Set(
			graphBindingMap(state.graph, currentGraphScope(state), declaringComponentName).keys(),
		);
		const finalizedDependencies = collectGraphDependencies(
			pending.body,
			state,
			declaringComponentName,
		).filter((dependency) => directBindingNames.has(dependency.local.name));
		state.currentSharedDefinitionId = previousSharedDefinitionId;
		state.graph.graphBindings = state.graph.graphBindings.map((binding) => {
			if (binding.id !== pending.graphNodeId) return binding;
			if (owner && binding !== owner) return binding;
			const dependencies = uniqueBy(
				[...(binding.dependencies ?? []), ...finalizedDependencies],
				(dependency) =>
					`${dependency.graphNodeId}:${dependency.path.join('.')}:${dependency.source}`,
			);
			return { ...binding, dependencies };
		});
	}
}

/**
 * The binding a pending derive was declared as. Sibling components declaring the
 * same local name mint the same graph node id, so the id alone names more than
 * one binding; the derive body sits lexically inside exactly one component, and
 * `componentId` carries that component's span.
 */
export function pendingDeriveOwner(
	pending: { readonly graphNodeId: string; readonly body: Node | undefined },
	state: WalkState,
): SemanticGraphBinding | undefined {
	const candidates = state.graph.graphBindings.filter(
		(binding) => binding.id === pending.graphNodeId,
	);
	if (candidates.length <= 1) return candidates[0];

	const span = pending.body ? sourceSpan(pending.body, state.filename) : null;
	if (!span) return undefined;

	const declaring = candidates.filter((binding) =>
		componentSpanContains(binding.componentId, span.start, span.end),
	);
	return declaring.length === 1 ? declaring[0] : undefined;
}

function componentSpanContains(
	componentId: string | undefined,
	start: number,
	end: number,
): boolean {
	if (!componentId) return false;
	const [, rawStart, rawEnd] = componentId.split(':');
	const componentStart = Number(rawStart);
	const componentEnd = Number(rawEnd);
	if (!Number.isFinite(componentStart) || !Number.isFinite(componentEnd)) return false;

	return start >= componentStart && end <= componentEnd;
}

export function collectComputedDependencyCycleDiagnostics(
	graph: MutableSemanticGraphArtifact,
): void {
	const computedById = new Map(
		graph.graphBindings
			.filter((binding) => binding.kind === 'computed')
			.map((binding) => [binding.id, binding]),
	);
	const visited = new Set<string>();
	const active = new Map<string, number>();
	const stack: SemanticGraphBinding[] = [];
	const reported = new Set<string>();

	const visit = (binding: SemanticGraphBinding): void => {
		if (visited.has(binding.id)) return;
		const activeIndex = active.get(binding.id);
		if (activeIndex !== undefined) {
			const cycleBindings = [...stack.slice(activeIndex), binding];
			const names = cycleBindings.map((candidate) => candidate.name);
			const key = canonicalCycleKey(names);
			if (reported.has(key)) return;
			reported.add(key);
			graph.diagnostics.push(computedDependencyGraphCycleDiagnostic({ cycle: names }));
			return;
		}

		active.set(binding.id, stack.length);
		stack.push(binding);
		for (const dependency of binding.dependencies ?? []) {
			const target = computedById.get(dependency.graphNodeId);
			if (target) visit(target);
		}
		stack.pop();
		active.delete(binding.id);
		visited.add(binding.id);
	};

	for (const binding of computedById.values()) visit(binding);
}

function canonicalCycleKey(cycle: ReadonlyArray<string>): string {
	const members = cycle.slice(0, -1);
	if (members.length === 0) return cycle.join('->');
	return members
		.map((_, index) => [...members.slice(index), ...members.slice(0, index)].join('->'))
		.sort()[0];
}

export function collectAsyncBoundaryDiagnostics(
	graph: MutableSemanticGraphArtifact,
	repeatCollectionSpans: ReadonlyMap<string, SourceSpan>,
): void {
	const bindings = graphBindingMap(graph, null);
	const aliases = semanticAliasMap(graph, null);
	const bindingsById = new Map(graph.graphBindings.map((binding) => [binding.id, binding]));

	for (const repeat of graph.keyedRepeats) {
		if (repeat.asyncBoundaryId || !repeat.collectionGraphNodeId) continue;
		const binding = bindingsById.get(repeat.collectionGraphNodeId);
		if (binding?.kind !== 'computed' || binding.asyncCapable !== true) continue;
		const sourceSpan = repeatCollectionSpans.get(repeat.id);
		graph.diagnostics.push(
			asyncBoundaryRequiredDiagnostic(
				{ source: repeat.collectionSource, ...(sourceSpan ? { sourceSpan } : {}) },
				binding,
			),
		);
	}

	const asyncBehind = (
		source: string,
		computedGraphNodeId: string | undefined,
		componentName: string | undefined,
	) => {
		const binding =
			(
				resolveGraphPath(source, bindings, aliases) ??
				resolveSharedInstanceGraphPath(source, graph, componentName)
			)?.binding ?? (computedGraphNodeId ? bindingsById.get(computedGraphNodeId) : undefined);
		return binding?.kind === 'computed' && binding.asyncCapable === true ? binding : undefined;
	};
	for (const read of graph.templateReads) {
		if (read.asyncBoundaryId) continue;
		const binding = asyncBehind(
			templateReadPath(read),
			read.computedGraphNodeId,
			read.componentName,
		);
		if (binding) graph.diagnostics.push(asyncBoundaryRequiredDiagnostic(read, binding));
	}
	for (const site of graph.branchSites) {
		if (site.asyncBoundaryId || site.testReadsRowItem) continue;
		const binding = asyncBehind(
			site.testReadPath ?? site.testSource,
			site.testComputedGraphNodeId,
			site.componentName,
		);
		if (binding)
			graph.diagnostics.push(
				asyncBoundaryRequiredDiagnostic(
					{ source: site.testSource, sourceSpan: site.keywordSpan },
					binding,
				),
			);
	}
}

export function collectGraphDependencies(
	node: Node | undefined,
	state: WalkState,
	componentName: string | undefined = state.currentComponentName ?? undefined,
	// Only the reads that happen whenever the node runs: none in a function it makes or on one side of a choice.
	alwaysRead = false,
): ReadonlyArray<SemanticGraphDependency> {
	const dependencies: SemanticGraphDependency[] = [];
	// A name resolves in the component reading it: a same-file component's prop of that name is another binding.
	const bindings = graphBindingMap(state.graph, currentGraphScope(state), componentName);
	const aliases = semanticAliasMap(state.graph, currentGraphScope(state), componentName);

	const visit = (candidate: Node): void => {
		if (isFunctionNode(candidate)) {
			if (candidate.body && !alwaysRead) visit(candidate.body);
			return;
		}

		if (alwaysRead && candidate.type === 'ConditionalExpression') return visit(candidate.test);
		if (alwaysRead && candidate.type === 'LogicalExpression') return visit(candidate.left);

		if (candidate.type === 'CallExpression' && candidate.callee.type === 'MemberExpression') {
			visit(candidate.callee.object);
			candidate.arguments.forEach(visit);
			return;
		}

		if (candidate.type === 'Property') {
			if (candidate.computed) visit(candidate.key);
			visit(candidate.value);
			return;
		}

		if (candidate.type === 'MemberExpression' || candidate.type === 'Identifier') {
			const dependency = graphDependency(candidate, state, bindings, aliases, node ?? null);
			if (dependency) dependencies.push(dependency);
			if (dependency || candidate.type === 'Identifier') return;
			visit(candidate.object);
			if (candidate.computed) visit(candidate.property);
			return;
		}

		forEachChildNode(candidate, visit);
	};

	if (node) visit(node);

	return uniqueBy(
		dependencies,
		(dependency) =>
			`${dependency.graphNodeId}:${dependency.path.join('.')}:${dependency.source}`,
	);
}

export function collectAsyncComputedPostAwaitReads(
	computedName: string,
	body: Node | undefined,
	state: WalkState,
): void {
	const firstAwait = findFirstAwait(body);
	if (!body || !firstAwait) return;

	// A static-path read is already a dependency, so it is in the key and the runner binds it before run().
	for (const read of postAwaitGraphReads(body, firstAwait, state)) {
		if (read.awaitedSegment)
			state.graph.diagnostics.push(
				asyncPostAwaitDependentReadDiagnostic(computedName, read.read, read.awaitedSegment),
			);
	}
}

function graphDependency(
	node: Node,
	state: WalkState,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
	aliases: ReadonlyMap<string, SemanticGraphAlias>,
	bodyRegion: ReadRegion | null,
): SemanticGraphDependency | null {
	if (!namesGraphBinding(node, state, bodyRegion)) return null;

	const source = expressionSource(node, state.source);
	const root = leadingName(source);
	if (readsHidingName(node, state) || (root && repeatItemBindsName(root, state))) return null;
	// Own scope first: a factory local and the instance local naming it routinely collide.
	const resolved =
		resolveGraphPath(source, bindings, aliases) ??
		resolveSharedInstanceGraphPath(
			source,
			state.graph,
			state.currentComponentName,
			state.currentSharedDefinitionId,
		);
	if (!resolved) return null;
	const local = readLocal(node);
	if (!local)
		throw new Error(
			`A graph read of ${source} resolved to ${resolved.binding.id} without a static name and members.`,
		);

	return { source, graphNodeId: resolved.binding.id, path: resolved.path, local };
}

/**
 * Whether the leftmost identifier of a candidate dependency really names a
 * graph binding, rather than something else the derive body spells the same
 * way. The question is asked of yuku's resolved references, because a name is
 * not an identity: the `total` in `const total = rate * 3` is a declaration and
 * refers to nothing, and the `total` that follows it refers to that local, not
 * to the derive named `total`. Matching by name records the derive as its own
 * dependency and the graph then reports a legal derive as a cycle on itself.
 */
function namesGraphBinding(
	node: Node,
	state: WalkState,
	bodyRegion: ReadRegion | null,
): boolean {
	// A declaration site has no reference row at all, so it reads nothing.
	if (resolvedSymbolAt(state.semantic(), readRoot(node).start) === null) return false;

	// A binding the derive body declares itself - a `const`, a callback
	// parameter - shadows any graph binding of the same name.
	return !rootBindsInsideRegion(node, state, bodyRegion);
}

type AwaitSpan = { readonly start: number; readonly end: number };

/** The await written first: a walk meets nodes in the order they start. */
function findFirstAwait(node: Node | undefined): AwaitSpan | null {
	let first: AwaitExpression | null = null;
	if (node)
		walk(node, {
			AwaitExpression(found, path) {
				first = found;
				path.stop();
			},
		});
	return first;
}

type PostAwaitRead = {
	readonly read: SemanticStateRead;
	/** The computed member segment whose value comes from the awaited work, when there is one. */
	readonly awaitedSegment?: string;
};

function postAwaitGraphReads(
	node: Node,
	firstAwait: AwaitSpan,
	state: WalkState,
): PostAwaitRead[] {
	const reads: PostAwaitRead[] = [];
	const bindings = graphBindingMap(state.graph, currentGraphScope(state), state.currentComponentName ?? undefined);
	const aliases = semanticAliasMap(state.graph, currentGraphScope(state), state.currentComponentName ?? undefined);
	const bodyRegion = node;
	const locals = bodyLocals(node, firstAwait, state);
	const readAt = (candidate: Node): SemanticStateRead | null =>
		postAwaitRead(candidate, firstAwait.end, state, bindings, aliases, bodyRegion);
	// `items[await key()]` reads `items` only once its own key's await resolves.
	const readAnywhere = (candidate: Node): SemanticStateRead | null =>
		postAwaitRead(candidate, -1, state, bindings, aliases, bodyRegion);

	const visit = (candidate: Node): void => {
		if (candidate.type === 'Property') {
			if (candidate.computed) visit(candidate.key);
			visit(candidate.value);
			return;
		}

		if (candidate.type === 'MemberExpression') {
			const read = readAt(candidate);
			if (read) {
				reads.push({ read });
				return;
			}

			if (candidate.computed) {
				const { object, property } = candidate;
				const keyAwaits = containsAwait(property);
				const objectRead = staticPrefixRead(object, keyAwaits ? readAnywhere : readAt);
				if (objectRead) {
					const awaited = keyAwaits || dependsOnAwaitedValue(property, state, locals);
					reads.push({
						read: {
							...objectRead,
							source: expressionSource(candidate, state.source),
							sourceSpan: sourceSpan(candidate, state.filename),
						},
						...(awaited
							? { awaitedSegment: expressionSource(property, state.source) }
							: {}),
					});
				}
				visit(property);
			}
			visit(candidate.object);
			return;
		}

		if (candidate.type === 'Identifier') {
			const read = readAt(candidate);
			if (read) reads.push({ read });
			return;
		}

		forEachChildNode(candidate, visit);
	};

	visit(node);

	return uniqueBy(reads, (read) => `${read.read.sourceSpan?.start}:${read.read.source}`);
}

/** The graph read a computed member hangs off: `items` in `items[k]`, `a.b` in `a.b[k].c`. */
function staticPrefixRead(
	node: Node,
	readAt: (candidate: Node) => SemanticStateRead | null,
): SemanticStateRead | null {
	const direct = readAt(node);
	if (direct) return direct;
	if (node.type === 'MemberExpression') return staticPrefixRead(node.object, readAt);
	return is.Wrapper(node) ? staticPrefixRead(node.expression, readAt) : null;
}

const containsAwait = (node: Node): boolean => findFirstAwait(node) !== null;

type BodyLocals = { readonly all: ReadonlySet<number>; readonly settled: ReadonlySet<number> };

/**
 * Bindings the derive body declares, and those whose value is fixed before the
 * first await starts: declared with their initializer before it and never
 * written after it. Parameters count as settled.
 */
function bodyLocals(body: Node, firstAwait: AwaitSpan, state: WalkState): BodyLocals {
	const all = new Set<number>();
	const settled = new Set<number>();
	const semantic = state.semantic();
	// Where the value of a name lands: at the end of its declaration or of the whole assignment, so `key = await x` lands after the await.
	const landsAt = (name: Node): number => {
		const holder = [...semantic.ancestors(name)].find((node) =>
			is.oneOf(node, ['VariableDeclarator', 'AssignmentExpression', 'UpdateExpression']),
		);
		const target =
			holder?.type === 'VariableDeclarator'
				? holder.id
				: holder?.type === 'AssignmentExpression'
					? holder.left
					: null;
		if (!holder || (target && (name.start < target.start || name.end > target.end)))
			return name.start;
		return holder.end;
	};
	for (const { id, scope, declarations, references } of semantic.bindings) {
		if (scope.node.start < body.start || scope.node.end > body.end) continue;
		all.add(id);
		const [declared] = declarations;
		if (!declared || landsAt(declared) > firstAwait.start) continue;
		if (!references.some(({ isWrite, node }) => isWrite && landsAt(node) > firstAwait.start))
			settled.add(id);
	}
	return { all, settled };
}

/** Whether a computed member key can hold a value produced by awaited work. */
function dependsOnAwaitedValue(node: Node, state: WalkState, locals: BodyLocals): boolean {
	const semantic = state.semantic();
	let awaited = false;
	walkNode(node, (candidate) => {
		if (candidate.type === 'AwaitExpression') awaited = true;
		if (awaited || candidate.type !== 'Identifier') return;
		const id = resolvedSymbolAt(semantic, candidate.start);
		if (id !== null && locals.all.has(id) && !locals.settled.has(id)) awaited = true;
	});
	return awaited;
}

function postAwaitRead(
	node: Node,
	firstAwaitEnd: number,
	state: WalkState,
	bindings: ReadonlyMap<string, SemanticGraphBinding>,
	aliases: ReadonlyMap<string, SemanticGraphAlias>,
	bodyRegion: ReadRegion | null,
): SemanticStateRead | null {
	const span = sourceSpan(node, state.filename);
	if (span.start <= firstAwaitEnd) return null;

	// A binding the derive body declares itself is a local value, not graph
	// state, even when an identically named alias exists elsewhere in the
	// module. Snapshotting into such a local before the first await is the
	// prescribed fix for this diagnostic; the graph read that fed it is checked
	// on its own.
	if (rootBindsInsideRegion(node, state, bodyRegion)) return null;

	const source = expressionSource(node, state.source);
	if (!resolveGraphPath(source, bindings, aliases)) return null;

	return {
		source,
		...(state.currentSharedDefinitionId
			? { sharedDefinitionId: state.currentSharedDefinitionId }
			: {}),
		sourceSpan: span,
	};
}

function currentGraphScope(state: WalkState): string | null {
	return state.currentSharedDefinitionId ?? null;
}
