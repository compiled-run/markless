import { componentCatchErrorNames } from './boundary-runner.ts';
import { servedSnapshotsExpression } from './served-reads.ts';
import { parseModule } from '../../js-ast.ts';
import { authoredPlace, componentPlace, definitionPlace } from './authored-place.ts';
import { stripAuthoredExpression, stripAuthoredStatements } from './authored-strip.ts';
import {
	protocolElementHandleReadId,
	type ProtocolBranchIdrefSite,
} from '@markless/serializer/protocol';
import type { ElementOwnId, PublicRenderModuleInput, SemanticMarkupChunk } from '../../artifacts.ts';
import {
	collectSsrAsyncRunnerDefinitions,
	collectSsrAsyncRunners,
	collectSsrSharedComputedSources,
	collectSsrTemplateComputedSources,
	TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX,
} from './html.ts';
import {
	componentDeriveGraphNodeIds,
	componentSeedCellIndexes,
	computedDependencyEdges,
	payloadServedComputedGraphNodeIds,
	servedDeriveGraphNodeIds,
	servedIfDurableGraphNodeIds,
	foreignSharedComputedScope,
	orderComputedDerives,
	rowScopedEdgeIds,
} from './derive-set.ts';
import { type BodySharedComputed, renderBodyLines } from './render-body.ts';
import {
	armScopedSeedRefsUnder,
	componentSharedSeeds,
	childrenProjectionChain,
	childrenWidgetRootMarkerLine,
	enclosingProjectingEdgeIds,
	projectedSeedPartsUnder,
	PROJECTION_PROP_NAME,
	rowProjectedEdgeIdsUnder,
	staticProjectionChildren,
	sharedSeedConsumeLine,
	sharedInstanceValuesConsumeLine,
	sharedInstanceValuesOpenLine,
	sharedSeedMarkerLine,
	adoptedWidgetDefinitionIds,
	sharedSeedPassLines,
	widgetRootDefinitionIds,
	elementHandleMarkerLine,
	elementHandleMarkerSource,
	componentBoundElementHandles,
	projectedHandleEdgeIdsUnder,
	widgetFallbackDefinitionIds,
	widgetFallbacksOutputField,
	widgetCarriesMarkerLine,
	widgetRootMarkerLine,
} from './shared-seed-pass.ts';
import { emitCatalogHelperImports, stateRuntimeImports } from './runtime-helpers.ts';
import {
	emitSameModuleSsrComponents,
	sameModuleSsrBindingLines,
	sameModuleSsrComponentNames,
	ssrComponentFunctionName,
} from './same-module.ts';
import {
	callbackSymbolIds,
	componentEdgeHostSegment,
	componentEdgeInstanceSegment,
	componentEdgesFor,
	componentReferenceKey,
	componentReferences,
	edgeReferenceKey,
	destructureProps,
	emitComponentImport,
	emitValueImport,
	hasComponentImportSource,
	hasPropDependentComputed,
	isComponentRoot,
	edgeDeclaredComponentName,
	publicRenderValueImports,
	componentOwnedStateNodes,
	selectedStateNodeArguments,
	SSR_CALLBACKS_PROP_NAME,
	stateEntries,
	staticHostLocators,
	objectPropertyName,
	ssrComposedPayloadView,
	projectsElementsIntoRows,
	rendersTryInRows,
	spreadsAttributes,
	drawsSelectOptions,
	placesInSelect,
	moduleScopeDeclarations,
	sharedPageNodes,
} from './shared.ts';
import { ssrComposeStateExpression } from './prop-cell-seed.ts';
import { rowValueChildren } from './row-values.ts';
import { staticPropsField, staticRowsComposition } from './static-rows.ts';
import {
	armBoundHandleReadSource,
	armBoundIdrefHandles,
	authoredResidueReadCases,
	authoredResidueSources,
	deferredRosterCountCases,
	branchArmIndexSource,
	elementHandleIdReadCase,
	elementOwnIds,
	ownIdReadSource,
	elementHandleIdSources,
	hasElementHandleIdList,
	hasSharedElementHandle,
	MARKLESS_WIDGET_INSTANCE_KEY,
	elementBoundKeySource,
	widgetInstanceReadSource,
	renderDecisionSources,
	componentKeyedRepeats,
	componentRowNames,
	repeatLocalSource,
	shadowedRowNameSource,
	sharedInstancePreludeLines,
} from './residue-reader.ts';
import { createResidueDependencyReader, residueReferences } from './residue-dependencies.ts';
import { collectSsrPropEvents, composerCallbackNames } from './component-wiring.ts';
import { boundSymbolsForEdge, componentEdgeGraphRoutes } from './component-wiring.ts';
import { collectOwnIds } from '../semantic-graph/own-ids.ts';
import type { ComponentEdge, PublicRenderRoot } from './types.ts';
import { asyncComputedGraphNodeIds, asyncPartNamed } from '../../artifact-helpers/graph-paths.ts';

const ssrPathRead = (graphNodeId: string, path: ReadonlyArray<string>): string =>
	`marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(graphNodeId)}),${JSON.stringify(path)})`;

/**
 * Files one handle's element for the widget now open. The first word on it stays:
 * the ids a widget's parts were given are filed ahead of the plain `true`, and a
 * part that holds others files them all again.
 */
const fileElementHandleSource = (value: string): string =>
	`{const marklessSsrKey=${elementBoundKeySource(
		widgetInstanceReadSource((key) => `marklessSsrSeeds.get(${key})`)('marklessSsrHandle'),
		'marklessSsrHandle',
	)};marklessSsrSeeds.has(marklessSsrKey)||marklessSsrSeeds.set(marklessSsrKey,${value});}`;

/**
 * The minted id for one handle, as an expression usable anywhere this module's
 * render scope is live. It runs the SAME case the residue reader runs rather
 * than respelling the mint, because the element carrying the id and the IDREF
 * naming it must never be able to disagree about how it is spelled.
 */
function elementHandleIdSource(
	handleGraphNodeId: string,
	ownIds: ReadonlyMap<string, ElementOwnId>,
): string {
	const ownId = ownIds.get(handleGraphNodeId);
	const readCase = elementHandleIdReadCase({
		idPrefixSource: 'marklessSsrIdPrefix',
		idScopeSource: "(marklessSsrRenderContext?.elementIdScope??'')",
		widgetInstanceRead: hasSharedElementHandle([handleGraphNodeId])
			? widgetInstanceReadSource((key) => `marklessSsrRenderStateValues.get(${key})`)
			: null,
		...ownIdReadSource(new Map(ownId ? [[handleGraphNodeId, ownId]] : []), [handleGraphNodeId], ssrPathRead),
	});
	return `(marklessResidue=>{${readCase}})({kind:'element-handle-id',handleGraphNodeId:${JSON.stringify(handleGraphNodeId)}})`;
}

/**
 * Every element() handle a branch's arms carry the id of, or name through an
 * always-written IDREF, against the arm that holds it.
 */
export function branchArmMintedHandles(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	armChunkIds: ReadonlyArray<string>,
): ReadonlyMap<string, number> {
	const handles = new Map<string, number>();
	for (const [armIndex, chunkId] of armChunkIds.entries())
		for (const slot of chunks.find((candidate) => candidate.id === chunkId)?.slots ?? [])
			if (
				slot.kind === 'attribute' &&
				slot.residue.kind === 'element-handle-id' &&
				(slot.residue.idref !== true || slot.alwaysPresent === true) &&
				!handles.has(slot.residue.handleGraphNodeId)
			)
				handles.set(slot.residue.handleGraphNodeId, armIndex);
	return handles;
}

/** The omittable IDREF positions in this module that name one of those handles. */
function idrefSitesNaming(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	handles: ReadonlyMap<string, number>,
): ReadonlyArray<ProtocolBranchIdrefSite> {
	const sites: Array<ProtocolBranchIdrefSite> = [];
	for (const chunk of chunks)
		for (const slot of chunk.slots) {
			if (slot.kind !== 'attribute' || slot.residue.kind !== 'element-handle-id') continue;
			if (slot.residue.idref !== true || slot.alwaysPresent === true) continue;
			const armIndex = handles.get(slot.residue.handleGraphNodeId);
			if (armIndex === undefined) continue;
			const path = slot.coordinate.path.join('.');
			const host = (chunk.hosts ?? []).find(
				(candidate) => candidate.coordinate.path.join('.') === path,
			);
			if (host)
				sites.push({
					hostNodeId: host.hostNodeId,
					attributeName: slot.name,
					handleReadId: protocolElementHandleReadId(slot.residue.handleGraphNodeId),
					armIndex,
				});
		}
	return sites;
}

// An always-written IDREF names a handle whatever arm is painted, so it needs the id but no site.
function namedByAlwaysWrittenIdref(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	handles: ReadonlyMap<string, number>,
): boolean {
	return chunks.some((chunk) =>
		chunk.slots.some(
			(slot) =>
				slot.kind === 'attribute' &&
				slot.residue.kind === 'element-handle-id' &&
				slot.residue.idref === true &&
				slot.alwaysPresent === true &&
				handles.has(slot.residue.handleGraphNodeId),
		),
	);
}

/**
 * The fields a served branch record carries when its arms hold a handle an IDREF
 * names: the ids this render minted, and the omittable outside positions that
 * name them. Empty for every other branch, so those payloads stay byte-identical.
 */
function branchArmHandleResolution(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	armChunkIds: ReadonlyArray<string>,
): string {
	const handles = branchArmMintedHandles(chunks, armChunkIds);
	if (handles.size === 0) return '';
	const sites = idrefSitesNaming(chunks, handles);
	if (sites.length === 0 && !namedByAlwaysWrittenIdref(chunks, handles)) return '';
	const ownIds = elementOwnIds(chunks);
	const ids = [...handles.keys()]
		.map(
			(handle) =>
				`${JSON.stringify(protocolElementHandleReadId(handle))}:${elementHandleIdSource(handle, ownIds)}`,
		)
		.join(',');
	const siteSources = sites
		.map(
			(site) =>
				`{hostNodeId:marklessSsrIdPrefix+${JSON.stringify(site.hostNodeId)},attributeName:${JSON.stringify(site.attributeName)},handleReadId:${JSON.stringify(site.handleReadId)},armIndex:${String(site.armIndex)}}`,
		)
		.join(',');
	return `,elementHandleIds:{${ids}},idrefSites:[${siteSources}]`;
}

// The shared() values among these, each with the widget family it belongs to; '' where the whole request has one instance.
function sharedRunFamilies(
	input: PublicRenderModuleInput,
	graphNodeIds: ReadonlyArray<string>,
): Record<string, string> {
	const familyOf = new Map(
		input.semanticGraph.sharedDefinitions.map(({ id, scope }) => [id, scope === 'subtree' ? id : '']),
	);
	return Object.fromEntries(
		input.semanticGraph.graphBindings.flatMap(({ id, sharedDefinitionId }) => {
			const family = sharedDefinitionId === undefined ? undefined : familyOf.get(sharedDefinitionId);
			return family !== undefined && graphNodeIds.includes(id) ? [[id, family]] : [];
		}),
	);
}

/** A component that roots a widget with async values tells the parts it renders where that widget stands. */
export function widgetPlaceLines(input: PublicRenderModuleInput, componentName: string): string[] {
	const families = widgetRootDefinitionIds(input, componentName).filter((definitionId) =>
		input.semanticGraph.graphBindings.some(
			(binding) => binding.sharedDefinitionId === definitionId && binding.async === true,
		),
	);
	return families.length > 0
		? [
				`marklessSsrRenderContext = marklessSsrWidgetPlaces(marklessSsrRenderContext, [[marklessSsrRenderContext?.instancePath ?? '', ${JSON.stringify(families)}]]);`,
			]
		: [];
}

// The runner registry a component's boundary cases read, declared inside each render function that has them.
export function ssrAsyncRegistryLines(input: PublicRenderModuleInput): string[] {
	const definitions = collectSsrAsyncRunnerDefinitions(input);
	if (definitions.size === 0) return [];
	return [
		`const marklessSsrAsyncRuns = marklessSsrRequestRuns(marklessSsrRenderContext, ${JSON.stringify(
			sharedRunFamilies(input, [...definitions.keys()]),
		)});`,
		`const marklessSsrAsyncRunnerDefinitions = new Map([${[...definitions]
			.map(
				([graphNodeId, definition]) =>
					`[${JSON.stringify(graphNodeId)},{run:${definition.source},${definition.key ? `key:${definition.key},` : ''}dependencies:${JSON.stringify(definition.dependencies)},async:${String(definition.async)}}]`,
			)
			.join(',')}]);`,
	];
}

// A page-body statement that sets the response from async values runs once they settle, so the first byte waits for them.
function responseStatementLines(input: PublicRenderModuleInput, componentName: string): string[] {
	const names = new Map(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.kind === 'computed' &&
			(binding.componentName === undefined || binding.componentName === componentName)
				? [[binding.id, binding.name] as const]
				: [],
		),
	);
	return (input.semanticGraph.responseStatements ?? []).flatMap((statement) => {
		if (statement.componentName !== componentName) return [];
		const source = stripAuthoredStatements(
			input.source.source.slice(statement.sourceSpan.start, statement.sourceSpan.end),
			{
				filename: input.source.filename,
				what: 'a page-body statement that sets the response',
				...authoredPlace(input, statement.sourceSpan.start),
			},
		);
		const locals = statement.asyncGraphNodeIds.map((graphNodeId) => names.get(graphNodeId)).join(', ');
		const parts = (statement.asyncParts ?? []).map(
			({ name, graphNodeId, path }) =>
				`const ${name} = marklessSsrReadPublicPath(${names.get(graphNodeId)}, ${JSON.stringify(path)}); `,
		);
		return [
			`{ const marklessSsrSettled = await marklessSsrSettledValues(marklessSsrAsyncSnapshots, ${JSON.stringify(statement.asyncGraphNodeIds)}, marklessSsrRenderContext, marklessSsrAsyncRunnerDefinitions, marklessSsrAsyncRuns);`,
			`if (marklessSsrSettled) { const [${locals}] = marklessSsrSettled; ${parts.join('')}${source} } }`,
		];
	});
}

export function emitPublicSsrRenderModule(
	input: PublicRenderModuleInput,
	rootInfo: PublicRenderRoot,
): string {
	if (!input.renderData.root && !isComponentRoot(rootInfo.root)) return '';

	const references = componentReferences(
		input.semanticGraph.componentEdges,
		'__marklessSsrComponent',
	);
	// A streamed arm's branches must name the arm this render painted; only an @pending arm streams.
	const streamsArms = input.semanticGraph.markup.chunks.some((chunk) =>
		chunk.slots.some((slot) => slot.kind === 'async' && slot.armTemplateIds.pending !== undefined),
	);
	// The SSR module is loaded as JavaScript, so a carried module-scope
	// declaration is reprinted without its types rather than spliced verbatim.
	const moduleScope = moduleScopeDeclarations(input.source.source, input.source.filename).map((declaration) =>
		stripAuthoredStatements(declaration.source, {
			filename: input.source.filename,
			what: 'a module-scope declaration carried into the SSR module',
			...authoredPlace(input, declaration.start),
		}),
	);
	// A factory expression copied out of another file arrives with that file's
	// scope stripped off; this is the part of it the copy still names.
	const foreignScope = foreignSharedComputedScope(input);
	const valueImports = publicRenderValueImports(
		input.semanticGraph.moduleImports,
		input.semanticGraph.componentEdges,
		moduleScope.join('\n'),
	);
	const hostLocators = staticHostLocators(input);
	const propEvents = collectSsrPropEvents(
		rootInfo.root,
		composerCallbackNames(rootInfo.propNames, rootInfo.componentName, input.semanticGraph.componentEdges),
		input.source.source,
		hostLocators,
		input.semanticGraph.events.filter((event) =>
			input.renderData.chunks
				.filter((chunk) => chunk.componentName === rootInfo.componentName)
				.some((chunk) => chunk.hosts.some((host) => host.hostNodeId === event.hostNodeId)),
		),
	);
	const remapsGraphProps = hasPropDependentComputed(input);
	const rootDataLines = emitSsrDataLines(input, rootInfo.componentName, references);
	const dataRenderLines = rootDataLines.render;
	const functionNames = new Map([
		[rootInfo.componentName, 'marklessRenderSsr'],
		...sameModuleSsrComponentNames(
			input,
			parseModule(input.source.source, input.source.filename),
			rootInfo.componentName,
		).map((name): [string, string] => [name, ssrComponentFunctionName(name)]),
	]);
	const sameModuleComponents = emitSameModuleSsrComponents(
		input,
		rootInfo.componentName,
		(componentName) => emitSsrDataLines(input, componentName, references),
	);
	// Each component seeds only the payload nodes it declares; a module with no
	// same-module child owns every node, so it emits no selection at all - unless
	// it adopted a widget family, whose nodes belong to the enclosing instance.
	const ownedNodes =
		sameModuleComponents.length === 0 && adoptedWidgetDefinitionIds(input).size === 0
			? undefined
			: componentOwnedStateNodes(input, rootInfo.componentName, rootInfo.componentName);
	const body = [
		'',
		`const marklessSsrPropEvents = ${JSON.stringify(propEvents)};`,
		'const marklessSsrStateValues = new Map([',
		stateEntries(
			input,
			ownedNodes && componentSeedCellIndexes(input, rootInfo.componentName, ownedNodes),
		).join(',\n'),
		']);',
		// The optional render context is the per-request streaming channel
		// (T107): renderToStream threads it through child renders and async
		// runners. Omitted = exact blocking behavior.
		'async function marklessRenderSsr(marklessSsrProps = {}, marklessSsrRenderContext) {',
		destructureProps(
			rootInfo.propNames,
			rootInfo.component,
			input.source.source,
			input.source.filename,
			input.semanticGraph.callbackTests?.[rootInfo.componentName],
		),
		...sharedSeedPassLines(
			componentSharedSeeds(input, rootInfo.componentName),
			'marklessSsrStateValues',
			ssrSeedForwardBlockLines(
				input,
				rootInfo,
				'marklessSsrStateValues',
				ownedNodes === undefined
					? 'marklessCloneState(payloadState)'
					: `marklessSelectStateNodes(marklessCloneState(payloadState), ${selectedStateNodeArguments(ownedNodes)})`,
				rootDataLines.seedForward,
				rootDataLines.bodySharedComputed,
			),
			carriedSharedSeedSources(input),
		),
		// A module that composes no same-module child owns every payload node, so
		// it keeps the whole clone and emits no selection list.
		ownedNodes === undefined
			? '	const marklessSsrPayloadState = marklessCloneState(payloadState);'
			: `	const marklessSsrPayloadState = marklessSelectStateNodes(marklessCloneState(payloadState), ${selectedStateNodeArguments(ownedNodes)});`,
		'	const marklessSsrRenderStateValues = new Map(marklessSsrStateValues);',
		sharedSeedConsumeLine(input, rootInfo.componentName, 'marklessSsrRenderStateValues'),
		sharedInstanceValuesConsumeLine(
			input,
			rootInfo.componentName,
			'marklessSsrRenderStateValues',
			'marklessSsrPayloadState',
		),
		sharedInstanceValuesOpenLine(input, rootInfo.componentName),
		...rootDataLines.carriedSeed,
		...renderBodyLines(
			input,
			rootInfo,
			'marklessStateValue',
			'marklessSsrRenderStateValues',
			'marklessSsrPayloadState',
			[
				'const marklessSsrChildren = [];',
				'const marklessSsrBranches = [];',
				'const marklessSsrAsyncSnapshots = [];',
				...widgetPlaceLines(input, rootInfo.componentName),
				...ssrAsyncRegistryLines(input),
				...responseStatementLines(input, rootInfo.componentName),
			...dataRenderLines,
			],
			rootDataLines.bodySharedComputed,
		),
		...rootDataLines.serveComputed,
		'	const marklessSsrHtml = marklessSsrRendered.html;',
		`	const marklessSsrComposition = ${staticRowsComposition(input, rootInfo.componentName, `marklessSsrComposeView(marklessSsrRendered.structure, ${ssrComposedPayloadView(input, rootInfo.componentName)}, ${rowValueChildren(input, rootInfo.componentName)}, marklessSsrAsyncSnapshots, marklessSsrIdPrefix)`)};`,
		`	const marklessSsrState = ${ssrComposeStateExpression(input, rootInfo.component, rootInfo.componentName)};`,
		'	return {',
		'		html: marklessSsrHtml,',
		`		state: marklessSsrAttachSnapshots(marklessSsrState, ${servedSnapshotsExpression(input, rootInfo.componentName, 'marklessSsrAsyncSnapshots')}),`,
		'		view: { ...marklessSsrComposition.view, branches: marklessSsrMergeBranches(marklessSsrComposition.view.branches, marklessSsrBranches) },',
		...(streamsArms ? ['		servedBranches: marklessSsrBranches,'] : []),
		'		elementCount: marklessSsrComposition.elementCount,',
		...(remapsGraphProps
			? ['		m(graphProps, instancePath) { marklessSsrRemapGraphOutput(this, graphProps, instancePath); },']
			: []),
		'		propEvents: marklessSsrPropEvents,',
		'		externalSymbolIds: marklessSsrHandedDown(marklessSsrComposition.externalSymbolIds, marklessSsrProps),',
		'		structure: marklessSsrRendered.structure,',
		'		structureTokens: marklessSsrRendered.structureTokens,',
		'		...(marklessSsrChildren.some((marklessSsrChild) => marklessSsrChild.output.keptState) ? { keptState: true } : {}),',
		...(input.semanticGraph.pageQueryInPlace ? ['		queryInPlace: true,'] : []),
		...(widgetFallbacksOutputField(input, rootInfo.componentName)
			? [`	${widgetFallbacksOutputField(input, rootInfo.componentName).slice(2)},`]
			: []),
		'	};',
		'}',
		sharedSeedMarkerLine(
			componentSharedSeeds(input, rootInfo.componentName),
			'marklessRenderSsr',
			rootDataLines.seedForward,
		),
		widgetRootMarkerLine(
			widgetRootDefinitionIds(input, rootInfo.componentName),
			'marklessRenderSsr',
			rootDataLines.composedRootSurfaceArgs,
		),
		widgetCarriesMarkerLine(
			widgetFallbackDefinitionIds(input, rootInfo.componentName),
			'marklessRenderSsr',
		),
		elementHandleMarkerLine(
			componentBoundElementHandles(input, rootInfo.componentName),
			'marklessRenderSsr',
			rootDataLines.importedChildSurfaceArgs,
		),
		...childrenWidgetRootMarkerLines(input, references, functionNames),
		'',
	];
	const bodySource = body
		.filter((part): part is string => part !== null && part !== '')
		.join('\n')
		.replaceAll('readMarklessPublicPath', 'marklessSsrReadPublicPath');
	const placedBody = componentPlace(input, rootInfo.component, bodySource);
	const helperReferenceSource = [...sameModuleComponents, bodySource].join('\n');
	return [
		...references.filter(hasComponentImportSource).map(emitComponentImport),
		...valueImports.map(emitValueImport),
		...foreignScope.importLines,
		...emitCatalogHelperImports(helperReferenceSource, [
			{ module: 'ssr-data', names: ['renderSsrData'] },
			{ module: 'attribute-name', names: ['marklessAttributeName'] },
			{ module: 'select-options', names: ['marklessSelectOptions', 'marklessSelectSeeds'] },
			{
				module: 'row-qualified-view',
				names: ['marklessSsrRowQualifiedView', 'marklessRowProjectionSegment'],
			},
			{ module: 'row-value-arms', names: ['marklessSsrFollowRowValues'] },
			{ module: 'spread-routes', names: ['marklessSpreadRoutes'] },
			{ module: 'uncaught-arm', names: ['marklessSsrUncaughtArm'] },
			{
				module: 'ssr-static-rows',
				names: ['marklessSsrStaticProps', 'marklessSsrStaticRows', 'marklessSsrStaticRowCells'],
			},
			{
				module: 'ssr',
				names: [
					'marklessSsrRenderChild',
					'marklessSsrComponentPart',
					'marklessSsrRowChild',
					'marklessSsrRowPlacement',
					'marklessSsrRowSegment',
					'marklessAssertPresentationalRowChild',
					'marklessSsrBranchArm',
					'marklessSsrRunAsyncComputed',
					'marklessSsrRequestRuns',
					'marklessSsrWidgetPlaces',
					'marklessSsrSettledValues',
					'marklessSsrAttachSnapshots',
					'marklessSsrMergeBranches',
					'marklessSsrAsyncArm',
					'marklessSsrArmHost',
					'marklessSsrHost',
					'marklessSsrCallbacks',
					'marklessSsrCallbackSymbol',
					'marklessSsrCallbackSlot',
					'marklessSsrSpreadProps',
					'marklessSsrSeedChild',
					'marklessSsrWidgetRoots',
					'marklessSsrPlacedWidgetRoots',
					'marklessSsrChildrenWidgetRoot',
					'marklessSsrChildInstancePath',
					'marklessSsrWidgetBoundary',
					// Keep the emitted SSR helper distinct from authored bindings.
					'marklessSsrRemapGraphOutput',
					'marklessSsrComposeView',
					'marklessSsrHandedDown',
					'marklessSsrPrefixAnchorHtml',
				],
			},
			{
				module: 'ssr-compose',
				names: ['marklessSetByComponent', 'marklessSsrServeAgain', 'marklessSsrComposeState', 'marklessSsrSeedPropCells'],
			},
			{ module: 'ssr-served', names: ['marklessSsrServedSnapshots'] },
			stateRuntimeImports,
			{
				module: 'html',
				names: [
					'marklessSsrText',
					'marklessSsrChildrenHtml',
					'marklessSsrAttribute',
					'marklessSsrReadPublicPath',
					'marklessSsrDynamicTagName',
					'marklessSsrSpreadAttributes',
				],
			},
			{
				module: 'repeats',
				names: ['marklessSsrRepeatRows', 'marklessSsrComponentRepeatRows'],
			},
		]),
		...moduleScope,
		...foreignScope.declarations,
		...sameModuleSsrBindingLines(references, functionNames),
		...sameModuleComponents,
		placedBody,
	]
		.filter((part): part is string => part !== null && part !== '')
		.join('\n');
}

// The component edges whose slot renders inside a `@for` row, so one compile-time
// edge is many instances at render time. The walk follows only the chunks the row
// renderer hands its row context to: a row template, and a projection, which
// travels with the row that placed it. A branch arm, an async arm, an empty list,
// and a dynamic host's children are all rendered without the row context.
// The child surface a marker or a boundary check names, spelled exactly as the
// render and seed calls spell it: the module reference, and the component name
// when a named import says WHICH component of that module's surface composes.
/**
 * A shared() seed the evaluator could not fold to a constant — a module-scope
 * `const`, `Number.POSITIVE_INFINITY` — has no protocol value to print, so its
 * cell was missing from the printed state map and every server read of the shape
 * came back undefined. The authored expression is evaluated in the render body
 * instead: the module carries the factory's module scope, so the names it stands
 * on are in scope, and `Infinity` survives where a printed JSON value would not.
 *
 * Emitted per render and only when the id is still unset, so a component-body
 * seed and a forwarded root seed both keep precedence over the factory default.
 *
 * The evaluated value goes through `marklessStateValue`, which writes the served
 * cell as well as the render map: a derive module resumes off the payload, not
 * off the render map, so a render-map-only seed derived NaN on the client. The
 * write lands only in the renderer that OWNS the cell — every other selection
 * has dropped that record — so one line per render is correct.
 */
export function carriedSharedSeedSources(
	input: PublicRenderModuleInput,
): ReadonlyMap<string, string> {
	return new Map(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.kind === 'state' &&
			binding.sharedDefinitionId !== undefined &&
			binding.initializerSource !== undefined
				? [[binding.id, binding.initializerSource] as const]
				: [],
		),
	);
}

function unfoldedSharedSeedLines(input: PublicRenderModuleInput): string[] {
	const initializers = carriedSharedSeedSources(input);
	if (initializers.size === 0) return [];

	return input.protocolState.cells.flatMap((cell) => {
		if (cell.value !== undefined) return [];

		const initializer = initializers.get(cell.graphNodeId);
		if (initializer === undefined) return [];

		const key = JSON.stringify(cell.graphNodeId);
		return `if(!marklessSsrRenderStateValues.has(${key}))marklessStateValue(marklessSsrRenderStateValues,marklessSsrPayloadState,${key},${initializer});`;
	});
}

/** Whether a component of this file places its own children, however deep, inside one that sets shared state; an imported one answers for itself. */
function seedsAroundChildren(
	input: PublicRenderModuleInput,
	componentName: string,
	within: ReadonlyArray<string> = [],
): boolean {
	if (within.includes(componentName)) return false;
	return childrenProjectionChain(input.renderData.chunks, componentName, () => '').some(({ componentEdgeId }) => {
		const edge = input.semanticGraph.componentEdges.find(({ id }) => id === componentEdgeId);
		return (
			!!edge &&
			(!!edge.importSource ||
				componentSharedSeeds(input, edge.childComponentName).length > 0 ||
				seedsAroundChildren(input, edge.childComponentName, [...within, componentName]))
		);
	});
}

function childSurfaceArgs(
	edge: { readonly childComponentName: string; readonly importKind?: string; readonly importSource?: string; readonly importedName?: string },
	referenceByName: ReadonlyMap<string, string>,
): string | undefined {
	const reference = referenceByName.get(edgeReferenceKey(edge));
	if (!reference) return undefined;
	const declaredName = edgeDeclaredComponentName(edge);
	return `${reference},${declaredName ? JSON.stringify(declaredName) : 'undefined'}`;
}

// One marker per component whose own `children` land inside its composition.
function childrenWidgetRootMarkerLines(
	input: PublicRenderModuleInput,
	references: ReadonlyArray<{
		readonly componentName: string;
		readonly importSource?: string;
		readonly localName: string;
	}>,
	functionNames: ReadonlyMap<string, string>,
): string[] {
	const referenceByName = new Map(
		references.map((entry) => [componentReferenceKey(entry.componentName, entry.importSource), entry.localName]),
	);
	const edgeById = new Map(input.semanticGraph.componentEdges.map((edge) => [edge.id, edge]));
	// A marker asks the ones of the components it places its children in, so those are written first.
	const ordered = new Set<string>();
	const order = (componentName: string, within: ReadonlyArray<string>) => {
		if (ordered.has(componentName) || within.includes(componentName)) return;
		for (const { componentEdgeId } of childrenProjectionChain(input.renderData.chunks, componentName, () => '')) {
			const edge = edgeById.get(componentEdgeId);
			if (edge && !edge.importSource && functionNames.has(edge.childComponentName))
				order(edge.childComponentName, [...within, componentName]);
		}
		ordered.add(componentName);
	};
	for (const componentName of functionNames.keys()) order(componentName, []);
	return [...ordered].flatMap((componentName) => {
		const functionName = functionNames.get(componentName)!;
		const chain = childrenProjectionChain(input.renderData.chunks, componentName, (edgeId) =>
			componentEdgeInstanceSegment(edgeById.get(edgeId), input.semanticGraph.componentEdges),
		);
		const handsOnHere = chain.some(({ componentEdgeId }) => !edgeById.get(componentEdgeId)?.importSource);
		const line = childrenWidgetRootMarkerLine(
			chain.map((link) => ({
				instancePath: link.instancePath,
				surfaceArgs: (() => {
					const edge = edgeById.get(link.componentEdgeId);
					return edge ? childSurfaceArgs(edge, referenceByName) : undefined;
				})(),
			})),
			functionName,
		);
		// The component's own block was written before the ones it asks, so its families are stated again here.
		const roots = handsOnHere
			? widgetRootMarkerLine(
					widgetRootDefinitionIds(input, componentName),
					functionName,
					chain.flatMap(({ componentEdgeId }) => {
						const edge = edgeById.get(componentEdgeId);
						return (edge && childSurfaceArgs(edge, referenceByName)) ?? [];
					}),
				)
			: null;
		return [roots, line].flatMap((each) => (each ? [each] : []));
	});
}

/**
 * What one component contributes to the emitted SSR function: the render lines
 * and, for a component whose own children sit inside a composed widget root,
 * the lines its seed phase runs so that root is seeded before those children
 * render.
 */
export type SsrDataLines = {
	readonly render: string[];
	readonly seedForward: string[];
	/**
	 * A shared() seed the evaluator could not fold whole. It lands in the prelude,
	 * before the body's own per-instance writes: emitted after them, a set-if-absent
	 * never fired once the root had written any property of the shape.
	 */
	readonly carriedSeed: string[];
	/**
	 * Factory computed derives a component-body `computed()` reads. The body local
	 * is evaluated where it is declared, which is before the render lines run, so
	 * these have to be emitted inside the body instead of with the render lines.
	 */
	readonly bodySharedComputed: BodySharedComputed;
	/** The composed children-root child surfaces, for this component's widget-root marker. */
	readonly composedRootSurfaceArgs: string[];
	/** The imported child surfaces, for this component's element()-handle marker. */
	readonly importedChildSurfaceArgs: string[];
	/**
	 * Routes values this render already derived into the served computed records,
	 * for the computeds a handler reads. Runs after the render body, where every
	 * derive has happened; empty when no handler reads a computed.
	 */
	readonly serveComputed: string[];
};

/**
 * The seed-phase body for a component whose own children sit inside a widget
 * root it composes. It runs the component body the render runs - the state
 * declarations and shared seeds the derives read - and ends by handing that
 * root the same props the render hands it, so the parts the consumer already
 * placed read a seeded instance rather than the factory placeholder.
 */
export function ssrSeedForwardBlockLines(
	input: PublicRenderModuleInput,
	rootInfo: PublicRenderRoot,
	valuesName: string,
	payloadStateExpression: string,
	seedForward: ReadonlyArray<string>,
	bodySharedComputed?: BodySharedComputed,
): string[] {
	if (seedForward.length === 0) return [];
	return [
		`		const marklessSsrPayloadState = ${payloadStateExpression};`,
		`		const marklessSsrRenderStateValues = new Map(${valuesName});`,
		'		for (const [marklessSeedId, marklessSeedValue] of marklessSsrSeeds) marklessSsrRenderStateValues.set(marklessSeedId, marklessSeedValue);',
		...renderBodyLines(
			input,
			rootInfo,
			'marklessStateValue',
			'marklessSsrRenderStateValues',
			'marklessSsrPayloadState',
			seedForward,
			bodySharedComputed,
		),
	];
}

// One declaration per name the component's own loops bind, shared by every row render of it.
function repeatLocalLines(
	input: PublicRenderModuleInput,
	componentName: string,
	repeats: ReturnType<typeof componentKeyedRepeats>,
	rowNames: ReturnType<typeof componentRowNames>,
): string[] {
	return rowNames.map(
		(binding) =>
			`const ${binding.name}=${
				binding.shadowsOuter
					? shadowedRowNameSource(
							repeats,
							binding,
							'marklessSsrDataContext',
							outerRowNameSource(input, componentName, binding.name),
						)
					: repeatLocalSource(repeats, binding, 'marklessSsrDataContext')
			};`,
	);
}

// A graph binding is read from the values map at the read, as a graph-read residue is; any other outer name is aliased before the readers shadow it.
function outerRowNameSource(
	input: PublicRenderModuleInput,
	componentName: string,
	name: string,
): string {
	const binding = ownedGraphBinding(input, componentName, name);
	return binding
		? `marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(binding.id)}),[])`
		: `marklessSsrOuter$${name}`;
}

function outerRowNameAliasLines(
	input: PublicRenderModuleInput,
	componentName: string,
	rowNames: ReturnType<typeof componentRowNames>,
): string[] {
	return rowNames.flatMap((binding) =>
		binding.shadowsOuter && !ownedGraphBinding(input, componentName, binding.name)
			? [
					`const marklessSsrOuter$${binding.name}=typeof ${binding.name}==='undefined'?undefined:${binding.name};`,
				]
			: [],
	);
}

// An authored residue, test or list that reads an async value, or a computed over one, runs once its @try has settled the value into the map.
function asyncValueLocalLines(
	input: PublicRenderModuleInput,
	componentName: string,
	sources: ReadonlyArray<string>,
	taken: ReadonlyArray<string>,
): string[] {
	if (sources.length === 0) return [];
	const readDependencies = createResidueDependencyReader();
	const read = sources.map((source) => readDependencies(source, 'expression'));
	const values = input.semanticGraph.graphBindings.flatMap((binding) =>
		binding.kind === 'computed' &&
		(binding.async === true || binding.asyncCapable === true) &&
		!taken.includes(binding.name) &&
		ownedGraphBinding(input, componentName, binding.name) === binding &&
		read.some((dependencies) => residueReferences(dependencies, binding.name))
			? [
					`const ${binding.name}=marklessSsrRenderStateValues.get(${JSON.stringify(binding.id)});`,
				]
			: [],
	);
	const names = new Map<string, string>();
	const twice = new Set<string>();
	for (const { name, target, componentName: owner, sharedDefinitionId } of input.semanticGraph.aliases) {
		if (owner !== componentName || sharedDefinitionId !== undefined || taken.includes(name)) continue;
		if ((names.get(name) ?? target) !== target) twice.add(name);
		names.set(name, target);
	}
	// A name that stands for two values in two places is left as it is.
	const parts = [...names.keys()].flatMap((name) => {
		if (twice.has(name) || ownedGraphBinding(input, componentName, name)) return [];
		if (!read.some((dependencies) => residueReferences(dependencies, name))) return [];
		const part = asyncPartNamed(input.semanticGraph, name, componentName);
		return part ? [`const ${name}=${ssrPathRead(part.binding.id, part.path)};`] : [];
	});
	return [...values, ...parts];
}

function ownedGraphBinding(input: PublicRenderModuleInput, componentName: string, name: string) {
	return input.semanticGraph.graphBindings.find(
		(binding) =>
			binding.name === name &&
			binding.sharedDefinitionId === undefined &&
			(binding.componentName === componentName ||
				(!binding.componentName && componentName === input.renderData.root?.componentName)),
	);
}

// A component-body `computed()` whose expression names a shared instance rebuilds
// the whole instance from the graph, factory computeds included.
function bodyComputedReadsSharedInstance(
	input: PublicRenderModuleInput,
	componentName: string,
): boolean {
	return input.semanticGraph.graphBindings.some(
		(binding) =>
			binding.kind === 'computed' &&
			binding.async !== true &&
			binding.sharedDefinitionId === undefined &&
			binding.componentName === componentName &&
			!!binding.functionSource &&
			sharedInstancePreludeLines(
				input.semanticGraph,
				componentName,
				binding.functionSource,
				new Set(),
				() => 'undefined',
			).length > 0,
	);
}

function emitSsrDataLines(
	input: PublicRenderModuleInput,
	componentName: string,
	references: ReadonlyArray<{
		readonly componentName: string;
		readonly importSource?: string;
		readonly localName: string;
	}>,
): SsrDataLines {
	const rowScopedEdges = rowScopedEdgeIds(input.renderData.chunks);
	const chunks = input.renderData.chunks.filter((chunk) => chunk.componentName === componentName);
	const componentGraphNodeIds = componentDeriveGraphNodeIds(input, componentName);
	const residueSources = authoredResidueSources(chunks);
	const repeats = componentKeyedRepeats(input, componentName);
	const rowNames = componentRowNames(input, componentName, repeats);
	// The prelude serves every callback, not just the markup reader: an arm test
	// the compiler could not reduce to one graph read is authored in the same
	// scope and may spell shared instances the markup never mentions. Same union
	// the client reader takes, so one component scope is spelled one way.
	const evaluatedSources = [
		...new Set([...residueSources, ...renderDecisionSources(input, componentName)]),
	];
	const preludeText = evaluatedSources.join('\n');
	// A row variable named like the rejection takes the name, as the client residue reader already decides.
	const errorNames = componentCatchErrorNames(input.semanticGraph, componentName).filter(
		(name) => !rowNames.some((binding) => binding.name === name),
	);
	const localLines = [
		...repeatLocalLines(input, componentName, repeats, rowNames),
		...errorNames.map((name) => `const ${name}=marklessSsrDataContext.asyncError;`),
		...asyncValueLocalLines(input, componentName, evaluatedSources, [
			...rowNames.map((binding) => binding.name),
			...errorNames,
		]),
		...sharedInstancePreludeLines(
			input.semanticGraph,
			componentName,
			preludeText,
			new Set([...rowNames.map((binding) => binding.name), ...errorNames]),
			(graphNodeId, path) =>
				`marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(
					graphNodeId,
				)}), ${JSON.stringify(path)})`,
		),
	];
	const stripSpan = (what: string) => (span: string) =>
		stripAuthoredExpression(span, { filename: input.source.filename, what, ...authoredPlace(input) });
	const deferredCounts = deferredRosterCountCases(
		input,
		componentName,
		'marklessSsrDeferRosterCount',
	);
	const readCases = authoredResidueReadCases(
		residueSources,
		stripSpan('an authored residue expression'),
		deferredCounts,
	);
	// A count spent at render is a placeholder until the page has composed, so the
	// slot registers a thunk on the render's own registry and prints its token.
	const deferLine = deferredCounts
		? [
				`const marklessSsrDeferRosterCount=(marklessSsrThunk)=>(marklessSsrRenderContext?.deferCount??(()=>{throw new Error(${JSON.stringify(
					'MARKLESS_SSR_ROSTER_COUNT_UNANSWERED: ' + componentName,
				)});}))(marklessSsrThunk);`,
			]
		: [];
	// Pay-per-use: a module with no IDREF record emits no mint at all, so the
	// shared renderer never carries one for the pages that never ask for an id.
	const handleIds = elementHandleIdSources(chunks);
	const branchIds = new Set(chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => slot.kind === 'branch' ? [slot.branchSiteId] : []),
	));
	const branchArmSources = new Map(
		input.renderData.branches.map((branch) => {
			const testRead = branch.testReads.length === 1 ? branch.testReads[0] : undefined;
			const testSource = testRead
				? `marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(testRead.graphNodeId)}),${JSON.stringify(testRead.path)})`
				: branch.testSource === undefined
					? undefined
					: stripSpan('a branch arm test')(branch.armIndexSource ?? branch.testSource);
			return [
				branch.branchSiteId,
				{
					source: branchArmIndexSource(branch, testSource),
					// A test the emitted seed pass can also ask: it reads the same state
					// map, where an authored local the render body declares is not in scope.
					readable: testRead !== undefined,
				},
			] as const;
		}),
	);
	// The mint runs ahead of the render body's locals, so only a test the state
	// map answers on its own can be asked here; a test standing on an authored
	// local keeps the roster's answer.
	const armBoundRead = armBoundHandleReadSource(
		armBoundIdrefHandles(chunks, input.renderData.branches).flatMap((entry) => {
			const arm = branchArmSources.get(entry.branchSiteId);
			return arm?.readable ? [{ ...entry, armSource: arm.source }] : [];
		}),
	);
	const ownIds = elementOwnIds(chunks);
	const ownIdFacts = collectOwnIds(input.semanticGraph, input.source.importedModuleInterfaces);
	const mintCase =
		handleIds.length > 0
			? elementHandleIdReadCase({
					idPrefixSource: 'marklessSsrIdPrefix',
					idScopeSource: "(marklessSsrRenderContext?.elementIdScope??'')",
					widgetInstanceRead: hasSharedElementHandle(handleIds)
						? widgetInstanceReadSource((key) => `marklessSsrRenderStateValues.get(${key})`)
						: null,
					sharedOnly: handleIds.every((handle) => handle.startsWith('shared:')),
					boundRead: (key) => `marklessSsrRenderStateValues.get(${key})`,
					...ownIdReadSource(ownIds, handleIds, ssrPathRead),
					...(armBoundRead ? { armBoundRead } : {}),
					...(hasElementHandleIdList(chunks) ? { lists: true } : {}),
				})
			: '';
	const branchCases = input.renderData.branches
		.filter((branch) => branchIds.has(branch.branchSiteId))
		.map((branch) => {
			const arm = branchArmSources.get(branch.branchSiteId)?.source ?? '1';
			const resolved = branchArmHandleResolution(input.renderData.chunks, branch.armChunkIds);
			return `case ${JSON.stringify(branch.branchSiteId)}:{const marklessSsrArm=${arm};marklessSsrBranches.push({id:marklessSsrDataSlot.branchSiteId,takenArm:marklessSsrArm${resolved}});return marklessSsrArm;}`;
		});
	const repeatIds = new Set(chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => slot.kind === 'repeat' ? [slot.repeatId] : []),
	));
	const componentRepeats = input.renderData.repeats.filter((repeat) =>
		repeatIds.has(repeat.repeatId),
	);
	// Only a collection the renderer cannot read from the graph needs the
	// callback; a graph-only component keeps the renderer on its graph read.
	const repeatCases = componentRepeats.some(
		(repeat) => !repeat.collectionGraphNodeId && repeat.collectionSource,
	)
		? componentRepeats.flatMap((repeat) =>
				repeat.collectionGraphNodeId
					? [
							`case ${JSON.stringify(repeat.repeatId)}:return marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(repeat.collectionGraphNodeId)}),${JSON.stringify(repeat.collectionPath)});`,
						]
					: repeat.collectionSource
						? [
								`case ${JSON.stringify(repeat.repeatId)}:return (${stripSpan(
									'a repeat collection',
								)(repeat.collectionSource)});`,
							]
						: // Neither source of rows: no case, so the callback's default throw
							// names the repeat instead of rendering an empty list.
							[],
			)
		: [];
	const asyncRunners = collectSsrAsyncRunners(input);
	const boundaryIds = new Set(chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => slot.kind === 'async' ? [slot.boundaryId] : []),
	));
	const boundaryCases = input.renderData.boundaries
		.filter((boundary) => boundaryIds.has(boundary.boundaryId))
		.flatMap((boundary) => {
			const runner = asyncRunners.get(boundary.boundaryId);
			if (!runner) return [`case ${JSON.stringify(boundary.boundaryId)}:return {arm:${boundary.initiallyServedArm}};`];
			const extra = collectSsrAsyncRunnerDefinitions(input).size > 0
				? ',marklessSsrAsyncRunnerDefinitions,marklessSsrAsyncRuns'
				: '';
			// The gate has settled, so a derived value never races the first-flush deadline.
			const derived = runner.derived
				.map(
					(value) =>
						`{const marklessSsrDerived=await marklessSsrRunAsyncComputed(marklessSsrAsyncSnapshots,${JSON.stringify(value.graphNodeId)},${value.source},marklessSsrRenderContext,false${extra});if(marklessSsrDerived.status==='fulfilled')marklessSsrRenderStateValues.set(${JSON.stringify(value.graphNodeId)},marklessSsrDerived.value);}`,
				)
				.join('');
			// A sync runner settles with its async inputs, which the arm may read directly too; a stream files them under the instance.
			const definitions = collectSsrAsyncRunnerDefinitions(input);
			const inputs = new Set<string>();
			const visit = (graphNodeId: string): void => {
				for (const dependency of definitions.get(graphNodeId)?.dependencies ?? []) {
					if (inputs.has(dependency)) continue;
					inputs.add(dependency);
					visit(dependency);
				}
			};
			if (extra) visit(runner.graphNodeId);
			const settled = `marklessSsrRenderStateValues.set(${JSON.stringify(runner.graphNodeId)},marklessSsrSnapshot.value);${[
				...inputs,
			]
				.map(
					(graphNodeId) =>
						`{const marklessSsrInput=marklessSsrAsyncRuns.get(${JSON.stringify(graphNodeId)})?.settled;if(marklessSsrInput?.status==='fulfilled')marklessSsrRenderStateValues.set(${JSON.stringify(graphNodeId)},marklessSsrInput.value);}`,
				)
				.join('')}`;
			const showsError = boundary.errorGraphNodeId
				? `if(marklessSsrSnapshot.status==='rejected')marklessSsrCatchError(marklessSsrRenderStateValues,marklessSsrPayloadState,${JSON.stringify(boundary.errorGraphNodeId)},marklessSsrSnapshot.error,marklessSsrRenderContext,${JSON.stringify(boundary.boundaryId)});`
				: '';
			return [
				`case ${JSON.stringify(boundary.boundaryId)}:{const marklessSsrSnapshot=await marklessSsrRunAsyncComputed(marklessSsrAsyncSnapshots,${JSON.stringify(runner.graphNodeId)},${runner.source},marklessSsrRenderContext,${String(!!boundary.armChunkIds.pending)}${extra});if(marklessSsrSnapshot.status==='fulfilled')${derived ? `{${settled}${derived}}` : settled}${showsError}return {arm:${boundary.armChunkIds.catch ? 'marklessSsrAsyncArm(marklessSsrSnapshot)' : 'marklessSsrUncaughtArm(marklessSsrSnapshot,marklessSsrRenderContext)'},error:marklessSsrSnapshot.error};}`,
			];
		});
	const edges = componentEdgesFor(input, componentName);
	const referenceByName = new Map(
		references.map((reference) => [
			componentReferenceKey(reference.componentName, reference.importSource),
			reference.localName,
		]),
	);
	const callbacks = callbackSymbolIds(input);
	// An edge whose slot sits inside another edge's projection chunk is PROJECTED
	// into that component: it renders from what that component's body seeded. A
	// part an arm holds is projected the same way — the arm only decides whether
	// it renders, not which widget it belongs to.
	const projectedEdgeIds = new Set(
		chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) =>
				slot.kind === 'child-component' && slot.projectionChunkId
					? [
							...(
								input.renderData.chunks.find(
									(candidate) => candidate.id === slot.projectionChunkId,
								)?.slots ?? []
							).flatMap((projected) =>
								projected.kind === 'child-component' ? [projected.componentEdgeId] : [],
							),
							...armScopedSeedRefsUnder(input.renderData.chunks, slot.projectionChunkId).map(
								(ref) => ref.edgeId,
							),
						]
					: [],
			),
		),
	);
	// Defect 56. A part inside a repeat row of a widget root's projection renders
	// inside that widget, so it READS the instance the root's seed phase wrote —
	// even though the row cannot WRITE one, which is why the seed walks above stop
	// at the loop. Without this the row rendered with no seeds at all and every
	// field a sibling part declared came back as the family's own initial value.
	const rowProjectedEdgeIds = new Set(
		chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) =>
				slot.kind === 'child-component' && slot.projectionChunkId
					? rowProjectedEdgeIdsUnder(input.renderData.chunks, slot.projectionChunkId)
					: [],
			),
		),
	);
	// The composed child that encloses this component's own children roots the
	// widget those children resolve. It is composed during THIS component's
	// render, which happens after the consumer already rendered them, so the
	// seed phase forwards the same props to it before any part renders.
	const childrenRootEdgeIds = childrenProjectionChain(
		input.renderData.chunks,
		componentName,
		(edgeId) =>
			componentEdgeInstanceSegment(
				input.semanticGraph.componentEdges.find((edge) => edge.id === edgeId),
				input.semanticGraph.componentEdges,
			),
	).map((link) => link.componentEdgeId);
	// One seed block per edge, keyed by edge id, so the widget root's case can run
	// its parts' seeds too. An edge nobody projects never reaches an emitted case.
	const seedBlockByEdgeId = new Map<string, string>();
	const ownIdBlockByEdgeId = new Map<string, string>();
	const projectionChunkByEdgeId = new Map<string, string>();
	// A widget root placed with no projection still needs its instance token and
	// its handle roster before it renders; it has no projected parts to seed.
	// Pay-per-use: only a module that actually mints or names an element() id can
	// need one, so a page without handles emits exactly the cases it emitted
	// before, byte for byte.
	const mintsElementHandleId = input.renderData.chunks.some((chunk) =>
		chunk.slots.some(
			(slot) => slot.kind === 'attribute' && slot.residue.kind === 'element-handle-id',
		),
	);
	// The mint that needs the token is inside the CHILD's module when the child is
	// a root placed with no children, so this module's own chunks cannot answer
	// for it. Its interface can: a module declaring a subtree-scoped family with an
	// element() handle is one whose parts mint per-instance ids. A page importing
	// no such module emits what it emitted before, byte for byte.
	const importedWidgetHandleFamily = (edge: ComponentEdge): boolean =>
		(
			(edge.importSource
				? input.source.importedModuleInterfaces?.[edge.importSource]?.sharedDefinitions
				: undefined) ?? []
		).some(
			(entry) =>
				entry.definition.scope === 'subtree' &&
				entry.graphBindings.some((binding) => binding.kind === 'element'),
		);
	// Where every child this render places STANDS: its instance path and the two
	// arguments that reach its markers. The carrier rule reads the nesting off the
	// prefix relation between those paths, exactly as composition reads it off the
	// instance paths its compose children carry.
	const placementByEdgeId = new Map<string, { readonly path: string; readonly args: string }>();
	for (const edge of edges) {
		const component = referenceByName.get(edgeReferenceKey(edge));
		if (!component) continue;
		const declaredName = edgeDeclaredComponentName(edge);
		placementByEdgeId.set(edge.id, {
			path: componentEdgeInstanceSegment(edge, input.semanticGraph.componentEdges),
			args: `${component},${declaredName ? JSON.stringify(declaredName) : 'undefined'}`,
		});
	}
	// The families a placed child roots, asked with where the page puts it when
	// that can change the answer. A child enclosing nobody can never be a carrier
	// root, so it keeps the marker-only ask and its page emits what it emitted
	// before, byte for byte.
	const widgetRootsSource = (edgeId: string): string => {
		const own = placementByEdgeId.get(edgeId);
		if (!own) return '[]';
		const near = [...placementByEdgeId].flatMap(([otherId, other]) =>
			otherId === edgeId ? [] : [other],
		);
		const inside = (outer: string, inner: string) =>
			inner.length > outer.length && inner.startsWith(outer);
		const list = (placements: ReadonlyArray<{ readonly args: string }>) =>
			`[${[...new Set(placements.map((placed) => placed.args))].map((args) => `[${args}]`).join(',')}]`;
		const enclosed = near.filter((other) => inside(own.path, other.path));
		if (enclosed.length === 0) return `marklessSsrWidgetRoots(${own.args})`;
		// Innermost first: the depth marks the spelled paths carry count outwards.
		const enclosing = near
			.filter((other) => inside(other.path, own.path))
			.sort((left, right) => right.path.length - left.path.length);
		return `marklessSsrPlacedWidgetRoots(${own.args},${list(enclosing)},${list(enclosed)}${
			rowScopedEdges.has(edgeId) ? ',true' : ''
		})`;
	};
	const instanceOnlyEdgeIds = new Set<string>();
	const widgetInstanceLineByEdgeId = new Map<string, string>();
	// What the emitted seed pass hands the boundary check to ask a placed child
	// whether it roots a widget: the child's module surface and the name it
	// declared, exactly as the render and seed calls spell them.
	const childSurfaceArgsByEdgeId = new Map<string, string>();
	const placementSource = (edge: ComponentEdge, child: string): string =>
		rowScopedEdges.has(edge.id) ? `marklessSsrRowPlacement(${child},marklessSsrDataContext)` : child;
	// A part written inside a widget's tags renders here, before the root does, so this module tells it where the root stands.
	const partContextSource = (edgeId: string): string => {
		const places = enclosingProjectingEdgeIds(input.renderData.chunks, edgeId).flatMap((rootEdgeId) => {
			const rootEdge = edges.find((candidate) => candidate.id === rootEdgeId);
			const placed = placementByEdgeId.get(rootEdgeId);
			if (!rootEdge || !placed) return [];
			const declaring = rootEdge.importSource
				? input.source.importedModuleInterfaces?.[rootEdge.importSource]
				: input.semanticGraph.moduleGraphInterface;
			if (declaring && !declaring.asyncPlanes?.async) return [];
			const child = placementSource(rootEdge, JSON.stringify({ symbolPrefix: placed.path }));
			return [
				`[marklessSsrChildInstancePath(marklessSsrRenderContext,${child})+marklessSsrChildrenWidgetRoot(${placed.args}),${widgetRootsSource(rootEdgeId)}]`,
			];
		});
		return places.length > 0
			? `marklessSsrWidgetPlaces(marklessSsrRenderContext,[${places.reverse().join(',')}])`
			: 'marklessSsrRenderContext';
	};
	const selectOptions = drawsSelectOptions(chunks) || placesInSelect(input, componentName);
	const childCases = edges.flatMap((edge) => {
		const component = referenceByName.get(edgeReferenceKey(edge));
		if (!component) return [];
		const propSource = (prop: (typeof edge.props)[number]): string[] => {
			if (prop.kind === 'callback') return [];
			if (prop.kind === 'spread')
				return [`...marklessSsrSpreadProps(marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(prop.graphNodeId)}),${JSON.stringify(prop.path)}),${JSON.stringify(prop.excludeNames)})`];
			if (prop.kind === 'graph-reference')
				return [`${objectPropertyName(prop.name)}:marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(${JSON.stringify(prop.graphNodeId)}),${JSON.stringify(prop.path)})`];
			// An IDREF handle written on this child's tag: the element it names is
			// rendered by THIS component, so this render spells the id and the child
			// receives a string. Emitting `prop.source` here handed the child the
			// handle itself, which stringifies to an IDREF naming nothing.
			if (prop.kind === 'element-handle-id')
				return [
					`${objectPropertyName(prop.name)}:${elementHandleIdSource(prop.graphNodeId, ownIds)}`,
				];
			return prop.source
				? [
						`${objectPropertyName(prop.name)}:(${stripAuthoredExpression(prop.source, {
							filename: input.source.filename,
							what: "a child component's authored prop value",
							...authoredPlace(input, prop.sourceSpan?.start),
						})})`,
					]
				: [];
		};
		const props = edge.props.flatMap(propSource);
		const projectionChunkId = chunks.flatMap((chunk) =>
			chunk.slots.flatMap((slot) =>
				slot.kind === 'child-component' &&
				slot.componentEdgeId === edge.id &&
				slot.projectionChunkId
					? [slot.projectionChunkId]
					: [],
			),
		)[0];
		const hasProjection = projectionChunkId !== undefined;
		const callbackEntries = edge.props.flatMap((prop) => {
			const symbolId = callbacks.get(`${edge.id}:${prop.name}`);
			// One written to hand on a received callback stands for none when none was received.
			const given =
				prop.kind === 'callback' && prop.relays
					? `marklessSsrCallbackSymbol(marklessSsrProps,${JSON.stringify([prop.relays])})&&`
					: '';
			if (symbolId) return [`${JSON.stringify(prop.name)}:${given}${JSON.stringify(symbolId)}`];
			if (prop.kind !== 'graph-reference') return [];
			if (prop.graphNodeId === 'prop:props')
				return [
					`${JSON.stringify(prop.name)}:marklessSsrCallbackSymbol(marklessSsrProps,${JSON.stringify(prop.path)})`,
				];
			if (prop.graphNodeId.startsWith('prop:'))
				return [
					`${JSON.stringify(prop.name)}:marklessSsrCallbackSymbol(marklessSsrProps,${JSON.stringify([prop.graphNodeId.slice(5), ...prop.path])})`,
				];
			return [];
		});
		if (callbackEntries.length)
			props.push(
				`${SSR_CALLBACKS_PROP_NAME}:marklessSsrCallbacks({${callbackEntries.join(',')}})`,
			);
		// The seed pass runs before the projected children exist, so it asks for the
		// same props without the projection. It keeps the callbacks map: a widget
		// root's callback-slot seed is exactly the answer that map carries.
		const seedProps = [...props];
		if (hasProjection && !edge.props.some((prop) => prop.name === PROJECTION_PROP_NAME)) {
			props.push(`${PROJECTION_PROP_NAME}:marklessSsrDataContext.projectionHtml`);
			// Static text is the one projection whose value the seed can be told: it
			// is already in the chunk, so the seed reads what the consumer wrote
			// instead of undefined.
			const staticChildren = staticProjectionChildren(
				input.renderData.chunks,
				projectionChunkId,
			);
			if (staticChildren !== undefined)
				seedProps.push(`${PROJECTION_PROP_NAME}:${JSON.stringify(staticChildren)}`);
		}
		const child = {
			hostPrefix: componentEdgeHostSegment(edge, input.semanticGraph.componentEdges),
			symbolPrefix: componentEdgeInstanceSegment(edge, input.semanticGraph.componentEdges),
			graphProps: componentEdgeGraphRoutes(
				edge,
				hasProjection,
				asyncComputedGraphNodeIds(input.semanticGraph),
				callbacks,
			),
			boundSymbols: boundSymbolsForEdge(edge, callbacks),
			// A child inside an @try arm files its @if records with that arm, so a streamed arm carries them.
			...(edge.asyncBoundaryId
				? { asyncBoundaryId: edge.asyncBoundaryId, asyncBoundaryArm: edge.asyncBoundaryArm }
				: {}),
		};
		const declaredName = edgeDeclaredComponentName(edge);
		const childSurface = declaredName
			? `marklessSsrComponentPart(${component},${JSON.stringify(declaredName)})`
			: component;
		childSurfaceArgsByEdgeId.set(
			edge.id,
			`${component},${declaredName ? JSON.stringify(declaredName) : 'undefined'}`,
		);
		// A same-module child that seeds answers at compile time; an imported one, or one that
		// places its children inside another component, is asked through the marker on its render function.
		const seedCall = edge.importSource || seedsAroundChildren(input, edge.childComponentName)
			? `await marklessSsrSeedChild(${component},${declaredName ? JSON.stringify(declaredName) : 'undefined'},marklessSsrChildProps,marklessSsrRenderContext,marklessSsrSeeds);`
			: componentSharedSeeds(input, edge.childComponentName).length > 0
				? `await ${childSurface}?.renderSsr?.(marklessSsrChildProps,{...marklessSsrRenderContext,marklessSharedSeeds:marklessSsrSeeds});`
				: '';
		const seedBlock = (lines: string, given = seedProps) => `{const marklessSsrChildProps={${given.join(',')}};${lines}}`;
		if (seedCall) seedBlockByEdgeId.set(edge.id, seedBlock(seedCall));
		const edgeOwnIds = ownIdFacts.ofEdge(edge);
		if (edgeOwnIds.length > 0)
			ownIdBlockByEdgeId.set(
				edge.id,
				seedBlock(
					`for(const [marklessSsrHandle,marklessSsrOwnId] of [${edgeOwnIds
						.map(
							([handle, from]) =>
								`[${JSON.stringify(handle)},${
									typeof from === 'string'
										? JSON.stringify(from)
										: `marklessSsrReadPublicPath(marklessSsrChildProps,${JSON.stringify(from)})`
								}]`,
						)
						.join(',')}])if(marklessSsrOwnId)${fileElementHandleSource('marklessSsrOwnId')}`,
					// Only what the ids are read from: a block that is still closed files them too, and the rest may need it open.
					edge.props
						.filter((prop) => prop.kind === 'spread' || edgeOwnIds.some(([, from]) => typeof from !== 'string' && from[0] === prop.name))
						.flatMap(propSource),
				),
			);
		// Static registration before descent: the widget root's instance token
		// is written into the seed map the parts placed inside it read, so a
		// part mints an id that names WHICH rendered widget it belongs to. A root
		// placed with no children registers on the same terms: the parts its own
		// template renders ask the same question, and nothing else answers it.
		if (
			projectionChunkId !== undefined ||
			(seedCall && (mintsElementHandleId || importedWidgetHandleFamily(edge)))
		) {
			if (projectionChunkId !== undefined) projectionChunkByEdgeId.set(edge.id, projectionChunkId);
			else instanceOnlyEdgeIds.add(edge.id);
			const surfaceArgs = childSurfaceArgsByEdgeId.get(edge.id) ?? `${component},undefined`;
			const registerInstance = `marklessSsrSeeds.set(${JSON.stringify(
				MARKLESS_WIDGET_INSTANCE_KEY,
			)},(marklessSsrRenderContext?.instancePath??'')+${
				// A widget rooted per row is one instance per row, so the token its
				// parts mint ids from names the row as well as the edge.
				rowScopedEdges.has(edge.id)
					? '(marklessSsrRowSegment(marklessSsrDataContext)??\'\')+'
					: ''
			}${JSON.stringify(child.symbolPrefix)}+marklessSsrChildrenWidgetRoot(${surfaceArgs}));`;
			// The same token filed PER family this child roots, which is what a
			// handle's minted id asks for: a nested root of another family must not
			// take over the plain key an outer family's parts still mint from. The
			// CSR seed pass files exactly these keys; the loop is empty, and so
			// costs nothing, for a projecting child that roots nothing.
			const registerFamilies = `for(const marklessSsrFamily of ${widgetRootsSource(edge.id)})marklessSsrSeeds.set(${JSON.stringify(
				MARKLESS_WIDGET_INSTANCE_KEY,
			)}+'|'+marklessSsrFamily,marklessSsrSeeds.get(${JSON.stringify(
				MARKLESS_WIDGET_INSTANCE_KEY,
			)}));`;
			// Defect 65: a projecting child that does NOT root a widget is a PART of
			// the widget it was placed in, so the parts written inside it belong to
			// that instance and it must not register a token of its own - the element
			// its projected part binds would then mint an id the reference, spelled by
			// the enclosing instance, does not spell. Which families a child roots is
			// answered where that child was compiled, so a child this module cannot
			// prove roots one asks the same marker the boundary check reads.
			if (seedCall)
				widgetInstanceLineByEdgeId.set(
					edge.id,
					(!edge.importSource &&
					widgetRootDefinitionIds(input, edge.childComponentName).length > 0
						? registerInstance
						: `if(${widgetRootsSource(edge.id)}.length)${registerInstance}`) +
						registerFamilies,
				);
		}
		// The composed child declares where ITS composition puts the children written
		// into it, so composition registers the same widget for the projection site
		// the CSR seed pass registers it for. Both sides read the same declaration.
		const placedFields = [
			...(edge.props.some((prop) => prop.kind === 'spread')
				? [
						`graphProps:marklessSpreadRoutes(${JSON.stringify(child.graphProps)},(id,path)=>marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(id),path))`,
					]
				: []),
			...(projectionChunkId === undefined
				? []
				: [
						`childrenWidgetRoot:marklessSsrChildrenWidgetRoot(${
							childSurfaceArgsByEdgeId.get(edge.id) ?? `${component},undefined`
						})`,
					]),
		];
		const childLiteral =
			placedFields.length === 0
				? JSON.stringify(child)
				: `{...${JSON.stringify(child)},${placedFields.join(',')}}`;
		// A row-scoped edge takes its row's runtime segment ahead of its own
		// prefixes, so each row composes an instance of its own. An UNKEYED row has
		// no identity to carry, so its interactive output still refuses.
		const rowScoped = rowScopedEdges.has(edge.id);
		const placement = placementSource(edge, childLiteral);
		const refusal = rowScoped
			? `if(marklessSsrRowSegment(marklessSsrDataContext)===undefined){marklessAssertPresentationalRowChild(marklessSsrChildOutput,${JSON.stringify(edge.childComponentName)});return marklessSsrChildOutput;}`
			: `if(marklessSsrDataContext.repeatItem!==undefined){marklessAssertPresentationalRowChild(marklessSsrChildOutput,${JSON.stringify(edge.childComponentName)});return marklessSsrChildOutput;}`;
		return [
			`case ${JSON.stringify(edge.id)}:{const marklessSsrPlacedChild=${placement};const marklessSsrChildProps={${props.join(',')}};const marklessSsrChildOutput=await ${childSurface}?.renderSsr?.(marklessSsrChildProps,{...${partContextSource(edge.id)},idPrefix:marklessSsrIdPrefix+marklessSsrPlacedChild.hostPrefix,instancePath:marklessSsrChildInstancePath(marklessSsrRenderContext,marklessSsrPlacedChild)${staticPropsField(input, edge)}${
					// A widget ROOT reads its own instance's seeds too: the parts placed
					// inside it wrote them before it rendered, and its consume line
					// merges them over its statics. Not the child THIS component
					// composes around its own children: that one renders inside this
					// render from props this body already computed, so it stays on the
					// instance it was composed in.
					childSeedsField(
						projectedEdgeIds.has(edge.id) ||
							rowProjectedEdgeIds.has(edge.id) ||
							instanceOnlyEdgeIds.has(edge.id) ||
							(projectionChunkId !== undefined && !childrenRootEdgeIds.includes(edge.id)),
						selectOptions,
					)
				}});if(!marklessSsrChildOutput)throw new Error('MARKLESS_SSR_DATA_CHILD_RENDER_MISSING: <${edge.childComponentName} /> has nothing to show. The file it comes from exports no component with an @{ ... } body.');${refusal}marklessSsrChildren.push({...marklessSsrPlacedChild,output:marklessSsrChildOutput,callbackProps:marklessSsrChildProps.__marklessSsrCallbacks??{}});return marklessSsrChildOutput;}`,
		];
	});
	// U-H: every part of one widget instance seeds before any part renders, so a
	// seed written by a part is what its siblings read whatever the document order.
	// T053: a placed child that ROOTS a widget of the family this root started is
	// an instance boundary — it and everything under it seed their own instance,
	// so this pass skips them. Which child roots a widget is answered where that
	// child was compiled, so the chain is asked at render time.
	const seedCaseEdges: Array<readonly [string, string | undefined]> = [
		...projectionChunkByEdgeId,
		...[...instanceOnlyEdgeIds].map((edgeId) => [edgeId, undefined] as const),
	];
	const seedCases = seedCaseEdges.flatMap(([edgeId, projectionChunkId]) => {
		const rootSurfaceArgs = childSurfaceArgsByEdgeId.get(edgeId);
		// Every link from the root's projection down to the part, the part itself
		// last: any of them rooting one of this root's families ends the walk.
		const boundaryGuard = (part: {
			readonly edgeId: string;
			readonly projectingAncestorEdgeIds: ReadonlyArray<string>;
		}): string[] => {
			if (!rootSurfaceArgs) return [];
			const chain = [...part.projectingAncestorEdgeIds, part.edgeId].map((linkEdgeId) =>
				childSurfaceArgsByEdgeId.get(linkEdgeId),
			);
			return chain.flatMap((args) =>
				args ? [`!marklessSsrWidgetBoundary(marklessSsrWidgetFamilies,${args})`] : [],
			);
		};
		const guarded = (guards: ReadonlyArray<string>, block: string) =>
			guards.length > 0 ? `if(${guards.join('&&')}){${block}}` : block;
		// A childless root renders its own body, which runs its own seed lines, so
		// this case only registers the instance and files the roster.
		const parts =
			projectionChunkId === undefined
				? []
				: projectedSeedPartsUnder(input.renderData.chunks, projectionChunkId);
		const armRefs =
			projectionChunkId === undefined
				? []
				: armScopedSeedRefsUnder(input.renderData.chunks, projectionChunkId);
		const partBlocks = (blockByEdgeId: ReadonlyMap<string, string>, everyArm = false): string[] => [
			...parts.flatMap((part) => {
				const block = blockByEdgeId.get(part.edgeId);
				return block ? [guarded(boundaryGuard(part), block)] : [];
			}),
			// T052: a part an arm holds seeds when its arm is the taken one, so the
			// widget's post-seed value is what every part renders from.
			...armRefs.flatMap((ref) => {
				const block = blockByEdgeId.get(ref.edgeId);
				const guards = ref.armGuards.flatMap((guard) => {
					const arm = branchArmSources.get(guard.branchSiteId);
					return arm?.readable ? [`(${arm.source})===${String(guard.armIndex)}`] : [];
				});
				return block && (everyArm || guards.length === ref.armGuards.length)
					? [guarded([...(everyArm ? [] : guards), ...boundaryGuard(ref)], block)]
					: [];
			}),
		];
		const rootBlock = projectionChunkId === undefined ? undefined : seedBlockByEdgeId.get(edgeId);
		const blocks = [...(rootBlock ? [rootBlock] : []), ...partBlocks(seedBlockByEdgeId)];
		const ownIdBlocks = [ownIdBlockByEdgeId.get(edgeId) ?? [], partBlocks(ownIdBlockByEdgeId, true)].flat();
		// Which element() handles this instance will have an element for, filed
		// before any part renders so an IDREF written on the FIRST part can be
		// answered. Every part the projection can reach counts, arms and rows
		// included: being told about a part that does not render leaves the IDREF
		// as it is today, being told about none drops a real relationship.
		//
		// The key names the same per-family token the mint reads, computed AFTER this
		// case registered its own instance: a handle of a nested family reached by
		// walking through that family's root is filed under THIS widget's token,
		// where the nested instance's own read never looks.
		const handleLines = [
			...new Set(
				[
					edgeId,
					...(projectionChunkId === undefined
						? []
						: projectedHandleEdgeIdsUnder(input.renderData.chunks, projectionChunkId)),
				].flatMap(
					(partEdgeId) => {
						const args = childSurfaceArgsByEdgeId.get(partEdgeId);
						return args ? [elementHandleMarkerSource(args)] : [];
					},
				),
			),
		].map(
			(source) =>
				`for(const marklessSsrHandle of ${source})${fileElementHandleSource('true')}`,
		);
		if (blocks.length === 0 && ownIdBlocks.length === 0 && handleLines.length === 0) return [];
		// Pay-per-use: the family lookup is emitted only where a projected part can
		// actually sit under another root — a widget with no nested projection
		// emits exactly the seed pass it emitted before boundaries existed.
		const needsFamilies = [...ownIdBlocks, ...blocks].some((block) => block.includes('marklessSsrWidgetBoundary'));
		// A projecting child that roots nothing is a PART: the families in scope are
		// the enclosing widget's, so the boundary check reads them too.
		const familyEdgeIds = [
			...(rootSurfaceArgs ? [edgeId] : []),
			...enclosingProjectingEdgeIds(input.renderData.chunks, edgeId).filter((ancestorEdgeId) =>
				childSurfaceArgsByEdgeId.has(ancestorEdgeId),
			),
		];
		return [
			`case ${JSON.stringify(edgeId)}:{${widgetInstanceLineByEdgeId.get(edgeId) ?? ''}${
				needsFamilies
					? `const marklessSsrWidgetFamilies=[${familyEdgeIds
							.map((familyEdgeId) => `...${widgetRootsSource(familyEdgeId)}`)
							.join(',')}];`
					: ''
			}${ownIdBlocks.join('')}${handleLines.join('')}${blocks.join('')}return marklessSsrSeeds;}`,
		];
	});
	// Every computed whose value this render puts in the state map, in emission
	// order — the only ones a served value can be read back out of.
	const derivedComputedIds: string[] = [];
	const setInBody = new Set(
		(input.semanticGraph.bodyStateChanges ?? []).flatMap((change) =>
			change.componentName === componentName ? change.graphNodeIds : [],
		),
	);
	const bindingLines = input.semanticGraph.graphBindings.flatMap((binding) => {
		// A shared() node has no render-body local to re-read: its seed value is
		// already in the state map the factory payload built.
		if (
			binding.sharedDefinitionId !== undefined ||
			!(binding.componentName === componentName || (!binding.componentName && componentName === input.renderData.root?.componentName)) ||
			(binding.kind === 'computed' && binding.async === true) ||
			// Seeded from the render props just above; its name may be a user local.
			binding.id === 'prop:props' ||
			// A synthetic computed has no render-body local; the template computed lines seed it.
			binding.id.startsWith(TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX)
		)
			return [];
		if (binding.kind === 'computed') derivedComputedIds.push(binding.id);
		if (binding.followsProps) {
			const props = binding.followsProps.map((name) => `${JSON.stringify(name)}:marklessSsrProps?.[${JSON.stringify(name)}]`);
			return [`marklessSsrRenderStateValues.set(${JSON.stringify(binding.id)},{${props.join(',')}});`];
		}
		// Resume never runs the body again, so the served cell has to hold what the body left there.
		if (binding.componentName === componentName && setInBody.has(binding.id))
			return [`marklessStateValue(marklessSsrRenderStateValues,marklessSsrPayloadState,${JSON.stringify(binding.id)},${binding.name});`];
		return [`if(typeof ${binding.name}!=='undefined')marklessSsrRenderStateValues.set(${JSON.stringify(binding.id)},${binding.name});`];
	});
	// A computed over an async value is derived by its @try boundary's runner once the value settles.
	const asyncSettledGraphNodeIds = new Set(
		input.semanticGraph.graphBindings.flatMap((binding) =>
			binding.kind === 'computed' && binding.asyncCapable === true ? [binding.id] : [],
		),
	);
	// Derived after the static seed map, so the factory's state nodes are already
	// readable when the derive runs.
	const sharedComputedSources = collectSsrSharedComputedSources(input);
	// A factory computed another one reads derives first: emitted in declaration
	// order, the reader saw the state map's `undefined` instead of the value.
	// The owner of a served computed's payload record derives it even when its own
	// markup never names it: nothing else on the page can put the value in that
	// record, and a handler's first read after a resume has nowhere else to answer
	// from.
	const servedComputedGraphNodeIds = payloadServedComputedGraphNodeIds(input, componentName);
	const servedDeriveIds = servedDeriveGraphNodeIds(input, componentName);
	const sharedComputedIds = orderComputedDerives(
		input.protocolState.computed.flatMap((computed) =>
			sharedComputedSources.has(computed.graphNodeId) &&
			!asyncSettledGraphNodeIds.has(computed.graphNodeId) &&
			(componentGraphNodeIds.has(computed.graphNodeId) ||
				servedDeriveIds.has(computed.graphNodeId))
				? [computed.graphNodeId]
				: [],
		),
		computedDependencyEdges(input),
	).ordered;
	const allSharedComputedLines = sharedComputedIds.map((graphNodeId) => {
		derivedComputedIds.push(graphNodeId);
		return `marklessSsrRenderStateValues.set(${JSON.stringify(graphNodeId)},(${sharedComputedSources.get(graphNodeId)})({read:(marklessSsrSharedId,marklessSsrSharedPath)=>marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(marklessSsrSharedId),marklessSsrSharedPath)}));`;
	});
	// A body `computed()` over the instance evaluates where it is declared, which
	// is before these lines: leaving them here derived the factory computed after
	// the local that read it and the local saw undefined.
	const hoistsSharedComputed = bodyComputedReadsSharedInstance(input, componentName);
	const sharedComputedLines = hoistsSharedComputed ? [] : allSharedComputedLines;
	const templateComputedSharedSources = collectSsrTemplateComputedSources(input);
	const templateComputedLines = input.renderData.initialValues.flatMap((initial) => {
		// Held in a const so the discriminated narrowing survives into the callback.
		const value = initial.value;
		if (
			!componentGraphNodeIds.has(initial.graphNodeId) ||
			asyncSettledGraphNodeIds.has(initial.graphNodeId) ||
			!initial.graphNodeId.startsWith(TEMPLATE_EXPRESSION_GRAPH_NODE_PREFIX) ||
			value.kind !== 'symbol-function'
		)
			return [];
		const sharedSource = templateComputedSharedSources.get(initial.graphNodeId);
		if (sharedSource) {
			derivedComputedIds.push(initial.graphNodeId);
			return [
				`marklessSsrRenderStateValues.set(${JSON.stringify(initial.graphNodeId)},(${sharedSource})({read:(marklessSsrSharedId,marklessSsrSharedPath)=>marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(marklessSsrSharedId),marklessSsrSharedPath)}));`,
			];
		}
		const symbol = input.symbolResolver.symbols.find(
			(candidate) => candidate.id === value.symbolId,
		);
		// Only authored symbol kinds carry source; the rest emit nothing.
		const source = symbol && 'source' in symbol ? symbol.source : undefined;
		if (!source) return [];
		derivedComputedIds.push(initial.graphNodeId);
		return [
			`marklessSsrRenderStateValues.set(${JSON.stringify(initial.graphNodeId)},(${definitionPlace(input, initial.graphNodeId).place?.(source) ?? source})());`,
		];
	});
	const composedRootEdgeIds = childrenRootEdgeIds.filter((edgeId) => !rowScopedEdges.has(edgeId));
	const seedForward = composedRootEdgeIds.flatMap((edgeId) => {
		const block = seedBlockByEdgeId.get(edgeId);
		return block ? [block] : [];
	});
	const composedRootSurfaceArgs = composedRootEdgeIds.flatMap((edgeId) => {
		const args = childSurfaceArgsByEdgeId.get(edgeId);
		return args ? [args] : [];
	});
	const unfoldedSeedLines = unfoldedSharedSeedLines(input);
	const seedForwardLines =
		seedForward.length === 0
			? []
			: [
					"marklessSsrRenderStateValues.set('prop:props',marklessSsrProps);",
					...unfoldedSeedLines,
					...bindingLines,
					...sharedComputedLines,
					...templateComputedLines,
					...seedForward,
				];
	// Keyed on what rendering this component PUTS ON THE PAGE, not on what this
	// file declares: a wrapper that binds no handle itself still renders an
	// imported part that binds one, and gating on local declarations reported an
	// empty roster and dropped that part's IDREF.
	// A component of this file it places renders its own imported parts as well.
	const importedChildSurfaceArgs = new Set<string>();
	const placedHere = new Set([componentName]);
	for (const name of placedHere)
		for (const edge of input.semanticGraph.componentEdges) {
			if (edge.parentComponentName !== name) continue;
			const args = edge.importSource && childSurfaceArgs(edge, referenceByName);
			if (args) importedChildSurfaceArgs.add(args);
			if (!edge.importSource) placedHere.add(edge.childComponentName);
		}
	const servedComputedIds = [...new Set(derivedComputedIds)].filter((graphNodeId) =>
		servedComputedGraphNodeIds.has(graphNodeId),
	);
	const ifDurable = servedIfDurableGraphNodeIds(input);
	const servedIfDurableIds = servedComputedIds.filter((graphNodeId) => ifDurable.has(graphNodeId));
	// A component elsewhere on the page may set what an app-wide shared computed reads.
	const servedAgainIds =
		allSharedComputedLines.length > 0 ? servedComputedIds.filter(sharedPageNodes(input)) : [];
	return {
		seedForward: seedForwardLines,
		carriedSeed: unfoldedSeedLines,
		bodySharedComputed: {
			graphNodeIds: sharedComputedIds,
			lines: allSharedComputedLines,
			readByComputed: hoistsSharedComputed,
		},
		composedRootSurfaceArgs,
		importedChildSurfaceArgs: [...importedChildSurfaceArgs],
		serveComputed:
			servedComputedIds.length === 0
				? []
				: [
						`	marklessSsrServeComputed(marklessSsrPayloadState, marklessSsrRenderStateValues, ${JSON.stringify(
							servedComputedIds,
						)}${servedIfDurableIds.length ? `, ${JSON.stringify(servedIfDurableIds)}` : ''});`,
						...(servedAgainIds.length === 0
							? []
							: [
									`	marklessSsrServeAgain(marklessSsrPayloadState, marklessSsrRenderStateValues, ${JSON.stringify(servedAgainIds)}, ${JSON.stringify(servedIfDurableIds)}, (marklessSsrRenderStateValues) => { ${allSharedComputedLines.join(' ')} });`,
								]),
					],
		render: [
		"marklessSsrRenderStateValues.set('prop:props',marklessSsrProps);",
		...bindingLines,
		...sharedComputedLines,
		...templateComputedLines,
		"const marklessSsrIdPrefix=marklessSsrRenderContext?.idPrefix??'';",
		...outerRowNameAliasLines(input, componentName, rowNames),
		...deferLine,
		`const marklessSsrReadData=(marklessResidue,marklessSsrDataContext)=>{${mintCase}${textOnlyChildrenCase(chunks)}if(marklessResidue.kind==='graph-read')return marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(marklessResidue.graphNodeId),marklessResidue.path);if(marklessResidue.kind==='repeat-item')return marklessSsrReadPublicPath(marklessSsrDataContext.repeatItem,marklessResidue.path);${localLines.join('')}switch(marklessResidue.source){${readCases.join('')}default:throw new Error('MARKLESS_SSR_DATA_RESIDUE_MISSING: '+marklessResidue.source);}};`,
		// A component placed inside a widget root renders that widget's parts from
		// its own template, and their seed pass reads this context, not the values map.
		`const marklessSsrRendered=await renderSsrData({renderData:{...marklessRenderData,root:{componentName:${JSON.stringify(componentName)},templateId:${JSON.stringify(`template:${componentName}`)}}},idPrefix:marklessSsrIdPrefix,${
			childCases.length > 0 || selectOptions ? 'sharedSeeds:marklessSsrRenderContext?.sharedSeeds,' : ''
		}${projectsElementsIntoRows(chunks, input.protocolView) ? 'projectionSegment:marklessRowProjectionSegment,' : ''}${rendersTryInRows(chunks) ? 'rowSegment:marklessSsrRowSegment,' : ''}${spreadsAttributes(input.renderData.chunks) ? 'attributeName:marklessAttributeName,' : ''}${selectOptions ? 'selectOptions:marklessSelectOptions,' : ''}read:marklessSsrReadData,selectBranchArm:(marklessSsrDataSlot,marklessSsrDataContext)=>{${localLines.join('')}switch(marklessSsrDataSlot.branchSiteId){${branchCases.join('')}default:throw new Error('MARKLESS_SSR_DATA_BRANCH_MISSING: '+marklessSsrDataSlot.branchSiteId);}},${
			repeatCases.length > 0
				? `repeatItems:(marklessSsrDataSlot,marklessSsrDataContext)=>{${localLines.join('')}switch(marklessSsrDataSlot.repeatId){${repeatCases.join('')}default:throw new Error('MARKLESS_SSR_DATA_REPEAT_MISSING: '+marklessSsrDataSlot.repeatId);}},`
				: ''
		}selectAsyncArm:async(marklessSsrDataSlot,marklessSsrDataContext)=>{${localLines.join('')}switch(marklessSsrDataSlot.boundaryId){${boundaryCases.join('')}default:throw new Error('MARKLESS_SSR_DATA_BOUNDARY_MISSING: '+marklessSsrDataSlot.boundaryId);}},${
			seedCases.length > 0
				? `seedChild:async(marklessSsrDataSlot,marklessSsrDataContext)=>{const marklessSsrSeeds=new Map(marklessSsrDataContext.sharedSeeds??[]);${localLines.join('')}switch(marklessSsrDataSlot.componentEdgeId){${seedCases.join('')}}return marklessSsrSeeds;},`
				: ''
		}renderChild:async(marklessSsrDataSlot,marklessSsrDataContext)=>{${localLines.join('')}switch(marklessSsrDataSlot.componentEdgeId){${childCases.join('')}default:throw new Error('MARKLESS_SSR_DATA_CHILD_MISSING: '+marklessSsrDataSlot.componentEdgeId);}}});${placesInSelect(input, componentName) ? 'await marklessSelectOptions.settle(marklessSsrProps);' : ''}`,
		],
	};
}

function childSeedsField(ownInstance: boolean, selectOptions: boolean): string {
	const own = 'marklessSsrDataContext.sharedSeeds';
	if (selectOptions) return `,sharedSeeds:marklessSelectSeeds(${ownInstance ? own : 'marklessSsrRenderContext?.sharedSeeds'},${own})`;
	return ownInstance ? `,sharedSeeds:${own}` : '';
}

// A <title> shows a comment as text, so the children it holds come without the ones in front of their texts.
function textOnlyChildrenCase(chunks: ReadonlyArray<SemanticMarkupChunk>): string {
	return chunks.some((chunk) =>
		chunk.slots.some(
			(slot) => slot.kind === 'text' && slot.residue.kind === 'graph-read' && slot.residue.textOnly,
		),
	)
		? `if(marklessResidue.textOnly)return String(marklessSsrReadPublicPath(marklessSsrRenderStateValues.get(marklessResidue.graphNodeId),marklessResidue.path)??'').replace(/<!--(?:t:[0-9a-z]+)?-->/g,'');`
		: '';
}
