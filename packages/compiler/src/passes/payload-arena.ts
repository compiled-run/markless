import type {
	PayloadArenaArtifact,
	PayloadArenaInput,
	PayloadArmRecordSet,
	PayloadBehavior,
	PayloadRowBehavior,
	SemanticBehavior,
	PayloadKeyedRepeat,
	SemanticGraphArtifact,
	SemanticGraphBinding,
	SemanticKeyedRepeat,
	SemanticTemplateRead,
} from '../artifacts.ts';
import { enclosingRowCollection } from './row-mint.ts';
import { behaviorsOfRows, rowInputPaths } from './row-behavior-inputs.ts';
import {
	graphBindingMap,
	templateReadPath,
	resolveGraphPath,
	runtimeGraphDependencyPath,
	runtimeGraphReadPath,
	semanticAliasMap,
	uniqueBy,
} from '../artifact-helpers/graph-paths.ts';
import { createRenderData } from './render-data/index.ts';
import { resolveSharedInstanceGraphPath } from './semantic-graph/collect-shared.ts';
import { choosesValue, testedPropPath } from './semantic-graph/callback-tests.ts';
import { propForwardedElementHandle } from './semantic-graph/collect-elements.ts';

export function planPayloadArena(input: PayloadArenaInput): PayloadArenaArtifact {
	const renderData =
		input.renderData ??
		createRenderData({
			semanticGraph: input.semanticGraph,
			symbolResolver: {
				passId: 'symbol-resolver',
				dynamicImportOwner: 'generated-symbol-resolver',
				symbols: [],
				syncPolicies: [],
				diagnostics: [],
			},
		});
	const bindings = new Map<string, SemanticGraphBinding>();
	const bindingsById = new Map<string, SemanticGraphBinding>();
	const aliases = semanticAliasMap(input.semanticGraph);
	const moduleScopeBindings = {
		bindings: graphBindingMap(input.semanticGraph, null),
		aliases: semanticAliasMap(input.semanticGraph, null),
	};
	// The component a host element belongs to. Its chunk is the only record of
	// which component body a hostNodeId-keyed read was authored in.
	const componentByHostNodeId = new Map<string, string>(
		renderData.chunks.flatMap((chunk) =>
			chunk.hosts.map((host) => [host.hostNodeId, chunk.componentName] as const),
		),
	);
	const readScopeOf = componentGraphScopes(input.semanticGraph, moduleScopeBindings, null);
	// Component scope only: a factory local and the instance local markup names
	// routinely collide, and two sibling parts may each declare the same local, so
	// a module-wide map answers with whichever came last (defect 46). The reading
	// component is the read's own when it carries one, else the one that renders
	// the host it is bound to.
	const resolveTemplateRead = (read: SemanticTemplateRead) => {
		const scope = readScopeOf(read.componentName ?? componentByHostNodeId.get(read.hostNodeId));
		const source = templateReadPath(read);
		return (
			resolveGraphPath(source, scope.bindings, scope.aliases) ??
			resolveSharedInstanceGraphPath(
				source,
				input.semanticGraph,
				componentByHostNodeId.get(read.hostNodeId),
			)
		);
	};

	for (const binding of input.semanticGraph.graphBindings) {
		bindings.set(binding.name, binding);
		bindingsById.set(binding.id, binding);
	}
	// Resolved in the reading component's scope: two components may declare the same local name.
	const resolveInComponent = (source: string, componentName: string | undefined) => {
		const scope = readScopeOf(componentName);
		return resolveGraphPath(source, scope.bindings, scope.aliases)?.binding;
	};
	const instancedDefinitions = sharedDefinitionsInstanced(input.semanticGraph);
	const usedStorageBindings = new Set(
		[
			...input.semanticGraph.graphBindings.filter(
				(binding) =>
					binding.sharedDefinitionId !== undefined &&
					instancedDefinitions.has(binding.sharedDefinitionId),
			),
			...input.semanticGraph.templateReads.map((read) => resolveTemplateRead(read)?.binding),
			...input.semanticGraph.stateReads
				.filter((read) => read.componentName !== undefined)
				.map((read) => resolveInComponent(read.source, read.componentName)),
			...input.semanticGraph.stateWrites
				.filter((write) => write.componentName !== undefined)
				.map((write) => resolveInComponent(write.target, write.componentName)),
		]
			.filter((binding): binding is SemanticGraphBinding => binding?.storage !== undefined)
			.map((binding) => binding.id),
	);

	// One key is one node, however many declarations in this module name it.
	const storageBindings = uniqueBy(
		input.semanticGraph.graphBindings.filter(
			(binding) => binding.storage !== undefined && usedStorageBindings.has(binding.id),
		),
		(binding) => binding.id,
	);
	const cells = input.semanticGraph.graphBindings
		.filter(
			(binding) =>
				binding.kind === 'state' &&
				(binding.storage === undefined || storageBindings.includes(binding)),
		)
		.map((binding) => ({
			graphNodeId: binding.id,
			name: binding.name,
			valueKind: binding.valueKind ?? 'unknown',
		}));
	const computed = input.semanticGraph.graphBindings
		.filter((binding) => binding.kind === 'computed')
		.map((binding) => ({
			graphNodeId: binding.id,
			name: binding.name,
			async: binding.async === true,
			functionSource: binding.functionSource,
			dependencies: binding.dependencies?.map((dependency) => {
				const target = bindingsById.get(dependency.graphNodeId);
				return target
					? { ...dependency, path: runtimeGraphDependencyPath(target, dependency.path) }
					: dependency;
			}),
		}));
	const sharedDefinitions = input.semanticGraph.sharedDefinitions.map((definition) => {
		const graphNodeIds = input.semanticGraph.graphBindings
			.filter((binding) => binding.sharedDefinitionId === definition.id)
			.map((binding) => binding.id);

		return {
			id: definition.id,
			name: definition.name,
			exportedName: definition.exportedName,
			...(definition.scope ? { scope: definition.scope } : {}),
			...(definition.dependencies ? { dependencies: definition.dependencies } : {}),
			...(definition.returnProperties
				? { returnProperties: definition.returnProperties }
				: {}),
			graphNodeIds,
		};
	});
	const locators = renderData.hosts.map((hostNode, index) => ({
		hostNodeId: hostNode.hostNodeId,
		strategy: 'dom-order' as const,
		index,
		tagName: hostNode.tagName,
	}));
	const behaviorInputResolver =
		(behavior: SemanticBehavior): ResolveInput =>
		(source) => {
			const scope = readScopeOf(behavior.componentName);
			return (
				resolveGraphPath(source, scope.bindings, scope.aliases) ??
				resolveSharedInstanceGraphPath(source, input.semanticGraph, behavior.componentName)
			);
		};
	const behaviors = input.semanticGraph.behaviors.map((behavior) =>
		payloadBehavior(behavior, behaviorInputResolver(behavior)),
	);
	// A sibling part's destructured prop shares the page's handle name, so an
	// `el=` binding resolves in the component that authored it, not module-wide.
	const handleScopeOf = componentGraphScopes(input.semanticGraph, { bindings, aliases });
	const keyedRepeats = renderData.repeats.flatMap((repeat): PayloadKeyedRepeat[] => {
		const nested = input.semanticGraph.keyedRepeats.find(
			(candidate) => candidate.id === repeat.repeatId && candidate.enclosingRepeatId,
		);
		const rowCollection = nested ? enclosingRowCollection(input.semanticGraph, nested.id) : null;
		const collection =
			nested?.enclosingItemPath || rowCollection
				? eachEnclosingRowCollection(nested!, input.semanticGraph, bindingsById)
				: repeat.collectionGraphNodeId
					? clientCollection(repeat.collectionGraphNodeId, repeat.collectionPath, bindingsById)
					: null;
		if (!collection) return [];

		const rowElementHandles = input.semanticGraph.elementHandleBindings.flatMap((binding) => {
			if (binding.rowOwner?.repeatId !== repeat.repeatId) return [];
			const graphBinding = resolveElementHandleBinding(binding, input, handleScopeOf);
			if (!graphBinding || graphBinding.kind !== 'element') return [];
			return [
				{
					hostNodeId: binding.hostNodeId,
					handleId: graphBinding.id,
					name: graphBinding.name,
					...(graphBinding.plural ? { plural: true as const } : {}),
				},
			];
		});
		const rowBehaviors = behaviorsOfRows(input.semanticGraph.behaviors, repeat.repeatId).map((behavior) =>
			rowPayloadBehavior(behavior, behaviorInputResolver(behavior)),
		);

		return [
			{
				id: repeat.repeatId,
				parentHostNodeId: repeat.parentHostNodeId,
				...(repeat.ownerHostNodeId ? { ownerHostNodeId: repeat.ownerHostNodeId } : {}),
				...(repeat.rowHostNodeId ? { rowHostNodeId: repeat.rowHostNodeId } : {}),
				collectionGraphNodeId: collection.graphNodeId,
				collectionPath: collection.path,
				keyPath: repeat.keyPath,
				...(repeat.keyParts ? { keyParts: repeat.keyParts } : {}),
				...(nested?.enclosingRepeatId ? { enclosingRepeatId: nested.enclosingRepeatId } : {}),
				...(nested?.enclosingItemPath ? { enclosingItemPath: nested.enclosingItemPath } : {}),
				...(rowCollection ? { enclosingRowCollection: rowCollection } : {}),
				...(rowElementHandles.length > 0 ? { rowElementHandles } : {}),
				...(rowBehaviors.length > 0 ? { rowBehaviors } : {}),
			},
		];
	});
	const viewDomUpdates = input.semanticGraph.templateReads.flatMap((read) => {
		// A read authored directly in a branch arm has no host of its own: bound
		// to the enclosing element it would erase the sibling arm's markers, so
		// it drives the arm's range instead (branchContentReads below).
		if (read.armScopeBranchSiteId || read.armScopeBoundaryId) return [];
		// A read projected into a child edge's children has no element here either:
		// written to the enclosing host it replaces that host's whole content.
		if (read.projectedComponentEdgeId && !read.projectedBeside) return [];
		const { hostNodeId, target } = read.projectedBeside ?? read;
		if (read.computedGraphNodeId) {
			return [
				{
					hostNodeId,
					source: read.source,
					graphNodeId: read.computedGraphNodeId,
					path: [],
					target,
				},
			];
		}

		const resolved = resolveTemplateRead(read);
		if (!resolved) return [];

		return [
			{
				hostNodeId,
				source: read.source,
				graphNodeId: resolved.binding.id,
				path: runtimeGraphReadPath(
					resolved.binding,
					choosesValue(target)
						? testedPropPath(
								input.semanticGraph.callbackTests,
								read.componentName,
								resolved.binding.id,
								resolved.path,
							)
						: resolved.path,
				),
				target,
			},
		];
	});
	const branchContentReads = input.semanticGraph.templateReads.flatMap((read) => {
		if (!read.armScopeBranchSiteId) return [];
		const entry = { branchSiteId: read.armScopeBranchSiteId, source: read.source };
		if (read.computedGraphNodeId)
			return [{ ...entry, graphNodeId: read.computedGraphNodeId, path: [] }];
		const resolved = resolveTemplateRead(read);
		if (!resolved) return [];
		return [
			{
				...entry,
				graphNodeId: resolved.binding.id,
				path: runtimeGraphReadPath(resolved.binding, resolved.path),
			},
		];
	});
	const elementHandles = input.semanticGraph.elementHandleBindings.flatMap((binding) => {
		if (binding.rowOwner || binding.keyedRepeatScopeIds.length > 0) return [];

		const graphBinding = resolveElementHandleBinding(binding, input, handleScopeOf);
		if (!graphBinding || graphBinding.kind !== 'element') return [];

		return [
			{
				hostNodeId: binding.hostNodeId,
				handleId: graphBinding.id,
				name: graphBinding.name,
				...(graphBinding.plural ? { plural: true as const } : {}),
			},
		];
	});
	// Unified comment-anchor stream: branch sites and async boundaries share
	// one document-order allocator (rank derives from collection anchorOrder).
	const anchorRank = new Map(
		[
			// Arm-scoped branch sites render as anchor-less ternaries (need 8);
			// they must not consume comment-anchor ranks.
			...renderData.branches.filter((site) => !site.asyncBoundaryId),
			...renderData.boundaries,
		]
			.sort((left, right) => left.anchorOrder - right.anchorOrder)
			.map(
				(record, rank) =>
					[
						'branchSiteId' in record ? record.branchSiteId : record.boundaryId,
						rank,
					] as const,
			),
	);
	// D3: content inside a boundary arm lives in the boundary's own coordinate
	// space. Each arm's locators index from 0 = first element after the start
	// anchor in that arm's rendered content; resume adds the anchor's live
	// element-walk offset. Static indexes are the plain-content plan — the SSR
	// compose step replaces them with the rendered arm's truth.
	const boundaryArmRecords = (boundaryId: string): ReadonlyArray<PayloadArmRecordSet> =>
		[0, 1, 2].map((arm) => {
			const armHosts = renderData.hosts.filter(
				(host) =>
					host.asyncBoundaryId === boundaryId && (host.asyncBoundaryArm ?? 0) === arm,
			);
			const armHostIds = new Set(armHosts.map((hostNode) => hostNode.hostNodeId));
			return {
				locators: armHosts.map((hostNode, index) => ({
					hostNodeId: hostNode.hostNodeId,
					index,
					tagName: hostNode.tagName,
				})),
				events: input.semanticGraph.events.filter((event) =>
					armHostIds.has(event.hostNodeId),
				),
				behaviors: behaviors.filter(
					(behavior) =>
						(behavior.keyedRepeatScopeIds?.length ?? 0) === 0 &&
						armHostIds.has(behavior.hostNodeId),
				),
				elementHandles: elementHandles.filter((handle) =>
					armHostIds.has(handle.hostNodeId),
				),
			};
		});
	const asyncBoundaries = renderData.boundaries.map((boundary) => {
		return {
			id: boundary.boundaryId,
			kind: 'async-boundary' as const,
			anchorOrder: boundary.anchorOrder,
			runnerGraphNodeId: boundary.runnerGraphNodeId,
			initiallyServedArm: boundary.initiallyServedArm,
			armRecords: boundaryArmRecords(boundary.boundaryId),
			startAnchor: {
				strategy: 'dom-order-comment' as const,
				index: (anchorRank.get(boundary.boundaryId) ?? 0) * 2,
			},
			endAnchor: {
				strategy: 'dom-order-comment' as const,
				index: (anchorRank.get(boundary.boundaryId) ?? 0) * 2 + 1,
			},
			asyncReads: boundary.reads,
		};
	});
	return {
		passId: 'payload-arena',
		state: {
			cells,
			storage: storageBindings.map((binding) => ({
				graphNodeId: binding.id,
				key: binding.storage!.key,
			})),
			computed,
			sharedDefinitions,
		},
		view: {
			locators,
			keyedRepeats,
			events: input.semanticGraph.events,
			domUpdates: uniqueBy(
				viewDomUpdates,
				(domUpdate) =>
					`${domUpdate.hostNodeId}:${domUpdateTargetKey(domUpdate.target)}:${domUpdate.graphNodeId}:${domUpdate.path.join('.')}`,
			),
			behaviors: behaviors.filter(
				(behavior) => (behavior.keyedRepeatScopeIds?.length ?? 0) === 0,
			),
			elementHandles,
			asyncBoundaries,
			...(branchContentReads.length > 0 ? { branchContentReads } : {}),
			branchSites: renderData.branches.map((site) => ({
				id: site.branchSiteId,
				anchorOrder: site.anchorOrder,
			})),
		},
		diagnostics: input.stateLowering.diagnostics,
	};
}

type ComponentGraphScope = {
	readonly bindings: ReadonlyMap<string, SemanticGraphBinding>;
	readonly aliases: ReturnType<typeof semanticAliasMap>;
};

/**
 * Name lookup scoped to the component a binding was authored in. A page's
 * `element()` local and a sibling part's destructured prop of the same name are
 * two declarations, and a module-wide map keeps only whichever came last.
 */
function componentGraphScopes(
	graph: PayloadArenaInput['semanticGraph'],
	moduleWide: ComponentGraphScope,
	sharedDefinitionId?: string | null,
): (componentName: string | undefined) => ComponentGraphScope {
	const cache = new Map<string, ComponentGraphScope>();

	return (componentName) => {
		if (componentName === undefined) return moduleWide;
		const cached = cache.get(componentName);
		if (cached) return cached;

		const scope = {
			bindings: graphBindingMap(graph, sharedDefinitionId, componentName),
			aliases: semanticAliasMap(graph, sharedDefinitionId, componentName),
		};
		cache.set(componentName, scope);
		return scope;
	};
}

function resolveElementHandleBinding(
	binding: PayloadArenaInput['semanticGraph']['elementHandleBindings'][number],
	input: PayloadArenaInput,
	scopeOf: (componentName: string | undefined) => ComponentGraphScope,
): SemanticGraphBinding | undefined {
	const shared = resolveSharedInstanceGraphPath(
		binding.handleName,
		input.semanticGraph,
		binding.componentName,
	);
	if (shared?.binding.kind === 'element' && shared.path.length === 0) return shared.binding;

	const scope = scopeOf(binding.componentName);
	const direct = resolveGraphPath(binding.handleName, scope.bindings, scope.aliases);
	if (!direct) return undefined;
	if (direct.binding.kind === 'element' && direct.path.length === 0) return direct.binding;
	if (direct.binding.kind !== 'prop' || !binding.componentName) return undefined;

	const propName = direct.path[0];
	if (!propName || direct.path.length !== 1) return undefined;

	return (
		propForwardedElementHandle(binding.componentName, propName, input.semanticGraph) ??
		undefined
	);
}

function domUpdateTargetKey(
	target: PayloadArenaArtifact['view']['domUpdates'][number]['target'],
): string {
	if (target.kind === 'attribute') return `attribute:${target.name}`;
	if (target.kind === 'property') return `property:${target.name}`;
	if (target.kind === 'text') {
		return `text:${target.prefix ?? ''}:${target.suffix ?? ''}:${target.trueValue ?? ''}:${target.falseValue ?? ''}:${target.textNode ?? ''}:${target.sibling ?? ''}:${target.mark ?? ''}`;
	}
	if (target.kind === 'class')
		return `class:${target.trueValue ?? ''}:${target.falseValue ?? ''}`;
	return target.kind;
}

type ResolveInput = (source: string) => ReturnType<typeof resolveGraphPath>;

function payloadBehavior(
	behavior: PayloadArenaInput['semanticGraph']['behaviors'][number],
	resolve: ResolveInput,
): PayloadBehavior {
	const {
		componentName: _componentName,
		constantInputs,
		functionSpan: _functionSpan,
		functionParameters: _functionParameters,
		statements: _statements,
		cleanupStatements: _cleanupStatements,
		readSources: _readSources,
		carriesBodyFunctions: _carriesBodyFunctions,
		callsFactory: _callsFactory,
		derivedInputs,
		moduleScopeFactory: _moduleScopeFactory,
		...record
	} = behavior;
	const inputGraphReads = behaviorInputGraphReads(
		behavior.inputSources,
		resolve,
		derivedInputs,
	);
	const inputValues = behaviorInputValues(
		behavior.inputSources,
		resolve,
		constantInputs,
		inputGraphReads,
	);
	if (!inputValues && !inputGraphReads) return record;

	return {
		...record,
		...(inputValues ? { inputValues } : {}),
		...(inputGraphReads ? { inputGraphReads } : {}),
	};
}

// An argument naming the row item, a path in it or a destructured name of it reads the row; the rest are as on any element.
function rowPayloadBehavior(
	behavior: PayloadArenaInput['semanticGraph']['behaviors'][number],
	resolve: ResolveInput,
): PayloadRowBehavior {
	const inputPaths = rowInputPaths(behavior);
	const itemSlots = new Set(inputPaths.flatMap((path, index) => (path ? [index] : [])));
	const record = payloadBehavior(behavior, resolve);
	const { inputValues: _inputValues, inputGraphReads: _inputGraphReads, rowItemInputs: _rowItemInputs, ...rest } = record;
	const inputGraphReads = record.inputGraphReads?.filter((read) => !itemSlots.has(read.inputIndex));
	const inputValues = behaviorInputValues(
		behavior.inputSources,
		resolve,
		behavior.constantInputs,
		inputGraphReads,
		itemSlots,
	);
	return {
		...rest,
		inputPaths,
		...(inputValues ? { inputValues } : {}),
		...(inputGraphReads && inputGraphReads.length > 0 ? { inputGraphReads } : {}),
	};
}

function behaviorInputGraphReads(
	inputSources: ReadonlyArray<string>,
	resolve: ResolveInput,
	derivedInputs: SemanticBehavior['derivedInputs'],
): PayloadBehavior['inputGraphReads'] | undefined {
	const graphReads = inputSources.flatMap((inputSource, inputIndex) => {
		const derived = derivedInputs?.find((input) => input.inputIndex === inputIndex);
		if (derived) return [{ inputIndex, source: inputSource, graphNodeId: derived.graphNodeId, path: [] }];
		const resolved = resolve(inputSource);
		if (!resolved) return [];
		// Prop reads stay in the record so composition can remap them to the
		// parent graph node — dropping them left composed child behaviors
		// activating with undefined inputs.
		if (
			resolved.binding.kind !== 'state' &&
			resolved.binding.kind !== 'computed' &&
			resolved.binding.kind !== 'prop'
		) {
			return [];
		}

		return [
			{
				inputIndex,
				source: inputSource,
				graphNodeId: resolved.binding.id,
				path: runtimeGraphReadPath(resolved.binding, resolved.path),
			},
		];
	});

	return graphReads.length > 0 ? graphReads : undefined;
}

// A slot a graph read fills at resume holds null; with nothing known at build time there is no array at all.
function behaviorInputValues(
	inputSources: ReadonlyArray<string>,
	resolve: ResolveInput,
	constantInputs: SemanticBehavior['constantInputs'],
	graphReads: PayloadBehavior['inputGraphReads'],
	itemSlots?: ReadonlySet<number>,
): ReadonlyArray<unknown> | undefined {
	const values: unknown[] = [];
	let known = false;
	for (const [inputIndex, inputSource] of inputSources.entries()) {
		if (itemSlots?.has(inputIndex)) {
			values.push(null);
			continue;
		}
		const constant = constantInputs?.find((input) => input.inputIndex === inputIndex);
		const inputValue =
			(constant ? { value: constant.value } : undefined) ??
			literalBehaviorInputValue(inputSource) ??
			graphInitialBehaviorInputValue(inputSource, resolve);
		if (inputValue) {
			known = true;
			values.push(inputValue.value);
		} else if (graphReads?.some((read) => read.inputIndex === inputIndex)) values.push(null);
		else return undefined;
	}

	return known ? values : undefined;
}

type BehaviorInputValue = {
	readonly value: unknown;
};

function graphInitialBehaviorInputValue(
	source: string,
	resolve: ResolveInput,
): BehaviorInputValue | undefined {
	const resolved = resolve(source);
	if (!resolved || resolved.binding.kind !== 'state') return undefined;

	return pathInitialValue(resolved.binding.initialValue, resolved.path);
}

function pathInitialValue(
	initialValue: unknown,
	path: ReadonlyArray<string>,
): BehaviorInputValue | undefined {
	if (initialValue === undefined) return undefined;

	let value: unknown = initialValue;
	for (const segment of path) {
		if (value === null || value === undefined) return undefined;

		if (Array.isArray(value)) {
			const index = Number(segment);
			if (!Number.isInteger(index) || index < 0 || index >= value.length) {
				return undefined;
			}
			value = value[index];
			continue;
		}

		if (typeof value !== 'object') return undefined;
		const objectValue = value as Record<string, unknown>;
		if (!(segment in objectValue)) return undefined;

		value = objectValue[segment];
	}

	if (value === undefined) return undefined;
	return { value };
}

function literalBehaviorInputValue(source: string): BehaviorInputValue | undefined {
	const valueSource = source.trim();
	if (valueSource === 'true') return { value: true };
	if (valueSource === 'false') return { value: false };
	if (valueSource === 'null') return { value: null };
	if (/^[+-]?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?$/i.test(valueSource)) {
		const value = Number(valueSource);
		// The view payload is bare JSON.parse'd and handed over undecoded: a non-finite input would land as null.
		if (Number.isFinite(value)) return { value };
	}

	const stringValue = literalStringValue(valueSource);
	if (stringValue) return stringValue;

	return undefined;
}

function literalStringValue(source: string): BehaviorInputValue | undefined {
	if (/^"(?:\\.|[^"\\])*"$/.test(source)) {
		try {
			return { value: JSON.parse(source) as unknown };
		} catch {
			return undefined;
		}
	}

	if (/^'(?:\\.|[^'\\])*'$/.test(source)) {
		return {
			value: source.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, '\\'),
		};
	}

	return undefined;
}

// `group.items` inside `@for (const group of groups)` reads `groups` at `['*', 'items']`:
// the wildcard stands for whichever enclosing row an instance of the nested repeat serves.
function eachEnclosingRowCollection(
	repeat: SemanticKeyedRepeat,
	graph: SemanticGraphArtifact,
	bindingsById: ReadonlyMap<string, SemanticGraphBinding>,
): { readonly graphNodeId: string; readonly path: ReadonlyArray<string> } | null {
	const enclosing = graph.keyedRepeats.find(
		(candidate) => candidate.id === repeat.enclosingRepeatId,
	);
	const outer = !enclosing
		? null
		: enclosing.enclosingItemPath
			? eachEnclosingRowCollection(enclosing, graph, bindingsById)
			: enclosing.collectionGraphNodeId
				? clientCollection(enclosing.collectionGraphNodeId, enclosing.collectionPath, bindingsById)
				: null;
	return outer
		? { graphNodeId: outer.graphNodeId, path: [...outer.path, '*', ...(repeat.enclosingItemPath ?? [])] }
		: null;
}

// The client graph holds an async computed as its snapshot; a bare collection read means the resolved value.
function clientCollection(
	graphNodeId: string,
	path: ReadonlyArray<string>,
	bindingsById: ReadonlyMap<string, SemanticGraphBinding>,
): { readonly graphNodeId: string; readonly path: ReadonlyArray<string> } {
	const binding = bindingsById.get(graphNodeId);
	return { graphNodeId, path: binding ? runtimeGraphReadPath(binding, path) : path };
}

// The shared() definitions this module's components instantiate, with every definition their factories compose.
function sharedDefinitionsInstanced(graph: SemanticGraphArtifact): ReadonlySet<string> {
	const instanced = new Set(
		graph.sharedInstances.flatMap((instance) =>
			instance.componentName !== undefined ? [instance.definitionId] : [],
		),
	);
	for (let grew = true; grew; ) {
		grew = false;
		for (const composed of graph.composedSharedInstances ?? []) {
			if (composed.composedBy === undefined || !instanced.has(composed.composedBy)) continue;
			if (instanced.has(composed.definitionId)) continue;
			instanced.add(composed.definitionId);
			grew = true;
		}
	}
	return instanced;
}
