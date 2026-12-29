import { rowSurroundings } from './row-surroundings.ts';
import { collectOwnIds } from '../semantic-graph/own-ids.ts';
import {
	renderAddressedHostNodeIds,
	foldInertHosts,
} from '../../artifact-helpers/addressed-hosts.ts';
import { parseModule } from '../../js-ast.ts';
import type { PublicRenderModuleInput } from '../../artifacts.ts';
import type { JSXElement, Node } from '@markless/yuku/yuku';
import { walkNode, type FunctionNode } from '../../ast/nodes.ts';
import {
	getElementAttributes,
	getElementTagName,
	isHostTagName,
	isStaticTextNode,
} from '../../ast/tsrx.ts';
import { firstComponentRoot } from './plan.ts';
import { sharedCallbackSlotGraphNodeId } from '../semantic-graph/collect-shared.ts';
import {
	componentInitializerResidues,
	emitClientResidueReader,
	emitClientResidueReaderPrelude,
	type ClientResidueScope,
} from './residue-reader.ts';
import { resumeReadGraphNodeIds, rowFunctionSharedNodeIds } from './derive-set.ts';
import {
	adoptedWidgetDefinitionIds,
	componentBoundElementHandles,
	widgetFallbackDefinitionIds,
	widgetRootDefinitionIds,
} from './shared-seed-pass.ts';
import {
	callbackSymbolIds,
	componentPropNames,
	componentPropCellId,
	componentEdgeHostSegment,
	componentEdgeInstanceSegment,
	componentEdgesFor,
	componentOwnedInitialValues,
	componentOwnedStateNodes,
	projectsElementsIntoRows,
	spreadsInRows,
	spreadsAttributes,
	drawsSelectOptions,
	placesInSelect,
	sameModuleComponentMap,
	staticHostLocators,
} from './shared.ts';
import { collectSsrPropEvents, composerCallbackNames, markedTextRoutes, neverMoves, passedOnTexts, rowItemProp } from './component-wiring.ts';
import { browserRenderedParts } from './browser-rendered.ts';
import { passesRowValues } from './row-values.ts';
import { PROJECTION_PROP_NAME } from './shared-seed-pass.ts';
import { componentPlacementChains } from '../../component-edge-instance.ts';
import { armEscalationCandidateSiteIds } from '../symbol-modules.ts';
import { moduleIdOf } from '../../module-id.ts';
import type { PublicRenderRoot } from './types.ts';

// Component definitions are compiler data consumed by the linked prerender
// surface. They deliberately contain no browser render function or native CSR
// payload; client settlement evaluates the canonical render-data surface.
export function collectPublicRenderComponentDefinitions(
	input: PublicRenderModuleInput,
	rootInfo: PublicRenderRoot,
): ReadonlyArray<Readonly<Record<string, unknown>>> {
	const ast = parseModule(input.source.source, input.source.filename);
	const componentMap = sameModuleComponentMap(ast);
	const materializations = input.source.artifactChildMaterializations ?? {};
	const componentNames = new Set(
		input.semanticGraph.components.map((component) => component.name),
	);
	const callbacks = callbackSymbolIds(input);
	const componentInvocations = new Map<number, JSXElement>();
	walkNode(ast, (node) => {
		if (node.type === 'JSXElement') componentInvocations.set(node.start, node);
	});

	const residueReaderPrelude = emitClientResidueReaderPrelude(input, [...componentNames]);
	let browserParts: ReturnType<typeof browserRenderedParts> | undefined;
	const shownParts = () => (browserParts ??= browserRenderedParts(input));
	const shownResidues: ClientResidueScope = {
		inChunk: (chunkId) => shownParts().chunkIds.has(chunkId),
		withInitializers: (componentName) => shownParts().componentNames.has(componentName),
	};
	// A CSR mount derives these for the render and then drops the value, so they are served as on a resumed page.
	const resumeReads = resumeReadGraphNodeIds(input);
	const resumeReadComputedIds = new Set(
		input.protocolState.computed.flatMap((computed) =>
			computed.async === false && resumeReads.has(computed.graphNodeId)
				? [computed.graphNodeId]
				: [],
		),
	);

	const addressedHosts = renderAddressedHostNodeIds(input);
	const escalatingBranchIds = armEscalationCandidateSiteIds({
		source: input.source,
		semanticGraph: input.semanticGraph,
		symbolResolver: input.symbolResolver,
		renderData: input.renderData,
	});
	const pageSpaceGraphNodeIds = pageSpaceStateNodeIds(input);
	const ownIds = collectOwnIds(input.semanticGraph, input.source.importedModuleInterfaces);
	return withoutSiblingDerives([...componentNames].flatMap((componentName) => {
		const componentNode = componentMap.get(componentName);
		const componentRoot = componentNode ? firstComponentRoot(componentNode) : null;
		const chunks = input.renderData.chunks.filter(
			(chunk) => chunk.componentName === componentName,
		);
		const rootChunk = chunks.find((chunk) => chunk.id === `template:${componentName}`);
		if (!rootChunk) return [];
		const edges = componentEdgesFor(input, componentName).map((edge) => {
			const declaredInputs = childComponentInputs(input, componentMap, edge);
			const authored = edge.props.some((prop) => prop.name === PROJECTION_PROP_NAME);
			const texts = authored
				? undefined
				: (passedOnTexts(edge) ?? markedTextRoutes(edge, callbacks));
			const text = authored || passedOnTexts(edge) ? undefined : edge.children.text;
			const passedInputs = new Set([
				...edge.props.map((prop) => prop.name),
				...(text || texts ? [PROJECTION_PROP_NAME] : []),
			]);
			const edgeOwnIds = ownIds.ofEdge(edge);
			return {
				...(edgeOwnIds.length > 0 ? { ownIds: edgeOwnIds } : {}),
				...projectionProp(
					input.source.source,
					edge.sourceSpan ? componentInvocations.get(edge.sourceSpan.start) : undefined,
				),
				id: edge.id,
				childComponentName: edge.childComponentName,
				...(edge.importSource ? { importSource: edge.importSource } : {}),
				...(edge.asyncBoundaryId
					? { asyncBoundaryId: edge.asyncBoundaryId, asyncBoundaryArm: edge.asyncBoundaryArm }
					: {}),
				hostPrefix: componentEdgeHostSegment(edge, input.semanticGraph.componentEdges),
				symbolPrefix: componentEdgeInstanceSegment(
					edge,
					input.semanticGraph.componentEdges,
				),
				boundSymbols: Object.fromEntries(
					[...callbacks].flatMap(([key, value]) => {
						const prefix = `bound:${edge.id}:`;
						return key.startsWith(prefix) ? [[key.slice(prefix.length), value]] : [];
					}),
				),
				props: [
					// Ahead of the written props: a name the tag spreads must not be
					// undone by the absence of a tag attribute for it.
					...declaredInputs.flatMap((name) =>
						passedInputs.has(name) ? [] : [{ name, kind: 'absent' }],
					),
					...edge.props.map((prop) => ({
						name: prop.name,
						kind: prop.kind === 'opaque' && neverMoves(prop) ? 'compiler-known-constant' : prop.kind,
						...('graphNodeId' in prop
							? { graphNodeId: prop.graphNodeId, path: prop.path }
							: {}),
						...('excludeNames' in prop ? { excludeNames: prop.excludeNames } : {}),
						...(rowItemProp(prop) ? { rowItem: true as const } : {}),
						...('value' in prop ? { value: prop.value } : {}),
						...(prop.kind === 'callback'
							? {
									symbolId: callbacks.get(`${edge.id}:${prop.name}`),
									...(prop.syncPolicy ? { syncPolicy: prop.syncPolicy } : {}),
									...(prop.relays ? { relays: prop.relays } : {}),
								}
							: {}),
						...(prop.kind === 'callback' ? {} : { source: prop.source }),
					})),
					// The projection renders the HTML; the route lets the child follow its text.
					...(text
						? [
								{
									name: PROJECTION_PROP_NAME,
									kind: 'graph-reference',
									graphNodeId: text.graphNodeId,
									path: text.path,
									source: text.source,
									projected: true,
								},
							]
						: texts
							? [
									{
										name: PROJECTION_PROP_NAME,
										kind: 'projection',
										texts,
									},
								]
							: []),
				],
				...(materializations[edge.id] ? { materialized: materializations[edge.id] } : {}),
			};
		});
		const hostNodeIds = new Set(
			chunks.flatMap((chunk) => chunk.hosts.map((host) => host.hostNodeId)),
		);
		const branchIds = new Set(
			chunks.flatMap((chunk) =>
				chunk.slots.flatMap((slot) => (slot.kind === 'branch' ? [slot.branchSiteId] : [])),
			),
		);
		const boundaryIds = new Set(
			chunks.flatMap((chunk) =>
				chunk.slots.flatMap((slot) => (slot.kind === 'async' ? [slot.boundaryId] : [])),
			),
		);
		const repeatIds = new Set(
			chunks.flatMap((chunk) =>
				chunk.slots.flatMap((slot) => (slot.kind === 'repeat' ? [slot.repeatId] : [])),
			),
		);
		const usedGraphNodeIds = new Set([
			...chunkGraphNodeIds(chunks),
			...branchDecisionGraphNodeIds(chunks, input.renderData.branches),
			...rowFunctionSharedNodeIds(input, componentName),
			...edges.flatMap((edge) =>
				edge.props.flatMap((prop) =>
					'graphNodeId' in prop && typeof prop.graphNodeId === 'string'
						? [prop.graphNodeId]
						: [],
				),
			),
		]);
		const childChunks = input.renderData.chunks.filter(
			(chunk) => chunk.componentName !== rootInfo.componentName,
		);
		const childGraphNodeIds = new Set([
			...chunkGraphNodeIds(childChunks),
			...branchDecisionGraphNodeIds(childChunks, input.renderData.branches),
		]);
		// A subtree-scoped shared() graph is one instance per rendered widget, so its
		// nodes travel with the components that resolve it, not with the module root.
		const widgetScoped = new Set(
			input.semanticGraph.sharedDefinitions.flatMap((definition) =>
				definition.scope === 'subtree' ? [definition.id] : [],
			),
		);
		const resolvedDefinitionIds = new Set(
			input.semanticGraph.sharedInstances.flatMap((instance) =>
				instance.componentName === componentName ? [instance.definitionId] : [],
			),
		);
		const stateGraphNodeIds = input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.componentName === componentName ||
			usedGraphNodeIds.has(binding.id) ||
			(binding.sharedDefinitionId !== undefined &&
				widgetScoped.has(binding.sharedDefinitionId) &&
				resolvedDefinitionIds.has(binding.sharedDefinitionId)) ||
			// A shared() node belongs to the page, so the root keeps it even when
			// only a child component reads it.
			(binding.sharedDefinitionId !== undefined &&
				!widgetScoped.has(binding.sharedDefinitionId) &&
				componentName === rootInfo.componentName) ||
			(!binding.componentName &&
				binding.sharedDefinitionId === undefined &&
				componentName === rootInfo.componentName &&
				!childGraphNodeIds.has(binding.id))
				? [binding.id]
				: [],
		);
		// A callback slot has no graph binding to travel with, so the root that
		// fills it carries its node the way it carries the rest of its widget's.
		const slotGraphNodeIds = (input.semanticGraph.sharedCallbackBindings ?? []).flatMap(
			(binding) =>
				binding.componentName === componentName
					? [sharedCallbackSlotGraphNodeId(binding.definitionId, binding.slotName)]
					: [],
		);
		const initialValues = withComponentSharedSeeds(
			componentNames.size > 1
				? componentOwnedInitialValues(input, componentName, rootInfo.componentName)
				: input.renderData.initialValues,
			input,
			componentName,
		);
		// A node carrying its factory default AND the root's per-instance seeds offers
		// two symbol records under one id, and one kind per id cannot tell them
		// apart: those are keyed by symbol id instead, which the reader falls back
		// from. Every other node keeps the id key, so no existing module moves a byte.
		const symbolRecordCounts = new Map<string, number>();
		for (const initial of initialValues) {
			if (initial.value.kind !== 'symbol-function') continue;
			symbolRecordCounts.set(
				initial.graphNodeId,
				(symbolRecordCounts.get(initial.graphNodeId) ?? 0) + 1,
			);
		}
		const initialValueKinds = Object.fromEntries(
			initialValues.flatMap((initial) => {
				// Held in a const so the discriminated narrowing survives into the callback.
				const value = initial.value;
				if (value.kind !== 'symbol-function') return [];
				const symbol = input.symbolResolver.symbols.find(
					(candidate) => candidate.id === value.symbolId,
				);
				if (!symbol) return [];
				return [
					[
						(symbolRecordCounts.get(initial.graphNodeId) ?? 0) > 1
							? value.symbolId
							: initial.graphNodeId,
						symbol.kind,
					],
				];
			}),
		);
		const nativeChunks = chunks.map(({ statics: _statics, noscriptContents: _noscript, ...chunk }) => ({
			...foldInertHosts(chunk, addressedHosts),
			nativeTemplateId: `markless-render-data:${encodeURIComponent(moduleIdOf(input.source))}:${encodeURIComponent(componentName)}:template:${encodeURIComponent(chunk.id)}`,
		}));
		const initializerResidues = componentInitializerResidues(input, componentName);
		const partsDrawnLater = ownIds.partsDrawnLater(componentName);
		const surroundings = rowSurroundings({
			chunks,
			keyedRepeats: input.protocolView.keyedRepeats,
			edges: componentEdgesFor(input, componentName),
			startsWidget: (edge) => ownIds.startedByEdge(edge).length > 0,
			givesOwnId: (edge) => ownIds.ofEdge(edge).length > 0,
			instanceSegment: (edge) => componentEdgeInstanceSegment(edge, input.semanticGraph.componentEdges),
		});
		// Positions resolve a state name two components of one module both
		// declare; a single-component module needs no partition at all, unless it
		// adopted a widget family - those nodes belong to the enclosing instance
		// and this module must claim none of them.
		const ownedNodes =
			componentNames.size > 1 || adoptedWidgetDefinitionIds(input).size > 0
				? componentOwnedStateNodes(input, componentName, rootInfo.componentName)
				: undefined;
		// Positions, the way stateComputedIndexes already spells a node set: a full
		// graph node id costs far more per page.
		const ownedComputedIndexes =
			ownedNodes?.computedIndexes ??
			input.protocolState.computed.flatMap((computed, index) =>
				stateGraphNodeIds.length === 0 || stateGraphNodeIds.includes(computed.graphNodeId)
					? [index]
					: [],
			);
		// Ids, not positions: the evaluator every page loads then reads them with no lookup.
		const pageCellIds = (
			ownedNodes
				? ownedNodes.cellIndexes.flatMap((index) => input.protocolState.cells[index] ?? [])
				: input.protocolState.cells.filter(
						(cell) => stateGraphNodeIds.length === 0 || stateGraphNodeIds.includes(cell.graphNodeId),
					)
		).flatMap((cell) => (pageSpaceGraphNodeIds.has(cell.graphNodeId) ? [cell.graphNodeId] : []));
		const servedComputedIndexes = ownedComputedIndexes.filter((index) => {
			const computed = input.protocolState.computed[index];
			return !!computed && resumeReadComputedIds.has(computed.graphNodeId);
		});
		return [
			{
				name: componentName,
				state: input.protocolState,
				...(ownedNodes
					? {
							stateCellIndexes: ownedNodes.cellIndexes,
							stateComputedIndexes: ownedNodes.computedIndexes,
							...(ownedNodes.sharedSeedIndexes
								? { stateSharedSeedIndexes: ownedNodes.sharedSeedIndexes }
								: {}),
						}
					: {}),
				...(servedComputedIndexes.length > 0 ? { servedComputedIndexes } : {}),
				...(pageCellIds.length > 0 ? { pageCellIds } : {}),
				view: input.protocolView,
				rootChunkId: rootChunk.id,
				chunks: nativeChunks,
				hostNodeIds: [...hostNodeIds].filter((hostNodeId) => addressedHosts.has(hostNodeId)),
				branchIds: [...branchIds],
				boundaryIds: [...boundaryIds],
				repeatIds: [...repeatIds],
				initialValues,
				initialValueKinds,
				...(Object.keys(initializerResidues).length ? { initializerResidues } : {}),
				...propCaptureEntry(input, componentName),
				// A set: every component binds its props under one id, so a module
				// with several of them offers the same node more than once.
				stateGraphNodeIds: [...new Set([...stateGraphNodeIds, ...slotGraphNodeIds])],
				branches: input.renderData.branches.filter((branch) =>
					branchIds.has(branch.branchSiteId),
				),
				repeats: input.renderData.repeats.filter((repeat) =>
					repeatIds.has(repeat.repeatId),
				),
				boundaries: input.renderData.boundaries.filter((boundary) =>
					boundaryIds.has(boundary.boundaryId),
				),
				edges,
				// A flip or settle the browser renders draws only the instance holding it, which rebinds through the edges that placed it.
				...((boundaryIds.size > 0 || [...branchIds].some((id) => escalatingBranchIds.has(id))) &&
					ownerPlacements(componentName)),
				propCellId:
					input.semanticGraph.components.find(
						(component) => component.name === componentName,
					) &&
					componentNode &&
					componentRoot
						? componentPropCellId(componentNode)
						: null,
				ownsModuleData: componentName === rootInfo.componentName,
				// Build-time only: the bundler reads it to decide whether this module's
				// render-data needs the shared-seed pass, then strips it before the
				// record is serialised, so it costs the payload nothing.
				...(widgetRootDefinitionIds(input, componentName).length > 0
					? { rootsWidget: true }
					: {}),
				// The client tells a root by the cells it owns; a family of element() handles alone has none to own.
				...(cellLessWidgetRoots(componentName).length > 0
					? { cellLessWidgetRoots: cellLessWidgetRoots(componentName) }
					: {}),
				// A build-time gate: the render-data module attaches the per-row record qualifier only here.
				...(projectsElementsIntoRows(chunks, input.protocolView) ? { projectsIntoRows: true } : {}),
				...(spreadsInRows(chunks, input.protocolView) ? { spreadsInRows: true } : {}),
				...(passesRowValues(input, componentName) ? { passesRowValues: true } : {}),
				// A build-time gate: only a component that spreads props on another one routes them by name.
				...(edges.some((edge) => edge.props.some((prop) => prop.kind === 'spread')) ? { spreadsProps: true } : {}),
				// A build-time gate: only a module that spreads attributes hands the renderer the camelCase name table.
				...(spreadsAttributes(input.renderData.chunks) ? { spreadsAttributes: true } : {}),
				// A build-time gate: only such a component is handed the code that matches options to a select elsewhere.
				...(drawsSelectOptions(chunks) || placesInSelect(input, componentName) ? { drawsSelectOptions: true } : {}),
				...rootPropEvents(componentName),
				// This component carries these families' cells so a page that renders
				// no designated root still has them, but composes as a part of the
				// widget rather than the start of one. Only an unseeded family has
				// carriers, so a family that writes its shared state in a body pays
				// nothing.
				...(widgetFallbackDefinitionIds(input, componentName).length > 0
					? { widgetFallbacks: widgetFallbackDefinitionIds(input, componentName) }
					: {}),
				// The CSR twin of the compiled `marklessElementHandles` marker: which
				// shared() element() handles a rendered instance of this component
				// binds, so a widget's seed phase can file them before any part renders.
				...(componentBoundElementHandles(input, componentName).length > 0
					? { boundElementHandles: componentBoundElementHandles(input, componentName) }
					: {}),
				...residueReaderFields(),
				...(surroundings ? { rowSurroundings: surroundings } : {}),
				...(partsDrawnLater.length > 0 ? { partsDrawnLater } : {}),
			},
		];

		function ownerPlacements(name: string) {
			const chains = componentPlacementChains(name, input.semanticGraph.componentEdges);
			return (
				chains.length > 0 && {
					placements: chains.map((chain) =>
						chain.map((edge) => ({
							edgeId: edge.id,
							prefix: componentEdgeInstanceSegment(edge, input.semanticGraph.componentEdges),
							...(edge.keyedRepeatScopeIds.length > 0 && { rows: edge.keyedRepeatScopeIds.length }),
						})),
					),
				}
			);
		}
		function cellLessWidgetRoots(name: string): string[] {
			return widgetRootDefinitionIds(input, name).filter(
				(definitionId) =>
					!input.protocolState.cells.some((cell) =>
						cell.graphNodeId.startsWith(`${definitionId}/`),
					),
			);
		}

		// A handler that is the prop itself takes its composer's callback in a client render too; a wrapping one runs through its bound claim.
		function rootPropEvents(name: string): { readonly propEvents?: ReturnType<typeof collectSsrPropEvents> } {
			if (name !== rootInfo.componentName) return {};
			const events = collectSsrPropEvents(
				rootInfo.root,
				composerCallbackNames(rootInfo.propNames, name, input.semanticGraph.componentEdges),
				input.source.source,
				staticHostLocators(input),
				input.semanticGraph.events.filter((event) =>
					chunks.some((chunk) => chunk.hosts.some((host) => host.hostNodeId === event.hostNodeId)),
				),
			).filter((event) => !event.wraps);
			return events.length ? { propEvents: events } : {};
		}

		function residueReaderFields(): Record<string, unknown> {
			const readerSource = emitClientResidueReader(
				input,
				componentName,
				rootInfo.componentName,
				componentNode,
				undefined,
				shownResidues,
			);
			if (!readerSource) return {};
			return {
				residueReaderSource: readerSource,
				...(residueReaderPrelude.imports.length
					? { residueReaderImports: residueReaderPrelude.imports }
					: {}),
				...(residueReaderPrelude.declarations.length
					? { residueReaderDeclarations: residueReaderPrelude.declarations }
					: {}),
			};
		}
	}));
}

type DefinitionRecord = Readonly<Record<string, unknown>> & {
	readonly stateGraphNodeIds?: ReadonlyArray<string>;
	readonly initialValues?: PublicRenderModuleInput['renderData']['initialValues'];
	readonly initialValueKinds?: Readonly<Record<string, string>>;
};

// A derive belongs to the one component that claims its node; a served page strips walked-through siblings' claims, so the record a sibling evaluates must not carry it.
function withoutSiblingDerives(
	definitions: ReadonlyArray<DefinitionRecord>,
): ReadonlyArray<Readonly<Record<string, unknown>>> {
	const claimants = new Map<string, number>();
	for (const definition of definitions)
		for (const id of definition.stateGraphNodeIds ?? [])
			claimants.set(id, (claimants.get(id) ?? 0) + 1);
	return definitions.map((definition) => {
		const own = new Set(definition.stateGraphNodeIds ?? []);
		const kinds = definition.initialValueKinds ?? {};
		const foreign = (initial: NonNullable<DefinitionRecord['initialValues']>[number]) =>
			initial.value.kind === 'symbol-function' &&
			kinds[initial.graphNodeId] !== 'shared-seed' &&
			kinds[initial.value.symbolId] !== 'shared-seed' &&
			!own.has(initial.graphNodeId) &&
			claimants.has(initial.graphNodeId);
		const initialValues = definition.initialValues ?? [];
		if (!initialValues.some(foreign)) return definition;
		const kept = initialValues.filter((initial) => !foreign(initial));
		const named = new Set(
			kept.flatMap((initial) =>
				initial.value.kind === 'symbol-function'
					? [initial.graphNodeId, initial.value.symbolId]
					: [initial.graphNodeId],
			),
		);
		return {
			...definition,
			initialValues: kept,
			initialValueKinds: Object.fromEntries(
				Object.entries(kinds).filter(([key]) => named.has(key)),
			),
		};
	});
}

// A render no edge bound, such as a same-module child's own @try re-render, answers its derives' prop captures from its props.
function propCaptureEntry(
	input: PublicRenderModuleInput,
	componentName: string,
): { readonly propCaptures?: Readonly<Record<string, ReadonlyArray<string>>> } {
	const propCaptures: Record<string, ReadonlyArray<string>> = {};
	const bound = new Set(
		(input.captureAnalysis.boundResolverRows ?? []).map((row) => row.baseSymbolId),
	);
	for (const symbol of input.captureAnalysis.extractedSymbols) {
		if (symbol.kind !== 'sync-computed-derive' || !bound.has(symbol.symbolId)) continue;
		for (const slot of symbol.captureSlots)
			if (slot.propName && slot.owner.componentName === componentName)
				propCaptures[slot.id] = [slot.propName, ...slot.path];
	}
	return Object.keys(propCaptures).length > 0 ? { propCaptures } : {};
}

// A component body's shared seed is a per-instance initial value, so it rides
// this component's definition alone. It is spliced in before the first sync
// computed derive: a derive that reads the seeded node must see the seeded value.
function withComponentSharedSeeds(
	initialValues: PublicRenderModuleInput['renderData']['initialValues'],
	input: PublicRenderModuleInput,
	componentName: string,
): PublicRenderModuleInput['renderData']['initialValues'] {
	const seeds = input.symbolResolver.symbols.flatMap((symbol) =>
		symbol.kind === 'shared-seed' && symbol.componentName === componentName
			? [
					{
						graphNodeId: symbol.graphNodeId,
						value: { kind: 'symbol-function' as const, symbolId: symbol.id },
					},
				]
			: [],
	);
	if (seeds.length === 0) return initialValues;

	const deriveIds = new Set(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'sync-computed-derive' ? [symbol.id] : [],
		),
	);
	const firstDerive = initialValues.findIndex(
		(initial) =>
			initial.value.kind === 'symbol-function' && deriveIds.has(initial.value.symbolId),
	);
	return firstDerive === -1
		? [...initialValues, ...seeds]
		: [...initialValues.slice(0, firstDerive), ...seeds, ...initialValues.slice(firstDerive)];
}

function childComponentInputs(
	input: PublicRenderModuleInput,
	componentMap: ReadonlyMap<string, FunctionNode>,
	edge: PublicRenderModuleInput['semanticGraph']['componentEdges'][number],
): ReadonlyArray<string> {
	if (!edge.importSource) return componentPropNames(componentMap.get(edge.childComponentName));
	const linked = input.source.importedModuleInterfaces?.[edge.importSource];
	return (
		linked?.render.components.find(
			(component) => component.componentName === edge.childComponentName,
		)?.inputs ?? []
	).flatMap((input) => input.path[0] ?? input.localName);
}

function projectionProp(source: string, node: JSXElement | undefined): Record<string, unknown> {
	const children = node?.children ?? [];
	const [first] = children;
	const last = children.at(-1);
	if (!first || !last || !children.every(isAuthoredHtml)) return {};
	let elementCount = 0;
	for (const child of children)
		walkNode(child, (candidate) => {
			if (candidate.type === 'JSXElement') elementCount++;
		});
	return {
		projection: {
			kind: 'static-markup',
			markup: source.slice(first.start, last.end),
			elementCount,
		},
	};
}

/** Whether the source of this child is already its HTML: text, and host elements whose attributes are all text. */
function isAuthoredHtml(node: Node): boolean {
	if (isStaticTextNode(node)) return true;
	if (node.type !== 'JSXElement') return false;
	const tagName = getElementTagName(node);
	return (
		!!tagName &&
		isHostTagName(tagName) &&
		getElementAttributes(node).every(
			(attribute) =>
				attribute.type === 'JSXAttribute' &&
				(!attribute.value || attribute.value.type === 'Literal'),
		) &&
		node.children.every(isAuthoredHtml)
	);
}

/**
 * The nodes a branch test reads, for the branches these chunks hold.
 *
 * A test the compiler lifts into a computed declares no component of its own,
 * and an unattributed node otherwise travels with the module root. The root
 * cannot evaluate a derive written over a child's prop, so counting the test as
 * a read of the chunk that holds the branch is what keeps the node with the
 * component whose render answers it.
 */
function branchDecisionGraphNodeIds(
	chunks: PublicRenderModuleInput['renderData']['chunks'],
	branches: PublicRenderModuleInput['renderData']['branches'],
): string[] {
	const held = new Set(
		chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) => (slot.kind === 'branch' ? [slot.branchSiteId] : [])),
		),
	);
	return branches.flatMap((branch) =>
		held.has(branch.branchSiteId)
			? [
					...(branch.testComputedGraphNodeId ? [branch.testComputedGraphNodeId] : []),
					...(branch.testReads ?? []).map((read) => read.graphNodeId),
				]
			: [],
	);
}

function chunkGraphNodeIds(chunks: PublicRenderModuleInput['renderData']['chunks']): string[] {
	return chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => {
			if ('residue' in slot && slot.residue.kind === 'graph-read') {
				return [slot.residue.graphNodeId];
			}
			if (slot.kind === 'dynamic-host') {
				return slot.attributeSlots.flatMap((attribute) =>
					attribute.residue.kind === 'graph-read' ? [attribute.residue.graphNodeId] : [],
				);
			}
			return [];
		}),
	);
}

// storage() keys and shared() definitions outside subtree scope: one node per page, whoever reads it.
function pageSpaceStateNodeIds(input: PublicRenderModuleInput): ReadonlySet<string> {
	const subtree = new Set(
		input.semanticGraph.sharedDefinitions.flatMap((definition) =>
			definition.scope === 'subtree' ? [definition.id] : [],
		),
	);
	return new Set([
		...(input.protocolState.storage ?? []).map((record) => record.graphNodeId),
		...input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.sharedDefinitionId !== undefined && !subtree.has(binding.sharedDefinitionId)
				? [binding.id]
				: [],
		),
	]);
}
