import {
	PROTOCOL_GLOBAL_EVENT_ENTER,
	protocolGlobalEvent,
} from '@markless/serializer/protocol-global-events';
import type {
	ArmEscalationCandidate,
	PropDecidedBranch,
	CaptureSlot,
	CaptureSlotRoute,
	GeneratedSymbolModule,
	PublicRenderPlanAsyncBoundaryArms,
	PublicRenderPlanBranchArmPart,
	PublicRenderPlanBranchArms,
	LoweredElementHandleRead,
	LoweredRowItem,
	LoweredStateRead,
	LoweredStateWrite,
	LoweredWriteThrough,
	PlannedSymbol,
	ReadAfterWriteDerive,
	PlannedSymbolCrossModuleInline,
	SemanticSharedDefinition,
	RenderDataArtifact,
	RenderDataBranch,
	SemanticElementRosterCount,
	SemanticElementRosterPosition,
	SemanticGraphArtifact,
	SemanticGraphInput,
	SemanticMarkupChunk,
	SemanticMarkupSlot,
	SemanticGraphDependency,
	SemanticModuleImport,
	BuildResultCall,
	SymbolModulesArtifact,
	SymbolModulesDiagnostic,
	SymbolModulesInput,
	SymbolResolverPlan,
} from '../artifacts.ts';
import { rowsDecidedBy } from '../artifact-helpers/prop-deciders.ts';
import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
	protocolElementHandleReadId,
} from '@markless/serializer';
import { marklessAttributeValue as attributeText } from '@markless/web/dom-attribute';
import { isUpdateMomentEvent } from '@markless/web/fns/update-moment-names';
import { unaddressableElementDiagnostics } from './element-address-diagnostics.ts';
import type { SourceSpan } from '../diagnostics.ts';
import { boundarySettleRecords, type BoundarySettleRecords } from './boundary-settle-records.ts';
import {
	armChildDescent,
	armChildOwnValueRefusal,
	type ArmChildProp,
	type ArmImportedInterfaces,
} from './arm-child-content.ts';
import { asNodes, getIdentifierName, isNode, walkNode, type AnyNode } from '../ast/nodes.ts';
import { parseJavaScriptModule } from '../js-ast.ts';
import {
	asyncComputedGraphNodeIds,
	mayComeFromLoadedValue,
	browserGraphReads,
	browserReadPath,
} from '../artifact-helpers/graph-paths.ts';
import { moduleIdOf } from '../module-id.ts';
import {
	bindingOrigins,
	carryForeignFactoryScope,
	isPlatformGlobal,
	sharedDefinitionFilename,
	SHARED_COMPUTED_CROSS_MODULE_CODE,
	type BindingOrigin,
	type CarriedForeignScope,
	type ForeignScopeRefusal,
} from './foreign-scope.ts';
import { isClassInstanceValue } from './semantic-graph/collect-state.ts';
import { memberReadPath } from './semantic-graph/composite-reads.ts';
import { asyncRunnerScopeNames } from './capture-semantics.ts';
import { componentsSeedingShared, componentsWithLiveShared, componentsWithWidgets } from './semantic-graph/idle-records.ts';
import { importedEdgeComponent } from './link/component-target.ts';
import { rootIdentifierOffset } from './semantic-graph/collect-expressions.ts';
import { createSourceMemo, moduleSemantics, ownedModuleAstOrNull } from './semantic-graph/shared-ast.ts';
import { collectModuleImports, valueModuleImports } from './semantic-graph/imports.ts';
import { readsFollowedPageQuery } from './semantic-graph/page-query-reads.ts';
import {
	buildResultImports,
	buildResultReadNode,
	replaceBuildResultCalls,
} from './semantic-graph/build-results.ts';
import {
	arrayNode,
	arrowFunctionNode,
	binaryNode,
	callNode,
	computedMemberNode,
	conditionalNode,
	constDeclarationNode,
	type EmissionNode,
	type EmissionPrintInput,
	type EmissionSite,
	exportNamedDeclarationNode,
	forStatementNode,
	functionDeclarationNode,
	graphDeleteCall,
	graphMethodCall,
	graphReadCall,
	graphScalarWriteCall,
	graphUpdateCall,
	graphWriteCall,
	identifierNode,
	ifStatementNode,
	jsonValueNode,
	letDeclarationNode,
	literalNode,
	logicalNode,
	memberChainNode,
	memberNode,
	moduleImportNode,
	moduleProgramNode,
	newNode,
	objectNode,
	optionalComputedMemberNode,
	optionalMemberNode,
	parseEmissionSource,
	postfixUpdateNode,
	printEmittedModule,
	propertyNode,
	returnStatementNode,
	shorthandPropertyNode,
	spreadNode,
	stringArrayNode,
	stringKeyPropertyNode,
	unaryNode,
	withLeadingBlockComment,
	type EmittedModule,
} from './emit-codegen.ts';
import {
	exportedSharedResolvingFunctions,
	moduleScopeDeclarations,
	moduleScopeLines,
	SSR_CALLBACKS_PROP_NAME,
} from './public-render/shared.ts';
import { captureSlotFoldsToConstant, rootIdentifierName } from './symbol-resolver.ts';
import {
	armsNeedTheTestedValue,
	boundaryArmRendersInBrowserDiagnostic,
	branchArmRendersInBrowserDiagnostic,
} from './arm-renders-in-browser.ts';
import { callbackCalleeIn, captureSlotReadInContext } from './capture-analysis.ts';
import { prerenderInterfacesComplete } from './link/interfaces-complete.ts';

/**
 * The branch sites whose every arm refusal a page re-render can answer. The
 * protocol view runs ahead of this pass, so it asks the same question here
 * rather than restating the rule; a page with no flippable branch answers
 * without walking anything.
 */
export function armEscalationCandidateSiteIds(input: SymbolModulesInput): ReadonlySet<string> {
	if (!input.renderData?.branches?.length) return new Set();
	return new Set(
		renderBranchArms(
			input,
			asyncComputedGraphNodeIds(input.semanticGraph),
		).escalationCandidates.map((candidate) => candidate.branchSiteId),
	);
}

/** The `@if`s a caller's changing prop opens in the browser: their flip symbols, and the chunks their arms render. */
export function callerOpenedBranches(
	input: Pick<SymbolModulesInput, 'semanticGraph' | 'symbolResolver' | 'renderData'> & {
		readonly source?: Pick<SemanticGraphInput, 'importedModuleInterfaces' | 'routeRoot' | 'changingProps'>;
	},
): {
	readonly symbolIds: ReadonlySet<string>;
	readonly armChunks: ReadonlyArray<RenderDataArtifact['chunks'][number]>;
} {
	if (!input.source?.changingProps) return { symbolIds: new Set(), armChunks: [] };
	const opened = renderBranchArms(
		input as SymbolModulesInput,
		asyncComputedGraphNodeIds(input.semanticGraph),
	).escalationCandidates.filter((candidate) => candidate.decidedByProps);
	const sites = new Set(opened.map((candidate) => candidate.branchSiteId));
	const armChunks = new Set<RenderDataArtifact['chunks'][number]>();
	const pending = (input.renderData?.branches ?? []).flatMap((branch) =>
		sites.has(branch.branchSiteId) ? branch.armChunkIds : [],
	);
	for (const id of pending) {
		const chunk = input.renderData?.chunks.find((candidate) => candidate.id === id);
		if (!chunk || armChunks.has(chunk)) continue;
		armChunks.add(chunk);
		pending.push(...chunk.slots.flatMap(slotChunkIds));
	}
	return { symbolIds: new Set(opened.map((candidate) => candidate.symbolId)), armChunks: [...armChunks] };
}

export function emitSymbolModules(input: SymbolModulesInput): SymbolModulesArtifact {
	const moduleDeclarations = sourceModuleScopeLines(input.source);
	const liveSettledReads = valuesChangingBetweenSettles(input.semanticGraph);
	const localNamesBySymbol = rowLocalNamesBySymbol(
		input.renderData,
		input.semanticGraph,
		input.symbolResolver,
	);
	const captureSlotsBySymbol = new Map(
		input.captureAnalysis.extractedSymbols.flatMap((symbol) =>
			symbol.loaderSymbolId
				? []
				: [
						[
							symbol.symbolId,
							symbol.captureSlots.filter(captureSlotReadInContext),
						] as const,
					],
		),
	);
	// A callback prop a widget answers a slot with is invoked with the dispatched
	// arguments, exactly like a directly bound callback route — the difference is
	// only that the runtime, not the compiler, names which symbol answers.
	const slotAnsweringEdges = input.captureAnalysis.extractedSymbols.flatMap((symbol) =>
		symbol.captureSlots.flatMap((slot) =>
			slot.routes.flatMap((route) =>
				route.kind === 'callback-slot-route'
					? [{ componentName: route.rootComponentName, propName: route.rootPropName }]
					: [],
			),
		),
	);
	const boundCallbackSymbolIds = new Set([
		...input.captureAnalysis.extractedSymbols.flatMap((symbol) =>
			symbol.captureSlots.flatMap((slot) =>
				slot.routes.flatMap((route) =>
					route.kind === 'callback-route' ? [route.callbackSymbolId] : [],
				),
			),
		),
		...(slotAnsweringEdges.length === 0
			? []
			: (input.symbolResolver?.symbols ?? []).flatMap((symbol) => {
					if (symbol.kind !== 'callback-prop') return [];
					const edge = (input.semanticGraph?.componentEdges ?? []).find(
						(candidate) => candidate.id === symbol.componentEdgeId,
					);
					return slotAnsweringEdges.some(
						(answered) =>
							answered.propName === symbol.propName &&
							answered.componentName === edge?.childComponentName,
					)
						? [symbol.id]
						: [];
				})),
	]);
	const unsupportedCaptureSymbolIds = new Set(
		input.captureAnalysis.extractedSymbols.flatMap((symbol) =>
			!symbol.loaderSymbolId &&
			symbol.captureSlots.some((slot) =>
				slot.routes.some((route) => route.kind === 'unsupported-opaque'),
			)
				? [symbol.symbolId]
				: [],
		),
	);

	const asyncComputedNodeIds = asyncComputedGraphNodeIds(input.semanticGraph);
	const refreshingGraphNodeIds = new Set(
		(input.semanticGraph?.graphBindings ?? []).flatMap((binding) =>
			binding.kind === 'computed' && binding.dependencies?.length ? [binding.id] : [],
		),
	);
	const branchArms = renderBranchArms(input, asyncComputedNodeIds);
	const boundaryArmsById = renderBoundaryArms(input.renderData, asyncComputedNodeIds);
	const sourceFileName = input.source?.filename ?? 'markless-module.tsrx';
	const authoredSource = input.source?.source ?? '';
	const timerGlobals = quietTurnGlobals(input.source);
	const emittedModules: GeneratedSymbolModule[] = input.symbolResolver.symbols.flatMap(
		(symbol) => {
			if (unsupportedCaptureSymbolIds.has(symbol.id)) return [];
			if (symbol.kind === 'branch-update') {
				const arms = branchArms.armsBySite.get(symbol.branchSiteId);
				if (!arms) return [];
				return [
					{
						symbolId: symbol.id,
						kind: symbol.kind,
						exportName: symbolExportName(symbol.id),
						source: emitBranchUpdateModuleNodes({
							symbol,
							arms,
							sourceFileName,
							authoredSource,
						}).code,
					},
				];
			}
			if (symbol.kind === 'async-boundary-update') {
				const arms = boundaryArmsById.get(symbol.boundaryId);
				if (!arms) return [];
				const records = input.renderData
					? boundarySettleRecords({
							boundaryId: symbol.boundaryId,
							protocolView: input.protocolView,
							renderData: input.renderData,
							captureAnalysis: input.captureAnalysis,
							repeatPartCounts: arms.arms.map(
								(arm) => arm.filter((part) => 'repeat' in part).length,
							),
							liveSettledReads,
							refreshingGraphNodeIds,
						})
					: null;
				return [
					{
						symbolId: symbol.id,
						kind: symbol.kind,
						exportName: symbolExportName(symbol.id),
						source: emitAsyncBoundaryUpdateModuleNodes({
							symbol,
							arms,
							...(records ? { records } : {}),
							sourceFileName,
							authoredSource,
						}).code,
					},
				];
			}
			return emitSymbolModule(
				symbol,
				localNamesBySymbol.get(symbol.id) ?? emptyLocalNames,
				captureSlotsBySymbol.get(symbol.id) ?? [],
				boundCallbackSymbolIds.has(symbol.id),
				moduleDeclarations,
				input.semanticGraph?.moduleImports ?? [],
				input.semanticGraph,
				input.renderData,
				input.omitAuthoredSource === true,
				sourceFileName,
				timerGlobals,
			);
		},
	);

	const foreignScope = foreignFactoryScopeCarry(input, emittedModules, captureSlotsBySymbol);
	const modules = foreignScope.modules;
	const refusedRowItemNames = readOnlyRowWriteNames(input.semanticGraph);
	const escalated = acceptedEscalations(input, branchArms.escalationCandidates, modules);

	return {
		passId: 'symbol-modules',
		modules,
		...(branchArms.escalationCandidates.length > 0
			? { armEscalationCandidates: branchArms.escalationCandidates }
			: {}),
		...(branchArms.propDecided.length > 0
			? {
					propDecidedBranches: branchArms.propDecided.map((branch) =>
						branch.browserRender === 'linked' && !escalated.has(branch.symbolId)
							? { ...branch, browserRender: 'available' as const }
							: branch,
					),
				}
			: {}),
		diagnostics: [
			...input.captureAnalysis.diagnostics,
			...withoutAcceptedArmRefusals(branchArms.diagnostics, escalated),
			...unaddressableElementDiagnostics(input),
			...foreignScope.diagnostics,
			...divergentModuleInstanceCarries(modules).map(divergentModuleInstanceDiagnostic),
			...sharedResolvingExportedFunctions(input.source).map(
				sharedInstanceExportedFunctionDiagnostic,
			),
			...unresolvedGraphReferences(
				modules,
				input.symbolResolver.symbols,
				graphBindingLocalNames(input.semanticGraph),
				sharedInstanceLocalNames(input.semanticGraph),
				localNamesBySymbol,
				sourceModuleScopeDeclaredNames(input.source),
				new Set(
					(input.semanticGraph?.moduleImports ?? []).map(
						(moduleImport) => moduleImport.localName,
					),
				),
				elementHandleLocalNames(input.semanticGraph),
				input.semanticGraph,
			)
				.filter(
					(reference) =>
						!(reference.rowLocal === true && refusedRowItemNames.has(reference.name)) &&
						!(
							reference.crossModuleInline &&
							foreignScope.methodScopeNames.get(reference.symbolId)?.has(reference.name)
						),
				)
				.map(unresolvedGraphReferenceDiagnostic),
		],
	};
}

// State lowering already refused these writes by name, so the free row item they leave is not reported twice.
function readOnlyRowWriteNames(graph: SemanticGraphArtifact | undefined): ReadonlySet<string> {
	const names = new Set<string>();
	for (const write of graph?.stateWrites ?? []) {
		const repeat = write.rowRepeatId
			? graph?.keyedRepeats.find((candidate) => candidate.id === write.rowRepeatId)
			: undefined;
		const binding = repeat?.collectionGraphNodeId
			? graph?.graphBindings.find(
					(candidate) => candidate.id === repeat.collectionGraphNodeId,
				)
			: undefined;
		if (repeat && binding && !binding.writable) names.add(repeat.itemName);
	}
	return names;
}

// ---------------------------------------------------------------------------
// A factory computed's expression, copied into a module of another file.
//
// A shared() computed has no instance in a symbol module to ask, so the browser
// re-derives it from a copy of the factory's expression — and from another file
// that copy arrives without the scope it was written in. The served module
// already carries that scope off the definition record; this carries the same
// one into the client module and refuses what it cannot. A sibling cell needs
// nothing here: the lowering turns `other` into a graph read, and the sibling's
// own derive module gets this carry in its own right.

function foreignFactoryScopeCarry(
	input: SymbolModulesInput,
	modules: ReadonlyArray<GeneratedSymbolModule>,
	captureSlotsBySymbol: ReadonlyMap<string, ReadonlyArray<CaptureSlot>>,
): {
	readonly modules: ReadonlyArray<GeneratedSymbolModule>;
	readonly diagnostics: ReadonlyArray<SymbolModulesDiagnostic>;
	/** Per handler symbol, the names the carry answered for: carried, already bound alike, or refused. */
	readonly methodScopeNames: ReadonlyMap<string, ReadonlySet<string>>;
} {
	const source = input.source;
	const semanticGraph = input.semanticGraph;
	const definitions = semanticGraph?.sharedDefinitions ?? [];
	const methodScopeNames = new Map<string, ReadonlySet<string>>();
	if (!source || !semanticGraph || definitions.length === 0)
		return { modules, diagnostics: [], methodScopeNames };

	const symbolsById = new Map(input.symbolResolver.symbols.map((symbol) => [symbol.id, symbol]));
	const diagnostics: SymbolModulesDiagnostic[] = [];

	const carried = modules.map((module) => {
		const symbol = symbolsById.get(module.symbolId);
		const mark = crossModuleInlineOf(symbol);
		if (mark) {
			const handlerOrigins = bindingOrigins({
				moduleId: moduleIdOf(source),
				declarations: consumerModuleScopeDeclarations(source),
				imports: emittedModuleImports(module, symbol),
			});
			const carry = carryAdoptedMethodScope(module, mark, definitions, handlerOrigins, moduleIdOf(source));
			methodScopeNames.set(module.symbolId, carry.names);
			for (const refusal of carry.scope.refusals)
				diagnostics.push(foreignMethodScopeDiagnostic(refusal, module, mark, definitions));
			return carry.scope.importLines.length === 0 && carry.scope.declarations.length === 0
				? module
				: {
						...module,
						source: [...carry.scope.importLines, ...carry.scope.declarations, '', module.source].join('\n'),
					};
		}
		if (
			symbol?.kind !== 'sync-computed-derive' &&
			symbol?.kind !== 'state-initializer' &&
			symbol?.kind !== 'async-computed-runner'
		)
			return module;
		const definedIn = sharedDefinitionFilename(symbol.graphNodeId);
		if (definedIn === null || definedIn === moduleIdOf(source)) return module;

		const freeNames =
			symbol.kind === 'sync-computed-derive'
				? unboundForeignBodyNames(symbol, captureSlotsBySymbol.get(symbol.id) ?? [])
				: symbol.kind === 'async-computed-runner'
					? asyncRunnerScopeNames(symbol)
					: undefined;
		if (freeNames?.size === 0) return module;

		const copyOrigins = bindingOrigins({
			moduleId: moduleIdOf(source),
			declarations: consumerModuleScopeDeclarations(source),
			imports: emittedModuleImports(module, symbol),
		});
		const scope = carryForeignFactoryScope({
			bodies: [
				{
					graphNodeId: symbol.graphNodeId,
					name: symbol.name,
					source: symbol.source,
					definedIn,
					...(freeNames ? { freeNames } : {}),
				},
			],
			sharedDefinitions: definitions,
			consumerOrigins: copyOrigins,
			consumerModuleId: moduleIdOf(source),
		});
		for (const refusal of scope.refusals)
			diagnostics.push(foreignFactoryScopeDiagnostic(refusal, module));
		if (scope.importLines.length === 0 && scope.declarations.length === 0) return module;

		return {
			...module,
			source: [...scope.importLines, ...scope.declarations, '', module.source].join('\n'),
		};
	});

	return { modules: carried, diagnostics, methodScopeNames };
}

// Only the imports a module emits bind a name in it, and emitters add file imports the symbol's own list lacks.
function emittedModuleImports(
	module: GeneratedSymbolModule,
	symbol: PlannedSymbol | undefined,
): ReadonlyArray<SemanticModuleImport> {
	const ast = printedModuleAst(module);
	if (ast) return collectModuleImports(asNodes(ast.body), new Set());
	return symbol && 'moduleImports' in symbol ? (symbol.moduleImports ?? []) : [];
}

/**
 * A handler that inlined a method body from another file still names that file's
 * imports and module-scope declarations. Each one the handler module leaves free,
 * or binds from this file under the same local name, is asked of the definition's
 * own carried scope: carried in, kept when this file binds the same thing, refused
 * when this file binds something else.
 */
function carryAdoptedMethodScope(
	module: GeneratedSymbolModule,
	mark: PlannedSymbolCrossModuleInline,
	definitions: ReadonlyArray<SemanticSharedDefinition>,
	origins: ReadonlyMap<string, BindingOrigin>,
	consumerModuleId: string,
): { readonly scope: CarriedForeignScope; readonly names: ReadonlySet<string> } {
	const unbound = [...freeIdentifierNames(module), ...mark.capturedImportNames];
	const platformGlobal = (name: string) => isPlatformGlobal(name) || CROSS_MODULE_KNOWN_GLOBALS.has(name);
	const names = new Set<string>();
	const bodies = mark.adopted.flatMap(({ definitionId, freeNames: read }) => {
		const definition = definitions.find((item) => item.id === definitionId);
		const definedIn = sharedDefinitionFilename(`${definitionId}/`);
		if (!definition || definedIn === null) return [];
		const bound = new Set([
			...(definition.factoryModuleImports ?? []).map((moduleImport) => moduleImport.localName),
			...(definition.factoryModuleScope ?? []).flatMap((declaration) => declaration.names),
		]);
		// A body the analysis read names its own reads; a global-looking name it reads and its file binds is that binding.
		const freeNames = new Set(
			unbound.filter(
				(name) => bound.has(name) && (read === undefined ? !platformGlobal(name) : read.includes(name)),
			),
		);
		if (freeNames.size === 0) return [];
		for (const name of freeNames) names.add(name);
		return [
			{
				graphNodeId: `${definitionId}/`,
				name: mark.methods.join(', '),
				source: '',
				definedIn,
				freeNames,
			},
		];
	});
	return {
		scope: carryForeignFactoryScope({
			bodies,
			// A stateful declaration copied into each handler module would be one value per handler, so it stays behind and is refused.
			sharedDefinitions: definitions.map((definition) =>
				definition.factoryModuleScope?.some((declaration) => declaration.stateful)
					? {
							...definition,
							factoryModuleScope: definition.factoryModuleScope.filter(
								(declaration) => !declaration.stateful,
							),
						}
					: definition,
			),
			consumerOrigins: origins,
			consumerModuleId,
		}),
		names,
	};
}

function foreignMethodScopeDiagnostic(
	refusal: ForeignScopeRefusal,
	module: GeneratedSymbolModule,
	mark: PlannedSymbolCrossModuleInline,
	definitions: ReadonlyArray<SemanticSharedDefinition>,
): SymbolModulesDiagnostic {
	const { body, name, held } = refusal;
	const methods = mark.methods.map((method) => `\`${method}()\``).join(', ');
	const stateful = definitions.some((definition) =>
		definition.factoryModuleScope?.some(
			(declaration) => declaration.stateful && declaration.names.includes(name),
		),
	);
	const reason = held
		? `This file already binds it as ${held.text}, and one module cannot hold both.`
		: stateful
			? `It is a module value that can change, and a copy per handler would give each its own.`
			: `Nothing at module scope there supplies it.`;
	const advice = stateful
		? `Move "${name}" out of ${body.definedIn} into a module of its own, and import it there.`
		: `Rename this file's "${name}", or import it under another name.`;
	return methodCarryRefusal({ symbolId: module.symbolId, methods, files: body.definedIn, name, reason, advice });
}

function methodCarryRefusal(input: {
	readonly symbolId: string;
	readonly methods: string;
	readonly files: string;
	readonly name: string;
	readonly reason: string;
	readonly advice: string;
}): SymbolModulesDiagnostic {
	const { symbolId, methods, files, name, reason, advice } = input;
	return {
		code: SHARED_METHOD_CROSS_MODULE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `A shared() method's "${name}" cannot be carried into this file (${methods})`,
		message: `The handler module for ${symbolId} copies ${methods} from ${files}, whose body uses "${name}". ${reason}`,
		why: "A copied method body brings the imports and module-scope constants of its file with it, but not a name this file binds differently, a name declared inside the shared() callback, or a value that would split into one per handler.",
		suggestions: [{ message: advice }],
		docsUrl: `https://markless.dev/errors/${SHARED_METHOD_CROSS_MODULE_CODE}`,
	};
}

/**
 * The names the copied expression still needs from a module scope, read off the
 * derive module emitted with this file's own carries suppressed: those carries
 * are matched to the copy by name alone, so with them in place a consumer
 * binding that happens to share a name hides the gap and the capture both.
 */
function unboundForeignBodyNames(
	symbol: Extract<PlannedSymbol, { readonly kind: 'sync-computed-derive' }>,
	captureSlots: ReadonlyArray<CaptureSlot>,
): ReadonlySet<string> {
	const bare: GeneratedSymbolModule = {
		symbolId: symbol.id,
		kind: symbol.kind,
		exportName: symbolExportName(symbol.id),
		source: emitSyncComputedDeriveModule(
			{ ...symbol, moduleImports: [] },
			captureSlots,
			true,
			[],
			[],
		),
	};
	return new Set([...freeIdentifierNames(bare)].filter((name) => !isPlatformGlobal(name)));
}

function consumerModuleScopeDeclarations(source: NonNullable<SymbolModulesInput['source']>) {
	try {
		return moduleScopeDeclarations(source.source, source.filename);
	} catch {
		// An authored file that will not parse is a different defect; claim nothing.
		return [];
	}
}

function foreignFactoryScopeDiagnostic(
	refusal: ForeignScopeRefusal,
	module: GeneratedSymbolModule,
): SymbolModulesDiagnostic {
	const { body, name, held } = refusal;
	return {
		code: SHARED_COMPUTED_CROSS_MODULE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `A shared() computed cannot be re-derived from another module yet ("${body.name}")`,
		message: held
			? `The browser re-derives "${body.name}" by fetching a module built from a copy of its expression in ${body.definedIn} (${module.symbolId}). The copied expression names "${name}", which ${body.definedIn} means as its own, and THIS file already binds "${name}" as ${held.text}; one module scope cannot hold both, and matched against it by name alone the browser would re-derive the value from this module's "${name}" rather than the one ${body.definedIn} means.`
			: `The browser re-derives "${body.name}" by fetching a module built from a copy of its expression in ${body.definedIn} (${module.symbolId}). The copied expression names "${name}", and nothing in that module binds it, so the first re-derive in the browser would throw a ReferenceError.`,
		why: "A shared() factory has no instance inside a symbol module to ask for a computed value, so the browser re-derives the value from a copy of the factory's own expression. Copying text moves the statements but not the scope they were written in. The imports and module-scope constants the expression names travel with the definition and are emitted beside the copy, but a name the reading file already binds from somewhere else cannot be: the emitted module would bind it twice, and matching by name alone would re-derive the value from this file's value instead. The server renders the first paint correctly either way, so the failure would first appear on a refresh or a client write.",
		suggestions: [
			held
				? {
						message: `Rename this module's "${name}", or import it under another local name, so the one ${body.definedIn} means can be carried in beside the copy.`,
					}
				: {
						message: `Write "${body.name}" so it needs nothing from ${body.definedIn}'s module scope - out of the factory's own state and platform globals only - and it copies into any module unchanged.`,
					},
			{
				message: `Or read "${body.name}" from a part that ${body.definedIn} publishes and compose that part here. Inside its own module the same expression copies back into the scope it was written in.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SHARED_COMPUTED_CROSS_MODULE_CODE}`,
	};
}

// ---------------------------------------------------------------------------
// One authored instance, one instance per handler module.
//
// A handler symbol module is fetched and evaluated on its own, so a same-file
// module-scope declaration the handler still names is copied into every handler
// module that names it. With one handler that is exactly the intent — the
// instance is built browser-side, inside the module that uses it. With two it
// stops being one instance: each module runs its own `new`, and whatever the
// methods accumulate diverges with nothing to say so.
//
// The carry is read back off the modules that were actually emitted rather than
// recorded during emission, so what this reports is what shipped. The fact and
// the refusal are deliberately separate: `divergentModuleInstanceCarries` is the
// measurement, `divergentModuleInstanceDiagnostic` is the current policy on it.
// Relaxing refusal to recording is swapping the second, not rewriting the first.
// ---------------------------------------------------------------------------

// This pass owns the code; readers import it rather than restating the string.
export const MODULE_INSTANCE_DIVERGENT_HANDLERS_CODE =
	'MARKLESS_MODULE_INSTANCE_DIVERGENT_HANDLERS' as const;

type DivergentModuleInstance = {
	readonly name: string;
	readonly symbolIds: ReadonlyArray<string>;
};

function divergentModuleInstanceCarries(
	modules: ReadonlyArray<GeneratedSymbolModule>,
): ReadonlyArray<DivergentModuleInstance> {
	const symbolIdsByName = new Map<string, string[]>();
	for (const emitted of modules) {
		if (emitted.kind !== 'event-handler' && emitted.kind !== 'callback-prop') continue;
		for (const name of moduleScopeInstanceNames(emitted)) {
			const seen = symbolIdsByName.get(name);
			if (seen) seen.push(emitted.symbolId);
			else symbolIdsByName.set(name, [emitted.symbolId]);
		}
	}

	return [...symbolIdsByName]
		.filter(([, symbolIds]) => symbolIds.length > 1)
		.map(([name, symbolIds]) => ({ name, symbolIds }));
}

/**
 * The tree of a module this pass just printed, read as JavaScript and shared by
 * every reader of that module. A module that carries TypeScript — a shared()
 * method inlined into it keeps the author's annotations — is rejected here and
 * gets `null`; the reader that needs it then reparses as TypeScript.
 */
function printedModuleAst(emitted: GeneratedSymbolModule): AnyNode | null {
	return ownedModuleAstOrNull(emitted, emitted.source, 'generated.js');
}

const moduleScopeInstanceNamesMemo = createSourceMemo<ReadonlyArray<string>>(2048);

/** Module-scope bindings this emitted module initializes with a class instance. */
function moduleScopeInstanceNames(emitted: GeneratedSymbolModule): ReadonlyArray<string> {
	return moduleScopeInstanceNamesMemo('', emitted.source, () =>
		collectModuleScopeInstanceNames(emitted),
	);
}

function collectModuleScopeInstanceNames(emitted: GeneratedSymbolModule): ReadonlyArray<string> {
	// A module the compiler just printed and cannot reparse is a different
	// defect; it is not evidence that this one is absent, so claim nothing.
	const ast = printedModuleAst(emitted);
	if (!ast) return [];

	return asNodes(ast.body).flatMap((statement) => {
		if (statement.type !== 'VariableDeclaration') return [];
		return asNodes(statement.declarations).flatMap((declarator) => {
			const init = declarator.init;
			if (!isNode(init) || !isClassInstanceValue(init)) return [];
			const id = declarator.id;
			return isNode(id) && id.type === 'Identifier' && typeof id.name === 'string'
				? [id.name]
				: [];
		});
	});
}

function divergentModuleInstanceDiagnostic(
	carry: DivergentModuleInstance,
): SymbolModulesDiagnostic {
	return {
		code: MODULE_INSTANCE_DIVERGENT_HANDLERS_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: 'This module-scope instance would become one instance per handler',
		message: `Module-scope instance "${carry.name}" is carried into ${carry.symbolIds.length} handler modules (${carry.symbolIds.join(', ')}). Each of those modules runs its own constructor, so they hold ${carry.symbolIds.length} separate instances and anything one of them records is invisible to the others.`,
		why: 'Every handler symbol module is loaded on its own when its handler first fires, so a declaration in the authoring file has to be copied into each one that names it. One handler gets the intended browser-side instance. Two or more get a copy each, and nothing at runtime reveals that they have drifted apart.',
		suggestions: [
			{
				message: `Move "${carry.name}" and its class into their own module and import it. An import resolves to one module instance that every handler module shares, so the handlers agree.`,
			},
			{
				message: `Or hold the data in shared() or state() instead, so the graph owns it and the payload carries it. Use this when the value has to survive resume or be read during the server render; the imported-module route keeps it browser-only.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${MODULE_INSTANCE_DIVERGENT_HANDLERS_CODE}`,
	};
}

// ---------------------------------------------------------------------------
// A graph binding that survived lowering as a bare name.
//
// Every emitter in this pass reaches state through `context.graph.read`, and the
// name the author wrote for the binding — `s` in `s.n = s.text.slice(0, 3).length`
// — exists only inside the component. A symbol module is its own module: nothing
// declares `s` there, so a module that still names it throws `ReferenceError` the
// first time its handler fires. Nothing before this point notices, because the
// value bands are written to decline a shape they cannot lower and let the
// authored text through as-is.
//
// The check is a read-back over the modules that were actually emitted, in the
// same shape as `divergentModuleInstanceCarries` above and for the same reason:
// what it reports is what shipped, not what some band intended. It flags only
// names that are graph bindings in this file, so a global the author legitimately
// calls is never mistaken for one — and it goes quiet on its own the day a band
// learns to lower the shape, because then the name is no longer in the module.
// ---------------------------------------------------------------------------

// This pass owns the code; readers import it rather than restating the string.
export const SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE =
	'MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE' as const;

type UnresolvedGraphReference = {
	readonly symbolId: string;
	readonly kind: PlannedSymbol['kind'];
	/** The authored binding name the emitted module still refers to. */
	readonly name: string;
	/** The authored expression that carried it, when the symbol records one. */
	readonly expression?: string;
	/**
	 * Whether the name is a shared() instance rather than a state cell.
	 *
	 * The two fail for different reasons and take different advice: a state read
	 * is lowered once it stands on its own line, while a shared instance never
	 * exists in the handler module at all, so hoisting a member of it into a local
	 * — which is what the state advice asks for — moves the same crash one line up.
	 */
	readonly sharedInstance?: boolean;
	/** Whether the name is an element() handle, which a handler reaches through the handle registry. */
	readonly elementHandle?: boolean;
	/**
	 * Whether the name is a `@for` row local rather than a component binding.
	 *
	 * The row's item never lives in the graph — the repeat runtime hands it to the
	 * module as `context.locals` — so the state advice does not apply: hoisting it
	 * into a local reads the same missing name. What failed is the position, which
	 * is what the advice has to name.
	 */
	readonly rowLocal?: boolean;
	/**
	 * Whether a module-scope declaration in the same authored file binds the name.
	 *
	 * An emitted module is fetched and evaluated on its own, so a same-file
	 * `const`, `function`, or `class` it names has to be copied into it. Every
	 * emitter that can reach such a name performs that carry; a name that arrives
	 * here means one of them did not, and the module would throw a ReferenceError
	 * on its first run in the browser. The server never sees it — SSR renders
	 * from the authored module, where the declaration is in scope — so without
	 * this check the gap ships silently and crashes only client-side.
	 */
	readonly moduleDeclaration?: boolean;
	/**
	 * Whether an import in the same authored file binds the name.
	 *
	 * Same failure as `moduleDeclaration` and same blind spot — SSR evaluates the
	 * authored module and stays green — but the repair is an import statement in
	 * the emitted module rather than a copied declaration, so it takes its own
	 * advice.
	 */
	readonly moduleImport?: boolean;
	/** Whether the name is a plain local of a `shared()` factory in this file. */
	readonly factoryLocal?: boolean;
	/**
	 * The cross-module shared() method splice this name came out of.
	 *
	 * The three flags above are allowlist hits: the name is one this module
	 * declares, so the guard can recognise it. A foreign body brings names this
	 * module never declares, which is why the allowlist cannot see them at all —
	 * so for a symbol carrying the mark the guard reports every free name the
	 * emitted module does not bind, plus every import of this module the splice
	 * captured by name.
	 */
	readonly crossModuleInline?: PlannedSymbolCrossModuleInline & {
		/** Whether this name is a captured import rather than an unbound free name. */
		readonly captured: boolean;
	};
};

// This pass owns the code; readers import it rather than restating the string.
export const SHARED_METHOD_CROSS_MODULE_CODE = 'MARKLESS_SHARED_METHOD_CROSS_MODULE' as const;

/**
 * Names a symbol module may refer to without this module binding them.
 *
 * Only used for symbols carrying a cross-module inline mark, where the guard
 * reports every OTHER free name. Over-listing here can only make that report
 * quieter, so this stays to platform names an authored handler really does call.
 */
const CROSS_MODULE_KNOWN_GLOBALS: ReadonlySet<string> = new Set([
	'Array',
	'Boolean',
	'Date',
	'Error',
	'Infinity',
	'Intl',
	'JSON',
	'Map',
	'Math',
	'NaN',
	'Number',
	'Object',
	'Promise',
	'RegExp',
	'Set',
	'String',
	'Symbol',
	'WeakMap',
	'WeakSet',
	'clearInterval',
	'clearTimeout',
	'console',
	'document',
	'fetch',
	'globalThis',
	'isNaN',
	'localStorage',
	'navigator',
	'parseFloat',
	'parseInt',
	'queueMicrotask',
	'requestAnimationFrame',
	'sessionStorage',
	'setInterval',
	'setTimeout',
	'structuredClone',
	'undefined',
	'window',
]);

/** Names that denote graph state in the authored file, as the author spelled them. */
function graphBindingLocalNames(
	semanticGraph: SymbolModulesInput['semanticGraph'],
): ReadonlySet<string> {
	if (!semanticGraph) return new Set();

	return new Set([
		// A prop binding is not included: props lower through their own path, and
		// `props`/`open` style names collide with globals often enough that a
		// fail-closed error on one would be worse than the gap it closes.
		...semanticGraph.graphBindings.flatMap((binding) =>
			binding.kind === 'prop' ? [] : [binding.name],
		),
		...sharedInstanceLocalNames(semanticGraph),
	]);
}

function elementHandleLocalNames(
	semanticGraph: SymbolModulesInput['semanticGraph'],
): ReadonlySet<string> {
	return new Set(
		(semanticGraph?.graphBindings ?? []).flatMap((binding) =>
			binding.kind === 'element' ? [binding.name] : [],
		),
	);
}

/** The local names shared() instances are bound to in this file. */
function sharedInstanceLocalNames(
	semanticGraph: SymbolModulesInput['semanticGraph'],
): ReadonlySet<string> {
	return new Set((semanticGraph?.sharedInstances ?? []).map((instance) => instance.localName));
}

/**
 * The callee text of every callback slot a shared() factory in this module
 * dispatches through and no component in this module fills.
 *
 * A filled slot is minted as a capture slot and lowered into a routed invoke. An
 * unfilled one is minted nowhere, so without this set the authored callee — a
 * name that only exists inside the shared() factory, never in the handler module
 * the method is inlined into — is printed verbatim and throws a ReferenceError
 * the first time the gesture dispatches. The call folds to `undefined` instead,
 * which is what `f?.()` means when nothing answers f, and what an absent
 * optional callback prop already folds to on a slot that IS filled.
 */
function unfilledCallbackSlotSources(
	semanticGraph: SymbolModulesInput['semanticGraph'],
	symbol: PlannedSymbol,
): ReadonlySet<string> {
	const invocations = semanticGraph?.sharedCallbackInvocations ?? [];
	if (invocations.length === 0) return new Set();

	const bindings = semanticGraph?.sharedCallbackBindings ?? [];
	return new Set(
		invocations.flatMap((invocation) =>
			bindings.some(
				(binding) =>
					binding.definitionId === invocation.definitionId &&
					binding.slotName === invocation.slotName,
			)
				? []
				: [callbackCalleeIn(symbol, invocation)],
		),
	);
}

/**
 * The names an emitted module refers to but nothing in it binds, filtered to the
 * ones that mean the compiler dropped something on the floor.
 *
 * A graph binding is one such name. A `@for` row local is the other: the repeat
 * runtime supplies the row's item through `context.locals`, so a row local that
 * survives as a free identifier is a position `localReadNode` could not express —
 * an assignment target, a callee — and the module would reference nothing at
 * runtime. Both fail the build rather than ship.
 */
function unresolvedGraphReferences(
	modules: ReadonlyArray<GeneratedSymbolModule>,
	symbols: ReadonlyArray<PlannedSymbol>,
	graphNames: ReadonlySet<string>,
	sharedInstanceNames: ReadonlySet<string>,
	localNamesBySymbol: ReadonlyMap<string, ReadonlySet<string>>,
	moduleDeclaredNames: ReadonlySet<string>,
	moduleImportNames: ReadonlySet<string> = new Set(),
	elementHandleNames: ReadonlySet<string> = new Set(),
	semanticGraph?: SymbolModulesInput['semanticGraph'],
): ReadonlyArray<UnresolvedGraphReference> {
	const functionLocals = new Set(
		(semanticGraph?.localBindings ?? []).flatMap((binding) => (binding.componentName ? [] : [binding.name])),
	);
	const aliasNames = new Set((semanticGraph?.aliases ?? []).map((alias) => alias.name));
	const anyCrossModuleInline = symbols.some(
		(symbol) => crossModuleInlineOf(symbol) !== undefined,
	);
	if (
		graphNames.size === 0 &&
		localNamesBySymbol.size === 0 &&
		moduleDeclaredNames.size === 0 &&
		moduleImportNames.size === 0 &&
		!anyCrossModuleInline
	) {
		return [];
	}

	return modules.flatMap((emitted) => {
		const free = freeIdentifierNames(emitted);
		const symbol = symbols.find((candidate) => candidate.id === emitted.symbolId);
		const localNames = localNamesBySymbol.get(emitted.symbolId) ?? emptyLocalNames;

		const allowlisted = [...free]
			.filter(
				(name) =>
					graphNames.has(name) ||
					localNames.has(name) ||
					moduleDeclaredNames.has(name) ||
					moduleImportNames.has(name),
			)
			.sort()
			.map((name) => ({
				symbolId: emitted.symbolId,
				kind: emitted.kind,
				name,
				...(unresolvedGraphExpression(symbol, name)
					? { expression: unresolvedGraphExpression(symbol, name) }
					: {}),
				...(sharedInstanceNames.has(name) ? { sharedInstance: true } : {}),
				...(elementHandleNames.has(name) ? { elementHandle: true } : {}),
				// The row local wins the description when a name is both: inside the
				// row it is the row's item, which is the same precedence the lowering
				// applies.
				...(localNames.has(name) ? { rowLocal: true } : {}),
				// Lowest precedence of the three: a name the graph or a row already
				// explains is explained better by them. This claims only the names
				// none of the others do — the ones an emitter should have carried.
				...(moduleDeclaredNames.has(name) && !graphNames.has(name) && !localNames.has(name)
					? { moduleDeclaration: true }
					: {}),
				// Lowest of all: an import is only the explanation when nothing this
				// file declares is.
				...(moduleImportNames.has(name) &&
				!moduleDeclaredNames.has(name) &&
				!graphNames.has(name) &&
				!localNames.has(name)
					? { moduleImport: true }
					: {}),
			}));

		// A module binding of the same name, or a local of the handler a method is copied into, hides the gap: the copy would read that one instead.
		const factoryLocals = factoryLocalsOf(symbol, semanticGraph).filter(
			(name) =>
				!functionLocals.has(name) &&
				!graphNames.has(name) &&
				!aliasNames.has(name) &&
				!sharedInstanceNames.has(name) &&
				(free.has(name) ||
					moduleDeclaredNames.has(name) ||
					moduleImportNames.has(name) ||
					copiesSharedMethods(symbol)),
		);
		if (factoryLocals.length > 0)
			return [
				...allowlisted.filter(({ name }) => !factoryLocals.includes(name)),
				...factoryLocals.map((name) => ({
					symbolId: emitted.symbolId,
					kind: emitted.kind,
					name,
					factoryLocal: true,
				})),
			];

		// The inversion. For an ordinary symbol the allowlist above is the whole
		// report, because every name the compiler could have dropped is a name this
		// module declares. A symbol that adopted a body from another file breaks
		// that assumption: the body's own free names belong to a scope this module
		// does not have, so the allowlist is empty exactly where the module is
		// broken. Here the test runs the other way — everything the emitted module
		// leaves unbound is reported unless a platform global explains it.
		const crossModuleInline = crossModuleInlineOf(symbol);
		if (!crossModuleInline) return allowlisted;

		const reported = new Set(allowlisted.map((item) => item.name));
		// Names the handler's own code or the compiler's emission introduced are not the copied bodies' to answer for.
		const bodyNames = crossModuleInline.adopted.every((entry) => entry.freeNames)
			? new Set(crossModuleInline.adopted.flatMap((entry) => entry.freeNames!))
			: undefined;
		const bodyGlobals = new Set(crossModuleInline.adopted.flatMap((entry) => entry.globalNames ?? []));
		const mark = (name: string, captured: boolean) => ({
			symbolId: emitted.symbolId,
			kind: emitted.kind,
			name,
			...(unresolvedGraphExpression(symbol, name)
				? { expression: unresolvedGraphExpression(symbol, name) }
				: {}),
			crossModuleInline: { ...crossModuleInline, captured },
		});

		return [
			...allowlisted,
			...[...free]
				.filter(
					(name) =>
						!reported.has(name) &&
						!CROSS_MODULE_KNOWN_GLOBALS.has(name) &&
						!bodyGlobals.has(name) &&
						(bodyNames === undefined || bodyNames.has(name)),
				)
				.sort()
				.map((name) => mark(name, false)),
			// A captured import is BOUND in the emitted module, so it is never free:
			// the import statement this module carried is exactly what hides it. It
			// is reported from the mark instead, which recorded the same match the
			// carry made.
			...crossModuleInline.capturedImportNames
				.filter((name) => !reported.has(name))
				.sort()
				.map((name) => mark(name, true)),
		];
	});
}

function copiesSharedMethods(symbol: PlannedSymbol | undefined): boolean {
	return symbol?.kind === 'event-handler' || symbol?.kind === 'callback-prop' || symbol?.kind === 'behavior';
}

/** The factory locals a symbol's `shared()` code reads: a method copied into a handler, or a computed or start value of the factory. */
function factoryLocalsOf(
	symbol: PlannedSymbol | undefined,
	semanticGraph: SymbolModulesInput['semanticGraph'],
): ReadonlyArray<string> {
	if (symbol?.kind === 'event-handler' || symbol?.kind === 'callback-prop')
		return symbol.inlinedFactoryLocals ?? [];
	if (symbol?.kind === 'behavior') return symbol.graphAccess?.inlinedFactoryLocals ?? [];
	if (
		symbol?.kind !== 'sync-computed-derive' &&
		symbol?.kind !== 'async-computed-runner' &&
		symbol?.kind !== 'state-initializer'
	)
		return [];
	return semanticGraph?.graphBindings.find(({ id }) => id === symbol.graphNodeId)?.factoryLocals ?? [];
}

/** The cross-module inline mark a planned symbol carries, if its kind can carry one. */
function crossModuleInlineOf(
	symbol: PlannedSymbol | undefined,
): PlannedSymbolCrossModuleInline | undefined {
	if (symbol?.kind === 'behavior') return symbol.graphAccess?.crossModuleInline;
	if (symbol?.kind !== 'event-handler' && symbol?.kind !== 'callback-prop') return undefined;
	return symbol.crossModuleInline;
}

/**
 * The names this authored file's module-scope declarations bind.
 *
 * Import locals are not among them: `moduleScopeDeclarations` skips import
 * statements, and it must — an import IS emitted into the module that needs it,
 * so counting its local would report every correctly emitted import as a gap.
 */
function sourceModuleScopeDeclaredNames(source: SymbolModulesInput['source']): ReadonlySet<string> {
	if (!source) return new Set();
	try {
		return new Set(
			moduleScopeDeclarations(source.source, source.filename).flatMap((declaration) => [
				...declaration.names,
			]),
		);
	} catch {
		// Same reason as `sourceModuleScopeLines`: the semantic pass owns parse
		// diagnostics, and this projection must not replace one with a raw error.
		return new Set();
	}
}

/** The authored assignment or expression the surviving name came from, when recorded. */
function unresolvedGraphExpression(
	symbol: PlannedSymbol | undefined,
	name: string,
): string | undefined {
	const writes = symbol && 'writes' in symbol ? (symbol.writes ?? []) : [];
	for (const write of writes) {
		if (typeof write.valueSource !== 'string') continue;
		if (!identifierRootNames(write.valueSource).has(name)) continue;

		return `${write.source} ${write.assignmentOperator ?? '='} ${write.valueSource}`;
	}

	return undefined;
}

/** The dotted roots a recorded value source names, without re-parsing it. */
function identifierRootNames(valueSource: string): ReadonlySet<string> {
	return new Set(
		[...valueSource.matchAll(/(^|[^.\w$])([A-Za-z_$][\w$]*)/g)].flatMap((match) =>
			match[2] ? [match[2]] : [],
		),
	);
}

/**
 * The names an emitted module refers to but never binds.
 *
 * Referenced names come from the same tree walk the import filter uses, so a name
 * that appears only inside a string literal is not counted. Bound names are every
 * import local, declaration id, parameter, and catch binding in the module, which
 * over-approximates deliberately: over-counting a binding can only make this walk
 * quieter, never louder.
 *
 * A module the JavaScript read rejects must be read as TypeScript rather than
 * skipped: a shared() method inlined into a handler keeps the annotations the
 * author wrote on its parameters (`(next: boolean) => { ... }`), and treating
 * that throw as "nothing to report" took this whole check out for exactly the
 * modules an inlined method could break.
 */
const freeIdentifierNamesMemo = createSourceMemo<ReadonlySet<string>>(2048);

function freeIdentifierNames(emitted: GeneratedSymbolModule): ReadonlySet<string> {
	return freeIdentifierNamesMemo('', emitted.source, () => collectFreeIdentifierNames(emitted));
}

function collectFreeIdentifierNames(emitted: GeneratedSymbolModule): ReadonlySet<string> {
	let ast = printedModuleAst(emitted);
	if (!ast) {
		try {
			ast = parseJavaScriptModule(emitted.source, 'generated.ts') as AnyNode;
		} catch {
			// A module the compiler just printed and cannot reparse at all is a
			// different defect; claim nothing rather than report a phantom gap.
			return new Set();
		}
	}

	const bound = new Set<string>();
	collectBoundIdentifierNames(ast, bound);

	const free = new Set<string>();
	for (const name of deriveReferencedIdentifierNames(asNodes(ast.body))) {
		if (!bound.has(name)) free.add(name);
	}

	return free;
}

/** Every name the module itself binds, anywhere and at any depth. */
function collectBoundIdentifierNames(root: unknown, into: Set<string>): void {
	const seen = new Set<object>();
	const stack: unknown[] = [root];

	while (stack.length > 0) {
		const value = stack.pop();
		if (!value || typeof value !== 'object') continue;
		if (seen.has(value)) continue;
		seen.add(value);

		if (Array.isArray(value)) {
			for (const item of value) stack.push(item);
			continue;
		}

		const node = value as AnyNode;
		if (BINDING_PATTERN_PARENT_TYPES.has(String(node.type))) {
			collectPatternNames(node.local ?? node.id ?? node.param, into);
		}
		if (Array.isArray(node.params)) {
			for (const parameter of node.params) collectPatternNames(parameter, into);
		}

		for (const [key, child] of Object.entries(node)) {
			if (REFERENCE_WALK_IGNORED_KEYS.has(key)) continue;
			stack.push(child);
		}
	}
}

/** Node types whose `local`, `id`, or `param` is a binding position. */
const BINDING_PATTERN_PARENT_TYPES: ReadonlySet<string> = new Set([
	'ImportSpecifier',
	'ImportDefaultSpecifier',
	'ImportNamespaceSpecifier',
	'VariableDeclarator',
	'FunctionDeclaration',
	'FunctionExpression',
	'ArrowFunctionExpression',
	'ClassDeclaration',
	'ClassExpression',
	'CatchClause',
]);

/** Every name a binding pattern introduces, destructuring included. */
function collectPatternNames(pattern: unknown, into: Set<string>): void {
	if (!isNode(pattern)) return;

	if (pattern.type === 'Identifier' && typeof pattern.name === 'string') {
		into.add(pattern.name);
		return;
	}
	if (pattern.type === 'AssignmentPattern') return collectPatternNames(pattern.left, into);
	if (pattern.type === 'RestElement') return collectPatternNames(pattern.argument, into);
	if (pattern.type === 'ArrayPattern') {
		for (const element of asNodes(pattern.elements)) collectPatternNames(element, into);
		return;
	}
	if (pattern.type === 'ObjectPattern') {
		for (const property of asNodes(pattern.properties)) {
			collectPatternNames(
				property.type === 'RestElement' ? property.argument : property.value,
				into,
			);
		}
	}
}

function unresolvedGraphReferenceDiagnostic(
	reference: UnresolvedGraphReference,
): SymbolModulesDiagnostic {
	const where = reference.expression
		? `The expression is \`${reference.expression}\`.`
		: `It appears in the module for ${reference.symbolId}.`;

	// Highest precedence: the other three describe a name this file declares, and
	// none of them is true of a name that arrived from another file.
	if (reference.crossModuleInline) return sharedMethodCrossModuleDiagnostic(reference, where);
	if (reference.factoryLocal === true) return factoryLocalReferenceDiagnostic(reference);
	if (reference.rowLocal === true) return rowLocalReferenceDiagnostic(reference, where);
	if (reference.sharedInstance === true)
		return sharedInstanceReferenceDiagnostic(reference, where);
	if (reference.moduleDeclaration === true) {
		return moduleDeclarationReferenceDiagnostic(reference, where);
	}
	if (reference.moduleImport === true) return moduleImportReferenceDiagnostic(reference, where);
	if (reference.elementHandle === true) return elementHandleReferenceDiagnostic(reference, where);

	return {
		code: SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `This expression reads "${reference.name}" in a shape the compiler cannot lower`,
		message: `The emitted ${reference.kind} module for ${reference.symbolId} still names "${reference.name}" directly. ${where} "${reference.name}" is a state binding that lives in the component, not in the handler module, so this module would throw a ReferenceError the first time it runs.`,
		why: 'A handler is compiled into a module of its own and every read of state has to be rewritten into a graph read. When an expression nests a state read under a call — `s.text.slice(0, 3).length` — the rewrite has no name for the value it would read, so nothing is rewritten and the authored text is emitted as it stands. Shipping that module would move a build-time gap into a runtime crash on the first click.',
		suggestions: [
			{
				message: `Read the state into a local first, then use the local: \`const value = ${reference.name}.<field>;\` on its own line, and build the expression out of \`value\`. A local read is lowered, and everything after it is plain JavaScript.`,
			},
			{
				message: `Or assign a shape the compiler already lowers: a direct read (\`${reference.name}.<field>\`), a field of the event (\`event.currentTarget.value\`), or that read passed straight to an imported or global call (\`Number(${reference.name}.<field>)\`).`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE}`,
	};
}

function factoryLocalReferenceDiagnostic(reference: UnresolvedGraphReference): SymbolModulesDiagnostic {
	const name = reference.name;
	const reader = reference.kind === 'state-initializer' ? 'start value' : 'method or computed';
	return {
		code: SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `A shared() ${reader} reads "${name}", a local of the shared() callback`,
		message: `The emitted ${reference.kind} module for ${reference.symbolId} runs code of a shared() callback that reads "${name}", a local of that callback. The callback itself does not run again in the browser, so "${name}" has no value there.`,
		why: 'A method, computed or start value of a shared() definition runs in the browser from state, props of its call and module values. A plain local of the callback exists only while the callback runs.',
		suggestions: [
			{
				message: `Move "${name}" to module scope if it never changes, or keep it in state() if it does.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE}`,
	};
}

// Reading a handle from a handler is supported, so a handle name left standing is a lowering gap, not an authoring mistake.
function elementHandleReferenceDiagnostic(
	reference: UnresolvedGraphReference,
	where: string,
): SymbolModulesDiagnostic {
	return {
		code: SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `The compiler did not lower this read of the element() handle "${reference.name}"`,
		message: `The emitted ${reference.kind} module for ${reference.symbolId} still names "${reference.name}" directly. ${where} "${reference.name}" is an element() handle. A handler reaches the element through the page's handle registry, not through that name, so this module would throw a ReferenceError the first time it runs.`,
		why: 'A handler is compiled into a module of its own, and every read of a handle in it is rewritten into a lookup of the live element. This spelling of the read was not rewritten, so the build stops here instead of shipping a handler that crashes on the first event.',
		suggestions: [
			{
				message: `Read the handle into a local first, then use the local: \`const el = ${reference.name};\` on its own line. A read of the whole handle is always lowered, and everything after it is plain JavaScript.`,
			},
			{
				message: `Reading a handle from a handler is supported, so this is a compiler gap. Report it with the expression above.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE}`,
	};
}

// A copied method body still names something its definition file's imports and module scope cannot supply.
function sharedMethodCrossModuleDiagnostic(
	reference: UnresolvedGraphReference,
	where: string,
): SymbolModulesDiagnostic {
	const mark = reference.crossModuleInline;
	const name = reference.name;
	return methodCarryRefusal({
		symbolId: reference.symbolId,
		methods: (mark?.methods ?? []).map((method) => `\`${method}()\``).join(', ') || 'a shared() method',
		files: (mark?.definitionFilenames ?? []).join(', '),
		name,
		reason: mark?.captured
			? `This file's import of "${name}" was matched to it by name alone, so the copy would call this file's one. ${where}`
			: `It is neither an import nor a module-scope declaration there, so nothing brings it along. ${where}`,
		advice: mark?.captured
			? `Rename this file's "${name}", or import it under another name.`
			: `In ${(mark?.definitionFilenames ?? []).join(', ')}, move "${name}" to module scope or import it.`,
	});
}

/**
 * The same refusal for a `@for` row local, which needs different advice.
 *
 * A read of the row's item is lowered to `context.locals?.<name>` wherever that
 * expression can stand. Where it cannot — as the target of an assignment, or as
 * the callee of a bare call — the authored name is left alone, and the module
 * would reference something it never binds. The state advice is wrong here: the
 * row's item is not in the graph, so hoisting it into a local reads the same
 * missing name one line earlier.
 */
function rowLocalReferenceDiagnostic(
	reference: UnresolvedGraphReference,
	where: string,
): SymbolModulesDiagnostic {
	return {
		code: SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `This expression uses the row item "${reference.name}" in a position the compiler cannot lower`,
		message: `The emitted ${reference.kind} module for ${reference.symbolId} still names "${reference.name}" directly. ${where} "${reference.name}" is the item of the enclosing @for row, which the repeat runtime supplies to the module rather than the module declaring it, so this module would throw a ReferenceError the first time it runs.`,
		why: 'A handler in a repeat row is compiled into a module of its own and runs outside the authored @for callback, so every use of the row item is rewritten to read it from the row the runtime is dispatching. Reading the item is rewritten; writing to it, or calling it, is not, because the rewritten form is not a legal assignment target or callee. Shipping that module would move a build-time gap into a runtime crash on the first click.',
		suggestions: [
			{
				message: `Read from "${reference.name}" instead of writing to it: pass \`${reference.name}\` or one of its fields to a function, or use it in an expression. Reads in every one of those positions are lowered.`,
			},
			{
				message: `To record a change per row, write it to state the component owns and key it by the row — \`selected = ${reference.name}.id\` — rather than mutating the row item, which the list would not see.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE}`,
	};
}

/**
 * The same refusal for a shared() instance, which needs different advice.
 *
 * A handler that CALLS a method of the instance is compiled by copying that
 * method's body into the handler module, so the instance is never named there.
 * Passing the method instead of calling it — `{ onDismiss: modal.dismissed }`, or
 * the same read hoisted into a local first — leaves nothing to copy: the emitted
 * module names an instance that only exists inside the shared() factory, and the
 * first dispatch throws. The state advice makes that worse, because hoisting the
 * read into a local is exactly the spelling that fails here.
 */
function sharedInstanceReferenceDiagnostic(
	reference: UnresolvedGraphReference,
	where: string,
): SymbolModulesDiagnostic {
	return {
		code: SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `This expression passes "${reference.name}" around instead of calling it`,
		message: `The emitted ${reference.kind} module for ${reference.symbolId} still names "${reference.name}" directly. ${where} "${reference.name}" is a shared() instance built by the component, and no instance exists inside the handler module, so this module would throw a ReferenceError the first time it runs.`,
		why: "A handler is compiled into a module of its own, and a call to a shared() method is compiled by copying that method's body in. Only a call has a body to copy: a method read as a value — passed to a function, stored in a local, or set as an object property — leaves the instance name standing with nothing behind it.",
		suggestions: [
			{
				message: `Call it inside a closure at the point of use: \`() => ${reference.name}.<method>()\`. The call is copied into the handler module, and the closure around it is passed on as an ordinary function.`,
			},
			{
				message: `Do not hoist the method into a local first (\`const handler = ${reference.name}.<method>;\`). That is the same read one line earlier and fails the same way.`,
			},
			{
				message: `To pass "${reference.name}" itself to a function, have its definition return only one state object (\`return { ...box }\`) with no methods. Then "${reference.name}" is that object, and the function's changes reach the page.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE}`,
	};
}

/**
 * The same refusal for a same-file module-scope declaration, which is a compiler
 * gap rather than an authoring mistake.
 *
 * The other two refusals name shapes the author can respell. This one cannot be
 * respelled: reading a module-scope `const` from a handler or a computed is
 * ordinary, supported code, and the carry that copies the declaration into the
 * emitted module is the compiler's job. So the advice is to report it, and the
 * text says plainly that the server render hides it — this exact gap shipped
 * once as a client-only ReferenceError because SSR stayed green.
 */
function moduleDeclarationReferenceDiagnostic(
	reference: UnresolvedGraphReference,
	where: string,
): SymbolModulesDiagnostic {
	return {
		code: SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `The emitted module for ${reference.symbolId} is missing the declaration of "${reference.name}"`,
		message: `The emitted ${reference.kind} module for ${reference.symbolId} still names "${reference.name}" directly. ${where} "${reference.name}" is declared at module scope in this file, and the emitted module does not declare it, so this module would throw a ReferenceError the first time it runs in the browser. The server render would not: it evaluates the authored module, where the declaration is in scope.`,
		why: "Every symbol is compiled into a module that is fetched and evaluated on its own, so a module-scope declaration it still names has to be copied into it. That copy is the compiler's to make, and this check exists because a missing one is invisible otherwise: the server renders from the authored module and stays green, so the gap reaches the browser and crashes on the first re-render rather than failing the build.",
		suggestions: [
			{
				message: `This is a compiler gap, not a mistake in this file: reading a module-scope declaration from a component is supported. Report it with the authored source of "${reference.name}" and the symbol kind above.`,
			},
			{
				message: `To keep building meanwhile, move "${reference.name}" inside the component that uses it, or into a module you import from — an imported binding is carried into the emitted module already.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE}`,
	};
}

/**
 * The same refusal for an import the emitter did not carry.
 *
 * Until this branch existed the allowlist could not see an imported name at all,
 * so an emitted module that named one was reported by nothing: SSR evaluates the
 * authored module, where the import is in scope, and the failure surfaced only as
 * a client-side ReferenceError on first render.
 */
function moduleImportReferenceDiagnostic(
	reference: UnresolvedGraphReference,
	where: string,
): SymbolModulesDiagnostic {
	return {
		code: SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `The emitted module for ${reference.symbolId} is missing the import of "${reference.name}"`,
		message: `The emitted ${reference.kind} module for ${reference.symbolId} still names "${reference.name}" directly. ${where} "${reference.name}" is imported at module scope in this file, and the emitted module does not import it, so this module would throw a ReferenceError the first time it runs in the browser. The server render would not: it evaluates the authored module, where the import is in scope.`,
		why: "Every symbol is compiled into a module that is fetched and evaluated on its own, so an import its spliced text still names has to be re-declared in it. That carry is the compiler's to make, and this check exists because a missing one is invisible otherwise: the server renders from the authored module and stays green, so the gap reaches the browser and crashes on the first render rather than failing the build.",
		suggestions: [
			{
				message: `This is a compiler gap, not a mistake in this file: reading an imported binding from a component is supported. Report it with the import of "${reference.name}" and the symbol kind above.`,
			},
			{
				message: `To keep building meanwhile, write the value of "${reference.name}" out at the position that names it.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE_CODE}`,
	};
}

// This pass owns the code; readers import it rather than restating the string.
export const SHARED_INSTANCE_EXPORTED_FUNCTION_CODE =
	'MARKLESS_SHARED_INSTANCE_EXPORTED_FUNCTION' as const;

function sharedResolvingExportedFunctions(
	source: SymbolModulesInput['source'],
): ReadonlyArray<{ readonly name: string; readonly definitionName: string }> {
	if (!source) return [];
	try {
		return exportedSharedResolvingFunctions(source.source, source.filename);
	} catch {
		// Same reason as `sourceModuleScopeLines`: the semantic pass owns parse
		// diagnostics, and this projection must not replace one with a raw error.
		return [];
	}
}

/**
 * The refusal for an exported module-level function that resolves a shared()
 * definition.
 *
 * The carry into symbol modules strips the `export` keyword, so what this file
 * publishes changes without a word, and the private copy that lands could not
 * run: the shared() declaration it calls is not carried with it. Neither half is
 * visible in a passing build, which is why it is stated here instead.
 */
function sharedInstanceExportedFunctionDiagnostic(entry: {
	readonly name: string;
	readonly definitionName: string;
}): SymbolModulesDiagnostic {
	return {
		code: SHARED_INSTANCE_EXPORTED_FUNCTION_CODE,
		severity: 'error',
		phase: 'public-render',
		passId: 'symbol-modules',
		artifactKeys: ['symbolModules'],
		title: `The exported function "${entry.name}" resolves a shared() definition at module scope`,
		message: `"${entry.name}" is exported from this file and calls \`${entry.definitionName}()\` in its body. A shared() instance is resolved by a component as it renders, and this function is not a component, so there is no instance for the call to return. Compiling this file drops the \`export\` keyword from "${entry.name}" and carries the rest into the emitted symbol modules, where \`${entry.definitionName}\` is not carried at all — the definition ships as payload graph nodes rather than as code. The copy that lands would throw the moment it runs, and the export a consumer imported is gone.`,
		why: 'A shared() definition is graph data, not module code: its factory is compiled into payload nodes and the runtime resolves a property of it only for a component instance that asked for one. That makes a component body the only place a resolving call means anything. An exported plain function is neither carried with its definition nor reachable as a part, so the compiler would have to silently publish less than the file says it publishes.',
		suggestions: [
			{
				message: `Make "${entry.name}" a part this family publishes — a component whose body resolves \`${entry.definitionName}()\` — and compose it where the behavior is wanted.`,
			},
			{
				message: `Or keep "${entry.name}" a plain function and pass what it needs in: take the values as parameters and call it from a component that resolved \`${entry.definitionName}()\` itself.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${SHARED_INSTANCE_EXPORTED_FUNCTION_CODE}`,
	};
}

function sourceModuleScopeLines(source: SymbolModulesInput['source']): string[] {
	if (!source) return [];
	try {
		return moduleScopeLines(source.source, source.filename);
	} catch {
		// The semantic pass owns parse diagnostics. Do not let this closure
		// projection replace its structured compile error with a raw parser error.
		return [];
	}
}

function withAsyncValueReads<Symbol extends { readonly reads?: ReadonlyArray<LoweredStateRead> }>(
	symbol: Symbol,
	asyncComputedNodeIds: ReadonlySet<string>,
): Symbol {
	return symbol.reads && asyncComputedNodeIds.size > 0
		? { ...symbol, reads: browserGraphReads(symbol.reads, asyncComputedNodeIds) }
		: symbol;
}

// The first refusal recorded for a branch is the one its diagnostic reports.
type ArmRefusal = {
	readonly detail: string;
	readonly span?: SourceSpan;
	// A component that has to run, or content a flip cannot rebuild: what a
	// re-render of the page through the prerender evaluator can answer.
	readonly escalatable?: boolean;
	// What the browser runs instead, in the author's words: "the @try block it holds".
	readonly runs?: string;
	// Set when `runs` is an @if or @switch, which keeps nothing of its own.
	readonly nestedBranch?: true;
};

type ArmPartsContext = {
	readonly renderData: RenderDataArtifact;
	readonly asyncComputedNodeIds: ReadonlySet<string>;
	// Rows inside the arm rebuild the attributes they read off the row item or the page.
	readonly rowAttributes?: boolean;
	// Branch flips only: boundary arms re-render through a module that can run components.
	readonly inline?: {
		readonly semanticGraph: SemanticGraphArtifact;
		readonly symbolResolver: SymbolResolverPlan;
		readonly importedInterfaces?: ArmImportedInterfaces;
	};
	readonly refusals?: ArmRefusal[];
};

// The branches a page re-render answers, which this compile's link step therefore ships a flip for.
function acceptedEscalations(
	input: SymbolModulesInput,
	escalationCandidates: ReadonlyArray<ArmEscalationCandidate>,
	modules: ReadonlyArray<GeneratedSymbolModule>,
): ReadonlySet<string> {
	// A render module withheld for the render plan's own error leaves that error as the one to fix.
	const planRefused =
		input.publicRenderPlan?.diagnostics.some((diagnostic) => diagnostic.severity === 'error') ??
		false;
	if (
		escalationCandidates.length === 0 ||
		(!input.publicRenderModule?.renderDataModuleSource && !planRefused) ||
		!input.semanticGraph ||
		!prerenderInterfacesComplete({ semanticGraph: input.semanticGraph }, input.source ?? {})
	)
		return new Set();
	const emitted = new Set(modules.map((module) => module.symbolId));
	return new Set(
		escalationCandidates.flatMap(({ symbolId }) => (emitted.has(symbolId) ? [] : [symbolId])),
	);
}

// An arm a page re-render answers ships, so its refusal goes; the warning that it renders in the browser stays.
function withoutAcceptedArmRefusals(
	diagnostics: ReadonlyArray<SymbolModulesDiagnostic>,
	accepted: ReadonlySet<string>,
): ReadonlyArray<SymbolModulesDiagnostic> {
	if (accepted.size === 0) return diagnostics;
	return diagnostics.filter(
		(diagnostic) =>
			!(
				diagnostic.code === 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED' &&
				diagnostic.severity === 'error' &&
				typeof diagnostic.symbolId === 'string' &&
				accepted.has(diagnostic.symbolId)
			),
	);
}

function renderBranchArms(
	input: SymbolModulesInput,
	asyncComputedNodeIds: ReadonlySet<string>,
): {
	readonly armsBySite: ReadonlyMap<string, PublicRenderPlanBranchArms>;
	readonly diagnostics: ReadonlyArray<SymbolModulesDiagnostic>;
	readonly escalationCandidates: ReadonlyArray<ArmEscalationCandidate>;
	readonly propDecided: ReadonlyArray<PropDecidedBranch>;
} {
	const renderData = input.renderData;
	if (!renderData)
		return {
			armsBySite: new Map(),
			diagnostics: [],
			escalationCandidates: [],
			propDecided: [],
		};
	const armsBySite = new Map<string, PublicRenderPlanBranchArms>();
	const diagnostics: SymbolModulesDiagnostic[] = [];
	const escalationCandidates: ArmEscalationCandidate[] = [];
	const propDecided: PropDecidedBranch[] = [];
	// A branch each row flips from its own row template needs no page-level flip module.
	const rowFlipped = new Set(
		(input.protocolView?.keyedRepeats ?? []).flatMap((repeat) =>
			(repeat.rowTemplate?.branchSlots ?? []).map((branch) => branch.branchId),
		),
	);
	for (const branch of renderData.branches ?? []) {
		if (rowFlipped.has(branch.branchSiteId) || branch.update === 'row-arm') continue;
		// A @try arm's branch holding a component flips its own range from a render of the page.
		if (branch.update === 'boundary') {
			const symbol =
				branch.testReads.length > 0
					? input.symbolResolver.symbols.find(
							(candidate) =>
								candidate.kind === 'branch-update' &&
								candidate.branchSiteId === branch.branchSiteId,
						)
					: undefined;
			if (symbol) {
				const site = input.semanticGraph?.branchSites.find(
					(candidate) => candidate.id === branch.branchSiteId,
				);
				escalationCandidates.push({
					branchSiteId: branch.branchSiteId,
					symbolId: symbol.id,
					...(armSeedsShared(input, branch) && { seedsShared: true as const }),
					...(armShowsKeptAsync(input, branch) && { showsKeptAsync: true as const }),
				});
				const warning =
					site && input.semanticGraph
						? boundaryArmRendersInBrowserDiagnostic(site, input.semanticGraph, symbol.id)
						: undefined;
				if (warning) diagnostics.push(warning);
			}
			continue;
		}
		const refusals: ArmRefusal[] = [];
		const context: ArmPartsContext = {
			renderData,
			asyncComputedNodeIds,
			...(input.semanticGraph
				? {
						inline: {
							semanticGraph: input.semanticGraph,
							symbolResolver: input.symbolResolver,
							...(input.source?.importedModuleInterfaces
								? { importedInterfaces: input.source.importedModuleInterfaces }
								: {}),
						},
					}
				: {}),
			refusals,
		};
		const arms = branch.armChunkIds.map((chunkId) => renderChunkParts(context, chunkId));
		if (arms.some((arm) => arm === null)) {
			// A branch nobody asks to flip ships no symbol, and one whose test reads nothing never flips.
			const symbol =
				branch.testReads.length > 0
					? input.symbolResolver.symbols.find(
							(candidate) =>
								candidate.kind === 'branch-update' &&
								candidate.branchSiteId === branch.branchSiteId,
						)
					: undefined;
			if (symbol) {
				const componentName = renderData.chunks.find(
					(chunk) => chunk.id === branch.armChunkIds[0],
				)?.componentName;
				const refused = branchArmUnsupportedDiagnostic(
					branch,
					refusals[0],
					symbol.id,
					input.semanticGraph,
					componentName,
				);
				const props = [
					...new Set([
						...branch.testReads.flatMap((read) =>
							readPropNames(read.graphNodeId, read.path, input.semanticGraph),
						),
						...(rowListDeciders(branch, input.semanticGraph) ?? []),
					]),
				];
				// A row's item can change under its key in a list state holds, so that warning stays printed.
				const decided =
					refused.severity === 'warning' &&
					componentName !== undefined &&
					rowListDeciders(branch, input.semanticGraph) !== null;
				const escalatable =
					refusals.length > 0 && refusals.every((refusal) => refusal.escalatable);
				const browserRenders = decided && escalatable;
				const rootsWidgets = escalatable && armRootsWidgets(input, branch);
				const seedsShared = escalatable && armSeedsShared(input, branch);
				// A prop some caller changes renders the arm in the browser, as a test over state does.
				const rendersForCaller = browserRenders && callerChanges(input, componentName, props);
				const diagnostic = decided
					? { ...refused, decidedByProps: { componentName, props } }
					: refused;
				diagnostics.push(diagnostic);
				if (decided)
					propDecided.push({
						componentName,
						props,
						symbolId: symbol.id,
						diagnostic,
						...(browserRenders && {
							browserRender: rendersForCaller ? ('linked' as const) : ('available' as const),
							...(rootsWidgets && { rootsWidgets: true as const }),
							...(seedsShared && { seedsShared: true as const }),
						}),
					});
				// Every refusal escalatable, or none: a branch that also holds a shape
				// no re-render answers stays plainly refused. A refusal that only warns
				// blocks no build, so its branch keeps shipping the plan it ships today.
				if (escalatable && (diagnostic.severity === 'error' || rendersForCaller)) {
					const site = input.semanticGraph?.branchSites.find(
						(candidate) => candidate.id === branch.branchSiteId,
					);
					const emptyArms = arms.flatMap((arm, index) => (arm?.length === 0 ? [index] : []));
					escalationCandidates.push({
						branchSiteId: branch.branchSiteId,
						symbolId: symbol.id,
						...(rootsWidgets && {
							rootsWidgets: true as const,
							componentName: site?.componentName ?? componentName,
						}),
						...(seedsShared && { seedsShared: true as const }),
						...(armShowsKeptAsync(input, branch) && { showsKeptAsync: true as const }),
						...(emptyArms.length > 0 && { emptyArms }),
						...(rendersForCaller && { decidedByProps: true as const }),
					});
					const quiet =
						(refusals.every((refusal) => refusal.nestedBranch) &&
							!armRunsComponents(renderData.chunks, branch.armChunkIds)) ||
						(site !== undefined &&
							input.semanticGraph !== undefined &&
							refusals.every((refusal) => refusal.runs === undefined) &&
							armsNeedTheTestedValue(site, input.semanticGraph));
					if (!quiet)
						diagnostics.push(
							refusedArmRendersInBrowserDiagnostic(branch, refusals, symbol.id),
						);
				}
			}
			continue;
		}
		armsBySite.set(branch.branchSiteId, {
			branchSiteId: branch.branchSiteId,
			testRead: browserGraphReads(branch.testReads, asyncComputedNodeIds)[0] ?? null,
			arms: arms as PublicRenderPlanBranchArms['arms'],
			...(branch.armTests ? { armTests: branch.armTests } : {}),
			...(branch.declaredEmptyArms ? { declaredEmptyArms: branch.declaredEmptyArms } : {}),
		});
	}
	return { armsBySite, diagnostics, escalationCandidates, propDecided };
}

// Whether some caller of the component changes one of these props, as far as the build told this compile.
function callerChanges(
	input: SymbolModulesInput,
	componentName: string,
	props: ReadonlyArray<string>,
): boolean {
	const changing = input.source?.changingProps;
	if (changing !== true)
		return props.some((prop) => changing?.[componentName]?.includes(prop) === true);
	// The router renders a page anew rather than changing its props, unless a query-only navigation updates it in place.
	const page =
		input.source?.routeRoot === true &&
		input.semanticGraph?.pageQueryInPlace !== true &&
		input.semanticGraph?.components.some(
			(component) => component.name === componentName && component.exportName === 'default',
		);
	return props.length > 0 && !page;
}

// Whether any arm renders a component that roots a widget, itself or through what it renders or is handed.
function armRootsWidgets(input: SymbolModulesInput, branch: RenderDataBranch): boolean {
	const semanticGraph = input.semanticGraph;
	if (!semanticGraph) return false;
	const widgets = componentsWithWidgets(semanticGraph, input.source?.importedModuleInterfaces);
	return armRenders(input, branch, widgets, (component) => component.widgets === true);
}

// Whether any arm renders a component that seeds a shared() instance, itself or through what it renders or is handed.
function armSeedsShared(input: SymbolModulesInput, branch: RenderDataBranch): boolean {
	const semanticGraph = input.semanticGraph;
	if (!semanticGraph) return false;
	const seeding = componentsSeedingShared(semanticGraph, input.source?.importedModuleInterfaces);
	return armRenders(input, branch, seeding, (component) => component.sharedSeeds === true);
}

// Whether any arm holds a @try, whose values the arm's own component keeps, or a component that resolves shared() ones.
function armShowsKeptAsync(input: SymbolModulesInput, branch: RenderDataBranch): boolean {
	const semanticGraph = input.semanticGraph;
	if (!semanticGraph?.moduleGraphInterface.asyncPlanes?.async) return false;
	const live = componentsWithLiveShared(semanticGraph, input.source?.importedModuleInterfaces);
	return (
		[...armSlots(input.renderData?.chunks ?? [], branch.armChunkIds)].some((slot) => slot.kind === 'async') ||
		armRenders(input, branch, live, (component) => component.liveShared === true)
	);
}

function armRenders(
	input: SymbolModulesInput,
	branch: RenderDataBranch,
	local: ReadonlySet<string>,
	imported: (component: NonNullable<ReturnType<typeof importedEdgeComponent>>) => boolean,
): boolean {
	const interfaces = input.source?.importedModuleInterfaces;
	return [...armSlots(input.renderData?.chunks ?? [], branch.armChunkIds)].some((slot) => {
		if (slot.kind !== 'child-component') return false;
		const edge = input.semanticGraph?.componentEdges.find((candidate) => candidate.id === slot.componentEdgeId);
		if (!edge?.importSource) return edge !== undefined && local.has(edge.childComponentName);
		const component = importedEdgeComponent(edge, interfaces?.[edge.importSource]);
		return component !== undefined && imported(component);
	});
}

// Whether an arm holds a component or a @try block at any depth: the only content that keeps something a new render loses.
function armRunsComponents(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	armChunkIds: ReadonlyArray<string>,
): boolean {
	for (const slot of armSlots(chunks, armChunkIds))
		if (slot.kind === 'child-component' || slot.kind === 'async' || slot.kind === 'dynamic-host') return true;
	return false;
}

function* armSlots(
	chunks: ReadonlyArray<SemanticMarkupChunk>,
	armChunkIds: ReadonlyArray<string>,
): Generator<SemanticMarkupSlot> {
	const seen = new Set<string>();
	const pending = [...armChunkIds];
	while (pending.length > 0) {
		const id = pending.pop()!;
		if (seen.has(id)) continue;
		seen.add(id);
		for (const slot of chunks.find((chunk) => chunk.id === id)?.slots ?? []) {
			yield slot;
			pending.push(...slotChunkIds(slot));
		}
	}
}

// The chunks a slot renders in the same component: arms, rows, projected children, an element's own content.
export function slotChunkIds(slot: RenderDataArtifact['chunks'][number]['slots'][number]): ReadonlyArray<string> {
	if (slot.kind === 'child-component') return slot.projectionChunkId ? [slot.projectionChunkId] : [];
	if (slot.kind === 'branch') return slot.armTemplateIds;
	if (slot.kind === 'repeat') return [slot.rowTemplateId, ...(slot.emptyTemplateId ? [slot.emptyTemplateId] : [])];
	if (slot.kind === 'async') return Object.values(slot.armTemplateIds).flatMap((arm) => (arm ? [arm] : []));
	return slot.kind === 'dynamic-host' ? [slot.childChunkId] : [];
}

// A computed over props counts as one, except an async one (a save or retry reads it again) or one over a query its page follows in place.
export function readsOnlyCallerProps(
	read: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> },
	componentName: string | undefined,
	semanticGraph: SemanticGraphArtifact | undefined,
	seen = new Set<string>(),
): boolean {
	const { graphNodeId } = read;
	if (graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)) {
		const propPath = ownPropsPath(graphNodeId, read.path) ?? [];
		return !semanticGraph || !readsFollowedPageQuery(propPath, componentName, semanticGraph);
	}
	if (seen.has(graphNodeId)) return false;
	seen.add(graphNodeId);
	const binding = semanticGraph?.graphBindings.find((candidate) => candidate.id === graphNodeId);
	if (binding?.kind !== 'computed' || binding.async || !binding.dependencies?.length) return false;
	return binding.dependencies.every((dependency) =>
		readsOnlyCallerProps(dependency, componentName, semanticGraph, seen),
	);
}

// A branch inside a @for row also flips when its row's item changes, so the list's deciders join its test's.
function rowListDeciders(
	branch: RenderDataBranch,
	semanticGraph: SemanticGraphArtifact | undefined,
): ReadonlyArray<string> | null {
	if (!semanticGraph) return [];
	const row = semanticGraph.markup.chunks.find(
		(chunk) =>
			/^repeat:.*:row$/.test(chunk.id) &&
			chunk.slots.some(
				(slot) => slot.kind === 'branch' && slot.branchSiteId === branch.branchSiteId,
			),
	);
	const repeat = row
		? semanticGraph.keyedRepeats.find((candidate) => row.id === `repeat:${candidate.id}:row`)
		: undefined;
	return repeat ? rowsDecidedBy(repeat, semanticGraph) : [];
}

function readPropNames(
	graphNodeId: string,
	path: ReadonlyArray<string>,
	semanticGraph: SemanticGraphArtifact | undefined,
	seen = new Set<string>(),
): ReadonlyArray<string> {
	if (graphNodeId === 'prop:props') return path[0] === undefined ? [] : [path[0]];
	if (graphNodeId.startsWith('prop:')) return [graphNodeId.slice('prop:'.length)];
	if (seen.has(graphNodeId)) return [];
	seen.add(graphNodeId);
	const binding = semanticGraph?.graphBindings.find((candidate) => candidate.id === graphNodeId);
	return (binding?.dependencies ?? []).flatMap((dependency) =>
		readPropNames(dependency.graphNodeId, dependency.path, semanticGraph, seen),
	);
}

function refusedArmRendersInBrowserDiagnostic(
	branch: RenderDataBranch,
	refusals: ReadonlyArray<ArmRefusal>,
	symbolId: string,
): SymbolModulesDiagnostic {
	const names = [
		...new Set(refusals.flatMap((refusal) => /^<([^>]+)>/.exec(refusal.detail)?.[1] ?? [])),
	].map((name) => `<${name}>`);
	names.push(...new Set(refusals.flatMap((refusal) => refusal.runs ?? [])));
	return branchArmRendersInBrowserDiagnostic({
		kind: branch.kind,
		testSource: branch.testSource,
		shown: names,
		span: refusals[0]?.span,
		symbolId,
	});
}

function branchArmUnsupportedDiagnostic(
	branch: RenderDataBranch,
	refusal: ArmRefusal | undefined,
	symbolId: string,
	semanticGraph: SemanticGraphArtifact | undefined,
	componentName: string | undefined,
): SymbolModulesDiagnostic {
	const label = branch.kind === 'switch' ? '@switch' : '@if';
	const detail = refusal?.detail ?? 'it holds content that has no compiled markup';
	// A prop is the caller's to change, and a caller that never changes it ships
	// correctly today, so only a test this file can write blocks the build.
	const decidedByProp = branch.testReads.every((read) =>
		readsOnlyCallerProps(read, componentName, semanticGraph),
	);
	return {
		code: 'MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
		severity: decidedByProp ? 'warning' : 'error',
		phase: 'public-render',
		title: `Changing this ${label} cannot rebuild what it shows`,
		message: `this ${label} (${branch.testSource}) cannot be rebuilt when ${branch.testSource} changes because ${detail}.`,
		why: 'Showing or hiding this content replaces it wholesale from compiled markup plus value reads. A component is rebuilt from the markup its own file compiled, so one that brings state of its own or shows a function it was handed, and cannot be run in the browser instead, has nothing left to be rebuilt from, and the browser would ask for code the build never wrote. That failure stops every other update in the same component.',
		...(refusal?.span ? { primarySpan: refusal.span } : {}),
		passId: 'symbol-modules',
		artifactKeys: ['renderData', 'symbolResolver', 'symbolModules'],
		symbolId,
		source: branch.testSource,
		suggestions: [
			{
				message: `Keep the state that decides this ${label} in the component that holds the ${label}, not in a prop passed to it: the browser can then render the content each time it shows. If the component inside takes children or a function, also import it from its own file. Or keep the ${label} content to plain elements, text, and state reads. As a last resort, render the component outside the ${label} and hide it with the \`hidden\` attribute; hidden content stays in the page, with its elements and state.`,
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_BRANCH_ARM_UPDATE_UNSUPPORTED',
	};
}

function renderBoundaryArms(
	renderData: RenderDataArtifact | undefined,
	asyncComputedNodeIds: ReadonlySet<string>,
): ReadonlyMap<string, PublicRenderPlanAsyncBoundaryArms> {
	if (!renderData) return new Map();
	return new Map(
		(renderData.boundaries ?? []).flatMap((boundary) => {
			const chunkIds = [boundary.armChunkIds.try, boundary.armChunkIds.catch].filter(
				(candidate): candidate is string => candidate !== undefined,
			);
			const arms = chunkIds.map((chunkId) =>
				renderChunkParts(
					{ renderData, asyncComputedNodeIds, rowAttributes: true },
					chunkId,
				),
			);
			if (arms.some((arm) => arm === null)) return [];
			return [
				[
					boundary.boundaryId,
					{
						boundaryId: boundary.boundaryId,
						arms: arms as PublicRenderPlanAsyncBoundaryArms['arms'],
					},
				] as const,
			];
		}),
	);
}

function renderChunkParts(
	context: ArmPartsContext,
	chunkId: string,
	scope?: ArmPropScope,
	// Set while rendering the markup of a child component spliced into the arm.
	child?: ArmChildScope,
): PublicRenderPlanBranchArms['arms'][number] | null {
	const { renderData, asyncComputedNodeIds } = context;
	const refuse = (detail: string, span?: SourceSpan, escalatable?: boolean) => {
		context.refusals?.push({
			detail,
			...(span ? { span } : {}),
			// An imported child renders in its own module when the browser runs it.
			...(escalatable || child?.imported ? { escalatable: true } : {}),
		});
		return null;
	};
	// This module's own render answers it; an imported child's content keeps refuse()'s answer.
	const renderedHere = (detail: string, runs: string, nestedBranch?: true) => {
		if (!context.inline || child?.imported) return refuse(detail);
		context.refusals?.push({ detail, escalatable: true, runs, ...(nestedBranch ? { nestedBranch } : {}) });
		return null;
	};
	const chunk = (child?.chunks ?? renderData.chunks).find(
		(candidate) => candidate.id === chunkId,
	);
	if (!chunk) return refuse('its content has no compiled markup');
	const parts: Array<PublicRenderPlanBranchArms['arms'][number][number]> = [];
	const pushText = (text: string) => {
		const clean = text.replace(/<!--markless-slot:\d+-->/g, '');
		if (!clean) return;
		const last = parts[parts.length - 1];
		if (last && 'text' in last) parts[parts.length - 1] = { text: last.text + clean };
		else parts.push({ text: clean });
	};
	for (let staticIndex = 0; staticIndex < chunk.statics.length; staticIndex++) {
		pushText(chunk.statics[staticIndex] ?? '');
		for (const slot of chunk.slots.filter(
			(candidate) => candidate.staticIndex === staticIndex,
		)) {
			// A rebuilt select takes its value from its own `value` write, not from its options.
			if (slot.kind === 'attribute' && slot.selectedOption) continue;
			if (slot.kind === 'text' && slot.residue.kind === 'graph-read') {
				const scoped = scopedPropPart(scope, slot.residue.graphNodeId, slot.residue.path);
				if (scoped === 'unsupported')
					return refuse('a value it shows comes from a prop the flip cannot recompute');
				// An imported child's changing value refreshes through records its own module owns.
				if (child?.imported && (!scoped || 'read' in scoped))
					return refuse(
						`<${child.componentName}> shows a value that changes after it is shown`,
					);
				if (scoped) {
					if ('text' in scoped) pushText(scoped.text);
					else parts.push(scoped);
					continue;
				}
				const raw = slot.raw
					? ownPropsPath(slot.residue.graphNodeId, slot.residue.path)
					: null;
				parts.push({
					read: {
						graphNodeId: slot.residue.graphNodeId,
						path: browserReadPath(
							slot.residue.graphNodeId,
							slot.residue.path,
							asyncComputedNodeIds,
						),
					},
					...(raw ? { raw } : {}),
				});
				continue;
			}
			if (slot.kind === 'child-component') {
				if (child?.imported)
					return refuse(`<${child.componentName}> shows a component of its own`);
				const childParts = childComponentParts(context, slot);
				if (childParts === null) {
					const reason = childRefusalReason(context, slot);
					return refuse(
						`<${slot.childComponentName}> ${reason.detail}`,
						componentEdgeSpan(context, slot.componentEdgeId),
						reason.escalatable,
					);
				}
				for (const part of childParts) {
					if ('text' in part) pushText(part.text);
					else parts.push(part);
				}
				continue;
			}
			if (slot.kind === 'repeat') {
				const repeat = renderData.repeats.find(
					(candidate) => candidate.repeatId === slot.repeatId,
				);
				const row = repeat
					? renderData.chunks.find((candidate) => candidate.id === repeat.rowChunkId)
					: undefined;
				if (!repeat?.collectionGraphNodeId || !row)
					return refuse('it repeats over a collection with no compiled row');
				const rowParts: Array<
					| { text: string }
					| { read: { graphNodeId: string; path: ReadonlyArray<string> } }
					| { itemPath: ReadonlyArray<string> }
					| RowAttributePart
				> = [];
				// A boundary's update module rebuilds row markup but wires no row handler.
				const rowAttributes =
					context.inline !== undefined ||
					(context.rowAttributes === true &&
						!renderData.interactions.some((interaction) =>
							row.hosts.some((host) => host.hostNodeId === interaction.hostNodeId),
						));
				for (let rowIndex = 0; rowIndex < row.statics.length; rowIndex++) {
					const text = (row.statics[rowIndex] ?? '').replace(
						/<!--markless-slot:\d+-->/g,
						'',
					);
					if (text) rowParts.push({ text });
					for (const rowSlot of row.slots.filter(
						(candidate) => candidate.staticIndex === rowIndex,
					)) {
						if (rowSlot.kind === 'attribute' && rowSlot.selectedOption) continue;
						if (
							rowAttributes &&
							rowSlot.kind === 'attribute' &&
							!rowSlot.directClassMatch &&
							(rowSlot.residue.kind === 'repeat-item' ||
								rowSlot.residue.kind === 'graph-read')
						) {
							rowParts.push({
								attribute: {
									name: rowSlot.name,
									...(rowSlot.residue.kind === 'repeat-item'
										? { itemPath: rowSlot.residue.path }
										: {
												read: {
													graphNodeId: rowSlot.residue.graphNodeId,
													path: browserReadPath(
														rowSlot.residue.graphNodeId,
														rowSlot.residue.path,
														asyncComputedNodeIds,
													),
												},
											}),
									...(rowSlot.alwaysPresent
										? { alwaysPresent: true as const }
										: {}),
								},
							});
							continue;
						}
						if (rowSlot.kind !== 'text')
							return renderedHere(
								`a repeated row inside it holds ${rowSlot.kind === 'attribute' ? 'an' : 'a'} ${
									rowSlot.kind
								} binding`,
								'the @for block it holds',
							);
						if (rowSlot.residue.kind === 'repeat-item')
							rowParts.push({ itemPath: rowSlot.residue.path });
						else if (rowSlot.residue.kind === 'graph-read')
							rowParts.push({
								read: {
									graphNodeId: rowSlot.residue.graphNodeId,
									path: browserReadPath(
										rowSlot.residue.graphNodeId,
										rowSlot.residue.path,
										asyncComputedNodeIds,
									),
								},
							});
						else
							return renderedHere(
								'a repeated row inside it reads a value that cannot be recomputed',
								'the @for block it holds',
							);
					}
				}
				const emptyChunk = repeat.emptyChunkId
					? renderData.chunks.find((candidate) => candidate.id === repeat.emptyChunkId)
					: undefined;
				if (emptyChunk && emptyChunk.slots.length > 0)
					return refuse('its @empty block holds a value that changes');
				const empty = emptyChunk?.statics.join('');
				parts.push({
					repeat: {
						read: {
							graphNodeId: repeat.collectionGraphNodeId,
							path: browserReadPath(
								repeat.collectionGraphNodeId,
								repeat.collectionPath,
								asyncComputedNodeIds,
							),
						},
						rowParts,
						...(empty ? { empty } : {}),
					},
				});
				continue;
			}
			// The id a bound element carries, or an always-written reference names, is
			// minted for the rendered instance, which no flip can reach; the render that
			// served the arm resolves it onto the branch record and the symbol reads it
			// back through the same read channel its value parts use.
			if (
				slot.kind === 'attribute' &&
				slot.alwaysPresent === true &&
				slot.residue.kind === 'element-handle-id' &&
				!child
			) {
				parts.push({
					read: {
						graphNodeId: protocolElementHandleReadId(slot.residue.handleGraphNodeId),
						path: [],
					},
				});
				continue;
			}
			if (
				slot.kind === 'attribute' &&
				slot.residue.kind === 'graph-read' &&
				!slot.directClassMatch
			) {
				const constant = scopedPropConstant(
					scope,
					slot.residue.graphNodeId,
					slot.residue.path,
				);
				if (constant) {
					pushText(
						constantAttributeHtml(
							slot.name,
							constant.value,
							slot.alwaysPresent === true,
						),
					);
					continue;
				}
				if (child?.imported)
					return refuse(
						`<${child.componentName}> sets ${slot.name} from a value that changes after it is shown`,
					);
			}
			if (
				context.inline &&
				slot.kind === 'attribute' &&
				slot.residue.kind === 'graph-read' &&
				!slot.directClassMatch &&
				!child?.imported
			) {
				const scoped = scopedPropPart(scope, slot.residue.graphNodeId, slot.residue.path);
				if (scoped !== null && (scoped === 'unsupported' || !('read' in scoped)))
					return refuse(
						'an attribute it sets comes from a prop the flip cannot recompute',
					);
				const read = scoped ?? {
					read: {
						graphNodeId: slot.residue.graphNodeId,
						path: browserReadPath(
							slot.residue.graphNodeId,
							slot.residue.path,
							asyncComputedNodeIds,
						),
					},
				};
				parts.push({
					attribute: {
						name: slot.name,
						read: read.read,
						...(slot.alwaysPresent ? { alwaysPresent: true as const } : {}),
					},
				});
				continue;
			}
			if (slot.kind === 'async') {
				context.refusals?.push({
					detail: armSlotRefusalDetail(slot),
					escalatable: true,
					runs: 'the @try block it holds',
				});
				return null;
			}
			if (slot.kind === 'branch') {
				const nested = renderData.branches?.find(
					(candidate) => candidate.branchSiteId === slot.branchSiteId,
				);
				return renderedHere(
					armSlotRefusalDetail(slot),
					`the ${nested?.kind === 'switch' ? '@switch' : '@if'} it holds`,
					true,
				);
			}
			return refuse(armSlotRefusalDetail(slot));
		}
	}
	return parts;
}

// `el={handle}` alone leaves no slot behind and flips fine; what a flip cannot
// answer is the id an IDREF elsewhere made the bound element carry, since that
// id is minted per rendered widget and the arm module has no widget to ask.
function armSlotRefusalDetail(slot: SemanticMarkupSlot): string {
	if ('residue' in slot && slot.residue.kind === 'element-handle-id')
		return 'an element() handle it binds is named by an IDREF, and that id is minted for the rendered widget, which a flip has no way to mint again';
	if ('residue' in slot && slot.residue.kind === 'element-handle-id-list')
		return 'an element() handle it binds is named by an IDREF list, and those ids are minted for the rendered widget, which a flip has no way to mint again';
	if (slot.kind === 'async') return 'it holds a @try block';
	return `it holds ${slot.kind === 'attribute' ? 'an' : 'a'} ${slot.kind} binding`;
}

// One prop name to the value a flip rebuilds the child's markup with.
type ArmPropScope = ReadonlyMap<string, ArmChildProp>;

// The child component whose own markup is being spliced into the arm.
type ArmChildScope = {
	readonly chunks: ReadonlyArray<SemanticMarkupChunk>;
	readonly imported: boolean;
	readonly componentName: string;
};

/**
 * The part a scoped prop read contributes, `null` when the read is not a prop
 * (the caller keeps its own graph read), `'unsupported'` when the flip cannot
 * answer it.
 */
function scopedPropPart(
	scope: ArmPropScope | undefined,
	graphNodeId: string,
	path: ReadonlyArray<string>,
):
	| { readonly text: string }
	| { readonly read: { graphNodeId: string; path: ReadonlyArray<string> } }
	| 'unsupported'
	| null {
	if (!scope) return null;
	const name = graphNodeId === 'prop:props' ? path[0] : graphNodeId.slice('prop:'.length);
	const rest = graphNodeId === 'prop:props' ? path.slice(1) : path;
	if (!graphNodeId.startsWith('prop:') || name === undefined) return null;
	const prop = scope.get(name);
	// A name the caller never passed is a static undefined, which renders empty.
	if (!prop) return { text: '' };
	if (prop.kind === 'unreadable') return 'unsupported';
	if (prop.kind === 'read')
		return { read: { graphNodeId: prop.graphNodeId, path: [...prop.path, ...rest] } };
	let value: unknown = prop.value;
	for (const segment of rest) {
		if (value === null || value === undefined) return { text: '' };
		if (typeof value !== 'object') return 'unsupported';
		value = (value as Record<string, unknown>)[segment];
	}
	if (value !== null && typeof value === 'object') return 'unsupported';
	return { text: armTextEscape(value) };
}

// The value a prop read resolves to when the caller passed a constant, or null when it is not one.
function scopedPropConstant(
	scope: ArmPropScope | undefined,
	graphNodeId: string,
	path: ReadonlyArray<string>,
): { readonly value: unknown } | null {
	if (!scope || !graphNodeId.startsWith('prop:')) return null;
	const name = graphNodeId === 'prop:props' ? path[0] : graphNodeId.slice('prop:'.length);
	if (name === undefined) return null;
	const prop = scope.get(name);
	if (!prop) return { value: undefined };
	if (prop.kind !== 'constant') return null;
	let value: unknown = prop.value;
	for (const segment of graphNodeId === 'prop:props' ? path.slice(1) : path) {
		if (value === null || value === undefined) return { value: undefined };
		if (typeof value !== 'object') return null;
		value = (value as Record<string, unknown>)[segment];
	}
	return value !== null && typeof value === 'object' ? null : { value };
}

function constantAttributeHtml(name: string, value: unknown, alwaysPresent: boolean): string {
	const text = attributeText(name, value);
	if (text === null) return '';
	const escaped = armTextEscape(text).replaceAll('"', '&quot;');
	return alwaysPresent ? escaped : ` ${name}="${escaped}"`;
}

// Where a prop read sits in the instance's own props cell, or null for any other read.
function ownPropsPath(
	graphNodeId: string,
	path: ReadonlyArray<string>,
): ReadonlyArray<string> | null {
	if (graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID) return path.length > 0 ? path : null;
	return graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX)
		? [graphNodeId.slice(PROTOCOL_PROP_GRAPH_NODE_PREFIX.length), ...path]
		: null;
}

function armTextEscape(value: unknown): string {
	return ARM_TEXT_ESCAPES.reduce(
		(text, [from, to]) => text.replaceAll(from, to),
		value === null || value === undefined ? '' : String(value),
	);
}

/**
 * The parts a child component contributes to the arm its parent rebuilds.
 *
 * The child's markup is render data like any other chunk, so a flip rebuilds it
 * from the child's own statics and reads with the caller's props substituted in.
 * Falls back to the older constant-string admission so a child this descent
 * cannot express keeps compiling exactly as it did.
 */
function childComponentParts(
	context: ArmPartsContext,
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'child-component' }>,
): PublicRenderPlanBranchArms['arms'][number] | null {
	const descent = armChildDescent(
		context.renderData,
		context.inline?.semanticGraph,
		slot,
		context.inline?.importedInterfaces,
	);
	if (descent) {
		const parts = renderChunkParts(context, descent.chunkId, descent.props, {
			chunks: descent.chunks,
			imported: descent.imported,
			componentName: slot.childComponentName,
		});
		if (parts) return parts;
	}
	const markup = staticChildComponentMarkup(context, slot);
	return markup === null ? null : [{ text: markup }];
}

// A child a flip can rebuild without running it: one constant string, wired to nothing.
function staticChildComponentMarkup(
	context: ArmPartsContext,
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'child-component' }>,
): string | null {
	const semanticGraph = context.inline?.semanticGraph;
	if (!semanticGraph || slot.projectionChunkId) return null;
	const edge = semanticGraph.componentEdges.find(
		(candidate) => candidate.id === slot.componentEdgeId,
	);
	if (!edge || edge.importSource || edge.props.length > 0 || edge.children.childCount > 0)
		return null;
	if (
		semanticGraph.graphBindings.some(
			(binding) => binding.componentName === edge.childComponentName,
		)
	)
		return null;
	const chunk = context.renderData.chunks.find(
		(candidate) => candidate.id === slot.childTemplateId,
	);
	if (!chunk || chunk.slots.length > 0) return null;
	const hostNodeIds = new Set(chunk.hosts.map((host) => host.hostNodeId));
	const wired = [
		...semanticGraph.events,
		...semanticGraph.behaviors,
		...semanticGraph.overlays,
		...semanticGraph.elementHandleBindings,
		...context.inline.symbolResolver.symbols,
	].some(
		(record) =>
			'hostNodeId' in record &&
			typeof record.hostNodeId === 'string' &&
			hostNodeIds.has(record.hostNodeId),
	);
	return wired ? null : chunk.statics.join('');
}

// Names the one value that kept the flip out. A child given only constants, or
// one from another file, renders in the browser by running it.
function childRefusalReason(
	context: ArmPartsContext,
	slot: Extract<SemanticMarkupSlot, { readonly kind: 'child-component' }>,
): { readonly detail: string; readonly escalatable: boolean } {
	const semanticGraph = context.inline?.semanticGraph;
	const edge = semanticGraph?.componentEdges.find(
		(candidate) => candidate.id === slot.componentEdgeId,
	);
	const own =
		semanticGraph && edge && !edge.importSource
			? armChildOwnValueRefusal(semanticGraph, edge.childComponentName)
			: undefined;
	return own
		? { detail: own, escalatable: true }
		: {
				detail: 'has to run to produce its content',
				escalatable:
					edge !== undefined &&
					(edge.importSource !== undefined ||
						(edge.children.childCount === 0 &&
							edge.props.every((prop) => prop.kind === 'serializable'))),
			};
}

function componentEdgeSpan(
	context: ArmPartsContext,
	componentEdgeId: string,
): SourceSpan | undefined {
	return context.inline?.semanticGraph.componentEdges.find(
		(candidate) => candidate.id === componentEdgeId,
	)?.sourceSpan;
}

const emptyLocalNames = new Set<string>();

// A name a destructured @for binds is a row local read at its path on the row item.
type RowLocalNames = ReadonlySet<string> & {
	readonly itemPaths?: ReadonlyMap<string, ReadonlyArray<string>>;
};

function rowLocalPath(localNames: ReadonlySet<string>, name: string): ReadonlyArray<string> {
	return (localNames as RowLocalNames).itemPaths?.get(name) ?? [name];
}

function rowLocalNamesBySymbol(
	renderData: RenderDataArtifact | undefined,
	semanticGraph?: SemanticGraphArtifact,
	symbolResolver?: SymbolResolverPlan,
): ReadonlyMap<string, ReadonlySet<string>> {
	const localNamesBySymbol = new Map<
		string,
		Set<string> & { itemPaths?: Map<string, ReadonlyArray<string>> }
	>();
	const addLocal = (
		symbolId: string,
		itemName: string,
		aliases: SemanticGraphArtifact['keyedRepeats'][number]['itemAliases'] = [],
	): void => {
		let localNames = localNamesBySymbol.get(symbolId);
		if (!localNames) {
			localNames = new Set();
			localNamesBySymbol.set(symbolId, localNames);
		}
		localNames.add(itemName);
		localNames.itemPaths?.delete(itemName);
		for (const alias of aliases) {
			localNames.add(alias.name);
			(localNames.itemPaths ??= new Map()).set(alias.name, [itemName, ...alias.path]);
		}
	};
	// Outer rows first, so an inner row's names win over an outer row's of the same spelling.
	const depth = (repeatId: string): number => {
		const repeat = semanticGraph?.keyedRepeats.find((candidate) => candidate.id === repeatId);
		return repeat?.enclosingRepeatId ? 1 + depth(repeat.enclosingRepeatId) : 0;
	};
	if (renderData) {
		for (const repeat of [...renderData.repeats].sort(
			(left, right) => depth(left.repeatId) - depth(right.repeatId),
		)) {
			const rowHostIds = renderChunkHostIds(renderData, repeat.rowChunkId);
			const semanticRepeat = semanticGraph?.keyedRepeats.find(
				(candidate) => candidate.id === repeat.repeatId,
			);
			for (const interaction of renderData.interactions) {
				if (!rowHostIds.has(interaction.hostNodeId)) continue;
				for (const symbolId of interaction.symbolIds) {
					addLocal(symbolId, repeat.itemName, semanticRepeat?.itemAliases);
					if (semanticRepeat?.indexName) addLocal(symbolId, semanticRepeat.indexName);
				}
			}
			// A row's attach runs with the row's locals too, so an inline one reads the row's names as a handler does.
			for (const symbol of symbolResolver?.symbols ?? []) {
				if (symbol.kind !== 'behavior' || !rowHostIds.has(symbol.hostNodeId)) continue;
				addLocal(symbol.id, repeat.itemName, semanticRepeat?.itemAliases);
				if (semanticRepeat?.indexName) addLocal(symbol.id, semanticRepeat.indexName);
			}
		}
	}
	// A callback a row passes its child closes over the row's item and index, which the child's dispatch supplies.
	for (const symbol of symbolResolver?.symbols ?? []) {
		if (symbol.kind !== 'callback-prop') continue;
		const edge = semanticGraph?.componentEdges.find(
			(candidate) => candidate.id === symbol.componentEdgeId,
		);
		for (const repeat of semanticGraph?.keyedRepeats ?? [])
			if (edge?.keyedRepeatScopeIds.includes(repeat.id)) {
				addLocal(symbol.id, repeat.itemName, repeat.itemAliases);
				if (repeat.indexName) addLocal(symbol.id, repeat.indexName);
			}
	}
	return localNamesBySymbol;
}

// Row modules execute outside the authored @for callback. The repeat runtime
// supplies the item through context.locals, so symbols owned by a row chunk
// must retain that existing capture context even when the legacy public plan
// has no top-level record for an async-arm repeat.
function renderChunkHostIds(
	renderData: RenderDataArtifact,
	chunkId: string,
	seen = new Set<string>(),
): ReadonlySet<string> {
	if (seen.has(chunkId)) return new Set();
	seen.add(chunkId);
	const chunk = renderData.chunks.find((candidate) => candidate.id === chunkId);
	const hostIds = new Set((chunk?.hosts ?? []).map((host) => host.hostNodeId));
	for (const slot of chunk?.slots ?? []) {
		const childChunkIds =
			slot.kind === 'branch'
				? slot.armTemplateIds
				: slot.kind === 'repeat'
					? [slot.rowTemplateId, ...(slot.emptyTemplateId ? [slot.emptyTemplateId] : [])]
					: slot.kind === 'async'
						? Object.values(slot.armTemplateIds).filter(
								(candidate): candidate is string => candidate !== undefined,
							)
						: slot.kind === 'child-component'
							? [slot.childTemplateId]
							: slot.kind === 'dynamic-host'
								? [slot.childChunkId]
								: [];
		for (const childChunkId of childChunkIds) {
			for (const hostId of renderChunkHostIds(renderData, childChunkId, seen))
				hostIds.add(hostId);
		}
	}
	return hostIds;
}

function emitSymbolModule(
	symbol: PlannedSymbol,
	localNames: ReadonlySet<string>,
	captureSlots: ReadonlyArray<CaptureSlot>,
	usesArgumentVector: boolean,
	moduleDeclarations: readonly string[],
	moduleImports: readonly SemanticModuleImport[],
	semanticGraph: SymbolModulesInput['semanticGraph'],
	renderData: SymbolModulesInput['renderData'],
	omitAuthoredSource: boolean,
	sourceFileName: string,
	quietTurnGlobals: ReadonlySet<string>,
): GeneratedSymbolModule[] {
	if (symbol.kind === 'sync-computed-derive') {
		return [
			{
				symbolId: symbol.id,
				kind: symbol.kind,
				exportName: symbolExportName(symbol.id),
				source: emitSyncComputedDeriveModule(
					symbol,
					captureSlots,
					omitAuthoredSource,
					moduleDeclarations,
					moduleImports,
					semanticGraph?.buildResultCalls,
				),
			},
		];
	}

	const emitted = emitSymbolModuleNodes({
		symbol,
		moduleDeclarations,
		moduleImports,
		captureSlots,
		semanticGraph,
		renderData,
		omitAuthoredSource,
		sourceFileName,
		localNames,
		usesArgumentVector,
		quietTurnGlobals,
	});
	if (!emitted) return [];

	return [
		{
			symbolId: symbol.id,
			kind: symbol.kind,
			exportName: symbolExportName(symbol.id),
			source: emitted.code,
			...('readsAfterWrite' in symbol && symbol.readsAfterWrite
				? {
						symbolImports: symbol.readsAfterWrite.map(({ deriveSymbolId }) => ({
							symbolId: deriveSymbolId,
							localName: readAfterWriteDeriveName(deriveSymbolId),
						})),
					}
				: {}),
		},
	];
}

function callbackCaptureSlot(slot: CaptureSlot): boolean {
	return slot.routes.some(
		(route) =>
			route.kind === 'callback-route' ||
			route.kind === 'widget-callback-route' ||
			route.kind === 'callback-slot-route',
	);
}

// A slot this module already resolved to its own definition's node: the symbol
// dispatches through the graph itself rather than through a capture context it
// never receives.
function resolvedCallbackSlotRoute(
	slot: CaptureSlot,
): Extract<CaptureSlotRoute, { readonly kind: 'callback-slot-route' }> | undefined {
	return slot.routes.find((route) => route.kind === 'callback-slot-route');
}

function captureSlotMatchesRead(slot: CaptureSlot, read: LoweredStateRead): boolean {
	if (read.bindingId && slot.bindingId !== read.bindingId) return false;
	if (slot.sourceSpan && read.sourceSpan) {
		return (
			slot.sourceSpan.filename === read.sourceSpan.filename &&
			slot.sourceSpan.start === read.sourceSpan.start &&
			slot.sourceSpan.end === read.sourceSpan.end
		);
	}
	return slot.source === read.source;
}

function isValuePositionGraphRead(node: AnyNode, parent: AnyNode | undefined): boolean {
	if (node.type !== 'Identifier' || !parent) return true;

	if (parent.type === 'Property') {
		const key = parent.key as AnyNode | undefined;
		if (key === node && parent.computed !== true && parent.shorthand !== true) return false;
	}

	if (parent.type === 'MemberExpression' || parent.type === 'OptionalMemberExpression') {
		const property = parent.property as AnyNode | undefined;
		if (property === node && parent.computed !== true) return false;
	}

	return true;
}

function isGraphReadExpression(node: AnyNode): boolean {
	return (
		node.type === 'Identifier' ||
		node.type === 'MemberExpression' ||
		node.type === 'ChainExpression'
	);
}

// ---------------------------------------------------------------------------
// DOM-binding emission through the AST printer.
//
// `specs/framework/14-emission-codegen-migration.md`, stage 1, sketch item 2 —
// the last of the low-risk emitters. This band builds nodes and prints them
// through `emit-codegen.ts`; it calls nothing in the string-scanner band that
// invariant 5 keeps alive until the stage's final unit.
//
// It is not the wired path. `emitDomBindingModule` below still emits the
// spliced string the compiler ships, and `test/emit-dom-binding.test.ts` runs
// both over the same symbols and records exactly where the printed bytes differ
// from the spliced ones. The printer normalizes rather than preserves, so the
// two are behaviorally equal and not byte-equal, and invariant 2 makes the swap
// an owner-approved step rather than a side effect of this unit.
//
// This site synthesizes its whole module from render data — no authored text is
// spliced into it — so the emitted source map is non-null and names the authored
// file (invariant 3) but carries no segments. There is no honest mapping to
// carry: the emitted `context.value` is not the authored expression's text.
// ---------------------------------------------------------------------------

export type DomBindingEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'dom-update' }>;
	/** The authored file the binding was extracted from; names the map. */
	readonly sourceFileName: string;
	/** The value can be a loaded one, which a reload after a save paints again. */
	readonly mayBeLoaded: boolean;
};

type DomUpdateTarget = Extract<PlannedSymbol, { readonly kind: 'dom-update' }>['target'];
type DomTextTarget = Extract<DomUpdateTarget, { readonly kind: 'text' }>;

/**
 * Build the print input for a DOM-binding module.
 *
 * Split from the print so a test can run the determinism helper (invariant 7)
 * over the same tree the emitter would print, without emission paying for three
 * prints and two reparses per symbol in a real build.
 */
export function buildDomBindingEmission(input: DomBindingEmissionInput): EmissionPrintInput {
	const exportName = symbolExportName(input.symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: input.symbol.id,
	};

	const body = isPlainTextUpdateLeaf(input.symbol.target)
		? domTextLeafBody(exportName, input.symbol.hostNodeId)
		: [
				...(input.symbol.target.kind === 'text' &&
				(input.symbol.target.textNode !== undefined || input.symbol.target.sibling !== undefined)
					? [
							moduleImportNode({
								kind: 'named',
								...(input.symbol.target.textNode !== undefined
									? { localName: 'marklessTextNode', source: '@markless/web/fns/text-node' }
									: {
											localName: 'marklessSiblingText',
											source: '@markless/web/fns/sibling-text',
										}),
							}),
						]
					: []),
				exportNamedDeclarationNode(
					functionDeclarationNode(
						exportName,
						['context'],
						[returnStatementNode(domJournalEntryNode(input.symbol, input.mayBeLoaded))],
					),
				),
			];

	return {
		program: moduleProgramNode(body),
		source: input.symbol.source,
		outputFileName: `${exportName}.js`,
		site,
	};
}

/** The printed DOM-binding module, with its source map (invariant 3). */
export function emitDomBindingModuleNodes(input: DomBindingEmissionInput): EmittedModule {
	return printEmittedModule(buildDomBindingEmission(input));
}

/**
 * The one target shape that emits a runtime call instead of a journal entry.
 *
 * Stated separately from `emitDomBindingModule`'s inline condition rather than
 * extracted out of it: the string path stays byte-for-byte as it is until the
 * swap, so the two conditions are duplicated on purpose while parity is still
 * accumulating. `test/emit-dom-binding.test.ts` covers both branches on the
 * same fixtures, so a divergence between them fails a test rather than hiding.
 */
function isPlainTextUpdateLeaf(target: DomUpdateTarget): boolean {
	return (
		target.kind === 'text' &&
		target.prefix === undefined &&
		target.suffix === undefined &&
		target.trueValue === undefined &&
		target.falseValue === undefined &&
		target.textNode === undefined &&
		target.sibling === undefined
	);
}

function domTextLeafBody(exportName: string, hostNodeId: string): EmissionNode[] {
	return [
		moduleImportNode({
			kind: 'named',
			localName: 'marklessUpdateText',
			source: '@markless/web/fns/update-text',
		}),
		withLeadingBlockComment(
			exportNamedDeclarationNode(
				functionDeclarationNode(
					exportName,
					['context'],
					[
						returnStatementNode(
							callNode(identifierNode('marklessUpdateText'), [
								identifierNode('context'),
								literalNode(hostNodeId),
							]),
						),
					],
				),
			),
			' text update leaf marker: type: "setText" ',
		),
	];
}

// What a person changes on a form control: a write that may paint a loaded value names it, so a reload keeps a later edit.
const PERSON_EDITED: ReadonlySet<string> = new Set(['value', 'checked', 'selected']);

/** The AST twin of `domJournalEntryProperties`, property for property. */
function domJournalEntryNode(
	symbol: Extract<PlannedSymbol, { readonly kind: 'dom-update' }>,
	mayBeLoaded: boolean,
): EmissionNode {
	const locator = domLocatorNode(symbol.hostNodeId);
	const target = symbol.target;

	if (target.kind === 'text') {
		return objectNode([
			propertyNode('type', literalNode('setText')),
			propertyNode('locator', locator),
			propertyNode('value', textDomUpdateValueNode(target)),
			...(target.textNode !== undefined
				? [propertyNode('node', textNodeLocatorNode(target.textNode))]
				: target.sibling !== undefined
					? [propertyNode('node', siblingTextLocatorNode(target.sibling))]
					: []),
		]);
	}

	if (target.kind === 'property') {
		return objectNode([
			propertyNode('type', literalNode('setProp')),
			propertyNode('locator', locator),
			propertyNode('name', literalNode(target.name)),
			propertyNode('value', domUpdateValueNode()),
			...(mayBeLoaded && PERSON_EDITED.has(target.name)
				? [propertyNode('graphNodeId', optionalMemberNode(memberChainNode('context.domUpdate'), 'graphNodeId'))]
				: []),
		]);
	}

	if (target.kind === 'class') {
		return objectNode([
			propertyNode('type', literalNode('setAttr')),
			propertyNode('locator', locator),
			propertyNode('name', literalNode('class')),
			propertyNode('value', classDomUpdateValueNode(target)),
		]);
	}

	return objectNode([
		propertyNode('type', literalNode('setAttr')),
		propertyNode('locator', locator),
		propertyNode('name', literalNode(target.kind === 'style' ? 'style' : target.name)),
		propertyNode('value', domUpdateValueNode()),
	]);
}

/** `(host) => marklessTextNode(host, <textNode>)`. */
function textNodeLocatorNode(textNode: number): EmissionNode {
	const at = textNode < 0 ? unaryNode('-', literalNode(-textNode)) : literalNode(textNode);
	return arrowFunctionNode(
		['host'],
		callNode(identifierNode('marklessTextNode'), [identifierNode('host'), at]),
	);
}

/** `(host) => marklessSiblingText(host, <side>)`. */
function siblingTextLocatorNode(side: 'previous' | 'next'): EmissionNode {
	return arrowFunctionNode(
		['host'],
		callNode(identifierNode('marklessSiblingText'), [identifierNode('host'), literalNode(side)]),
	);
}

/** `context.domUpdate?.hostNodeId ?? "<hostNodeId>"`. */
function domLocatorNode(hostNodeId: string): EmissionNode {
	return logicalNode(
		'??',
		optionalMemberNode(memberChainNode('context.domUpdate'), 'hostNodeId'),
		literalNode(hostNodeId),
	);
}

/**
 * `context.value`, built fresh per use.
 *
 * A shared node object would appear at two places in one tree, which prints the
 * same but makes the tree a graph rather than a tree — every walker over it
 * (the TSRX assertion included) would then have to decide whether a second
 * visit is a cycle.
 */
function domUpdateValueNode(): EmissionNode {
	return memberChainNode('context.value');
}

/** The AST twin of dom-update.ts `classTargetValue`. */
function classDomUpdateValueNode(
	target: Extract<DomUpdateTarget, { readonly kind: 'class' }>,
): EmissionNode {
	const mapped = (): EmissionNode =>
		target.trueValue !== undefined && target.falseValue !== undefined
			? conditionalNode(
					domUpdateValueNode(),
					literalNode(target.trueValue),
					literalNode(target.falseValue),
				)
			: domUpdateValueNode();

	const leading = target.leadingClass;
	const constant = target.constantClass;
	if (leading === undefined && constant === undefined) return mapped();

	let composed =
		leading === undefined ? mapped() : binaryNode('+', literalNode(`${leading} `), mapped());
	if (constant !== undefined) composed = binaryNode('+', composed, literalNode(` ${constant}`));
	return conditionalNode(
		mapped(),
		composed,
		literalNode([leading, constant].filter(Boolean).join(' ')),
	);
}

/** The AST twin of `textDomUpdateValueSource`. */
function textDomUpdateValueNode(target: DomTextTarget): EmissionNode {
	const conditional = (): EmissionNode | null =>
		target.trueValue !== undefined && target.falseValue !== undefined
			? conditionalNode(
					domUpdateValueNode(),
					literalNode(target.trueValue),
					literalNode(target.falseValue),
				)
			: null;

	if (target.prefix === undefined && target.suffix === undefined) {
		return conditional() ?? domUpdateValueNode();
	}

	// The text path parenthesizes the conditional before reusing it twice; the
	// printer derives the parentheses the grammar needs, so none are built here.
	const base = (): EmissionNode => conditional() ?? domUpdateValueNode();

	return binaryNode(
		'+',
		binaryNode(
			'+',
			literalNode(target.prefix ?? ''),
			conditionalNode(
				binaryNode('==', base(), literalNode(null)),
				literalNode(''),
				callNode(identifierNode('String'), [base()]),
			),
		),
		literalNode(target.suffix ?? ''),
	);
}

// Nothing reads this export at runtime; consumer builds drop it rather than
// ship one authored-source string per symbol chunk.
function authoredSourceLines(source: string, omit: boolean): string[] {
	return omit ? [] : [`export const authoredSource = ${JSON.stringify(source)};`];
}

export function canEmitBehaviorModule(
	symbol: Extract<PlannedSymbol, { readonly kind: 'behavior' }>,
): boolean {
	if (symbol.moduleImport || symbol.moduleScopeFactory) return true;

	return isInlineFunctionSource(symbol.functionSource);
}

function isInlineFunctionSource(source: string): boolean {
	const trimmed = source.trim();
	if (trimmed.startsWith('function') || trimmed.startsWith('async function')) return true;

	return trimmed.includes('=>');
}

// ---------------------------------------------------------------------------
// Behavior emission through the AST printer.
//
// `specs/framework/14-emission-codegen-migration.md`, stage 1, sketch item 2.
// This band builds nodes and prints them through `emit-codegen.ts`. It calls
// nothing in the string-scanner band (`topLevelBinaryOperators` through
// `sourceReferencesIdentifier`), which invariant 5 keeps alive until the
// stage's final unit but which a migrated site may not call. The behavior
// emitter never reached that band in the first place: its only authored input
// is `functionSource`, which the text path splices whole.
//
// It is not yet the wired path. `emitBehaviorModule` above still produces the
// bytes the compiler ships; `test/emit-behavior.test.ts` runs both paths over
// the same inputs and records where the printed bytes differ from the spliced
// ones. The printer normalizes rather than preserves, so the two are
// behaviorally equal and not byte-equal, and invariant 2 makes the swap an
// owner-approved step rather than a side effect of this unit.
// ---------------------------------------------------------------------------

export type BehaviorEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'behavior' }>;
	readonly omitAuthoredSource: boolean;
	/** The authored file the behavior was extracted from; names the map. */
	readonly sourceFileName: string;
	/**
	 * The authored file's module-scope declarations, as `emitSymbolModules`
	 * projects them.
	 *
	 * A behavior module is fetched and evaluated on its own, so a same-file
	 * module-scope `const`/`function`/`class` the attached factory names is not in
	 * scope there unless this emitter carries it across. Omitted means none, which
	 * is what a caller holding only one symbol's source can say.
	 */
	readonly moduleDeclarations?: readonly string[];
	/**
	 * The authored file's imports, as the semantic graph collected them.
	 *
	 * Only consulted for a carried declaration's own free names: the symbol's own
	 * `moduleImport` was selected against the factory, so an import only the
	 * carried declaration needs is not it. A module that carries no declaration
	 * emits exactly the imports it did before.
	 */
	readonly moduleImports?: readonly SemanticModuleImport[];
	/** The calls the build ran ahead of time; omitted means none. */
	readonly buildResultCalls?: ReadonlyArray<BuildResultCall>;
};

/**
 * Build the print input for a behavior module.
 *
 * Split from the print so a test can run the determinism helper (invariant 7)
 * over the same tree the emitter would print, without emission paying for three
 * prints and two reparses per symbol in a real build.
 */
export function buildBehaviorEmission(input: BehaviorEmissionInput): EmissionPrintInput {
	const exportName = symbolExportName(input.symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: input.symbol.id,
	};

	const inputCount = input.symbol.inputSources.length;
	const carried = behaviorModuleScopeCarry(input);
	const projection = carried.projection;
	const factoryReferences = deriveReferencedIdentifierNames(projection.functionExpression);
	const imports = dedupeModuleImports([
		...(input.symbol.moduleImport ? [input.symbol.moduleImport] : []),
		...(input.moduleImports ?? []).filter(
			(moduleImport) =>
				factoryReferences.has(moduleImport.localName) ||
				carried.declarationReferences.has(moduleImport.localName),
		),
	]);

	const body: EmissionNode[] = [
		...imports.map((moduleImport) =>
			moduleImportNode({
				kind: moduleImport.kind,
				localName: moduleImport.localName,
				importedName: moduleImport.importedName,
				source: moduleImport.source,
			}),
		),
		...carried.declarationStatements,
		...(input.omitAuthoredSource
			? []
			: [
					exportNamedDeclarationNode(
						constDeclarationNode('authoredSource', literalNode(input.symbol.source)),
					),
				]),
		exportNamedDeclarationNode(
			constDeclarationNode(
				'behaviorFunctionSource',
				literalNode(input.symbol.functionSource),
			),
		),
		exportNamedDeclarationNode(
			constDeclarationNode(
				'behaviorInputSources',
				stringArrayNode(input.symbol.inputSources),
			),
		),
		exportNamedDeclarationNode(
			functionDeclarationNode(
				exportName,
				['context'],
				[
					constDeclarationNode('inputs', behaviorInputsExpression(inputCount)),
					constDeclarationNode(
						'behavior',
						inputCount > 0 || input.symbol.callsFactory
							? callNode(projection.functionExpression, [
									spreadNode(identifierNode('inputs')),
								])
							: projection.functionExpression,
					),
					returnStatementNode(
						callNode(identifierNode('behavior'), [memberChainNode('context.element')]),
					),
				],
			),
		),
	];

	return {
		program: moduleProgramNode(body),
		source: projection.source,
		outputFileName: `${exportName}.js`,
		site,
	};
}

/** The printed behavior module, with its source map (invariant 3). */
export function emitBehaviorModuleNodes(input: BehaviorEmissionInput): EmittedModule {
	return printEmittedModule(buildBehaviorEmission(input));
}

/**
 * `context.behaviorInputs ?? new Array(n).fill(undefined)`, or `[]` when the
 * behavior takes no inputs — the two forms the text path writes today.
 *
 * The zero-input form is a separate branch rather than `new Array(0).fill(...)`
 * because the text path emits a literal `[]` there, and this band's job is to
 * reproduce that behavior, not to improve on it.
 */
function behaviorInputsExpression(inputCount: number): EmissionNode {
	if (inputCount === 0) return arrayNode([]);

	return logicalNode(
		'??',
		memberChainNode('context.behaviorInputs'),
		callNode(memberNode(newNode(identifierNode('Array'), [literalNode(inputCount)]), 'fill'), [
			identifierNode('undefined'),
		]),
	);
}

type BehaviorProjection = {
	/** The one text every printed node carries an offset into. */
	readonly source: string;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly functionExpression: EmissionNode;
};

/**
 * Parse the selected module-scope declarations and the authored behavior factory
 * together, once.
 *
 * The factory is parenthesized so it parses as an expression statement in every
 * authored form — a `function` at statement start would otherwise be a
 * declaration, and the text path wraps it in parentheses for the same reason
 * (`callableBehaviorFunctionSource`). `preserveParens: false` then drops the
 * wrapper, and the printer re-derives whatever parentheses calling the factory
 * actually needs.
 *
 * A declaration list that does not reparse into exactly one statement each is
 * refused rather than emitted: the caller's fallback is the module it would have
 * built before this carry existed. With no declarations the refusal is the
 * original "factory source must be a single expression" check, unchanged.
 */
function behaviorProjection(
	functionSource: string,
	filename: string,
	declarations: readonly string[] = [],
	buildResultCalls?: ReadonlyArray<BuildResultCall>,
): BehaviorProjection {
	const projection = declarationCarryProjection(
		declarations,
		functionSource,
		filename,
		'behavior',
	);
	if (projection.declarationStatements.length !== declarations.length) {
		throw new Error(
			'symbol-modules: behavior emission expected its projected source to be its declarations and a single expression',
		);
	}

	replaceBuildResultCalls(projection.expression, projection.source, buildResultCalls);
	return {
		source: projection.source,
		declarationStatements: projection.declarationStatements,
		functionExpression: projection.expression,
	};
}

/**
 * The behavior factory, the module-scope declarations it needs, and the free
 * names those declarations bring with them.
 *
 * Same two-pass shape as `eventHandlerModuleScopeCarry` and
 * `syncComputedDeriveModuleScopeCarry`. The behavior factory is spliced whole
 * rather than lowered, so the first pass is just its own parse and the names it
 * mentions are the seed; only a non-empty answer costs a second parse, and that
 * one parses declarations and factory as ONE text so every node's `start`/`end`
 * indexes the string the print site names — which is what keeps the map honest.
 */
function behaviorModuleScopeCarry(input: BehaviorEmissionInput): {
	readonly projection: BehaviorProjection;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly declarationReferences: ReadonlySet<string>;
} {
	const projection = behaviorProjection(
		input.symbol.functionSource,
		input.sourceFileName,
		[],
		input.buildResultCalls,
	);
	const empty = {
		projection,
		declarationStatements: [] as ReadonlyArray<EmissionNode>,
		declarationReferences: new Set<string>() as ReadonlySet<string>,
	};

	const declarations = input.moduleDeclarations ?? [];
	if (declarations.length === 0) return empty;

	const reached = new Set(
		referencedModuleDeclarations(
			deriveReferencedIdentifierNames(projection.functionExpression),
			declarations,
			input.sourceFileName,
		),
	);
	if (reached.size === 0) return empty;
	// Authored order, not reachability order: reachability finds `const nav = new
	// Nav()` before it finds `class Nav`, and emitting them that way runs the
	// constructor while the class binding is still in its temporal dead zone.
	const selected = declarations.filter((declaration) => reached.has(declaration));

	let carried: BehaviorProjection;
	try {
		carried = behaviorProjection(
			input.symbol.functionSource,
			input.sourceFileName,
			selected,
			input.buildResultCalls,
		);
	} catch {
		// A text that will not reparse into the same shape leaves the module exactly
		// as it was before this carry existed, rather than emitting a half-bound one.
		return empty;
	}

	return {
		projection: carried,
		declarationStatements: carried.declarationStatements,
		declarationReferences: deriveReferencedIdentifierNames(carried.declarationStatements),
	};
}

// ---------------------------------------------------------------------------
// State-initializer emission through the AST printer.
//
// `specs/framework/14-emission-codegen-migration.md`, stage 1, sketch item 2.
// This band builds nodes and prints them through `emit-codegen.ts`. It reaches
// into nothing in the string-scanner band (lines "topLevelBinaryOperators
// through sourceReferencesIdentifier"), which invariant 5 keeps alive until the
// stage's final unit but which a migrated site may not call.
//
// It is not yet the wired path. `test/emit-state-initializer.test.ts` runs both
// paths over the same inputs and records exactly where the printed bytes differ
// from the spliced ones; the printer normalizes, so the two are behaviorally
// equal and not byte-equal, and invariant 2 makes the swap an owner-approved
// step rather than a side effect of this unit.
// ---------------------------------------------------------------------------

/** A component prop or graph value the initializer reads, before it becomes a graph read. */
export type StateInitializerPropRead = {
	readonly localName: string;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
	/** The authored expression a destructuring default supplies, when it has one. */
	readonly defaultSource?: string;
};

export type StateInitializerEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'state-initializer' }>;
	readonly moduleDeclarations: readonly string[];
	readonly moduleImports: readonly SemanticModuleImport[];
	readonly propReads: ReadonlyArray<StateInitializerPropRead>;
	readonly omitAuthoredSource: boolean;
	/** The authored file the initializer was extracted from; names the map. */
	readonly sourceFileName: string;
};

/**
 * Build the print input for a state-initializer module.
 *
 * Split from the print so a test can run the determinism helper (invariant 7)
 * over the same tree the emitter would print, without emission paying for three
 * prints and two reparses per symbol in a real build.
 */
export function buildStateInitializerEmission(
	input: StateInitializerEmissionInput,
): EmissionPrintInput {
	const exportName = symbolExportName(input.symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: input.symbol.id,
	};

	const declarations = referencedModuleDeclarationSources(
		input.symbol.source,
		input.moduleDeclarations,
		input.sourceFileName,
		new Set(input.propReads.map((read) => read.localName)),
	);
	const projection = stateInitializerProjection(
		declarations,
		input.symbol.source,
		input.sourceFileName,
	);
	// The prop defaults are spliced after the projection is built, so their names
	// are added here rather than read off it.
	const referencedNames = new Set([
		...referencedIdentifierNames(projection.program as unknown as AnyNode),
		...splicedSourceReferencedNames(
			propReadDefaultSources(input.propReads),
			input.sourceFileName,
		),
	]);
	const imports = dedupeModuleImports([
		...(input.symbol.moduleImports ?? []),
		...input.moduleImports.filter((moduleImport) =>
			referencedNames.has(moduleImport.localName),
		),
	]);

	const body: EmissionNode[] = [
		...imports.map((moduleImport) =>
			moduleImportNode({
				kind: moduleImport.kind,
				localName: moduleImport.localName,
				importedName: moduleImport.importedName,
				source: moduleImport.source,
			}),
		),
		...projection.declarationStatements,
		...(input.omitAuthoredSource
			? []
			: [
					exportNamedDeclarationNode(
						constDeclarationNode('authoredSource', literalNode(input.symbol.source)),
					),
				]),
		exportNamedDeclarationNode(
			functionDeclarationNode(exportName, input.propReads.length > 0 ? ['context'] : [], [
				...input.propReads.flatMap((propRead) =>
					stateInitializerPropReadStatements(propRead, input.sourceFileName),
				),
				returnStatementNode(projection.initializerExpression),
			]),
		),
	];

	return {
		program: moduleProgramNode(body),
		source: projection.source,
		outputFileName: `${exportName}.js`,
		site,
	};
}

/** The printed state-initializer module, with its source map (invariant 3). */
export function emitStateInitializerModuleNodes(
	input: StateInitializerEmissionInput,
): EmittedModule {
	return printEmittedModule(buildStateInitializerEmission(input));
}

// ---------------------------------------------------------------------------
// Shared-seed emission through the AST printer.
//
// A component body assigning into its shared instance (`s.disabled =
// props.disabled`) seeds that component's own instance. The seed replaces the
// node's whole value, so a property assignment returns the current value with
// that property merged in: the factory initial survives every field the body did
// not assign and is overwritten by every field it did.
// ---------------------------------------------------------------------------

/**
 * The seed VALUE cannot name a module-scope binding — `isUnloweredSharedSeed` in
 * `state-lowering.ts` refuses anything but this component's prop locals and the
 * six literal keywords — but a prop DEFAULT spliced beside it can, and that text
 * is scanned for imports here rather than at plan time, where only the value
 * source is known. A same-file declaration a default names is still uncarried and
 * is refused by `unresolvedGraphReferences` instead.
 */
export type SharedSeedEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'shared-seed' }>;
	readonly propReads: ReadonlyArray<StateInitializerPropRead>;
	/** Every import this file declares; the ones the spliced text names are carried. */
	readonly moduleImports?: readonly SemanticModuleImport[];
	/** The authored file the seed was extracted from; names the map. */
	readonly sourceFileName: string;
};

export function buildSharedSeedEmission(input: SharedSeedEmissionInput): EmissionPrintInput {
	const exportName = symbolExportName(input.symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: input.symbol.id,
	};

	const splicedNames = splicedSourceReferencedNames(
		propReadDefaultSources(input.propReads),
		input.sourceFileName,
	);
	const imports = dedupeModuleImports([
		...(input.symbol.moduleImports ?? []),
		...(input.moduleImports ?? []).filter((moduleImport) =>
			splicedNames.has(moduleImport.localName),
		),
	]);
	const seedLocal = 'marklessSharedSeed';
	// A callback slot's value is the composing edge's own answer, handed to this
	// root among its props; there is no authored expression to read.
	if (input.symbol.callbackSlotPropName !== undefined) {
		return {
			program: moduleProgramNode([
				exportNamedDeclarationNode(
					functionDeclarationNode(
						exportName,
						['context'],
						[
							returnStatementNode(
								callNode(memberChainNode('context.graph.read'), [
									literalNode(PROTOCOL_PROPS_GRAPH_NODE_ID),
									stringArrayNode([
										SSR_CALLBACKS_PROP_NAME,
										input.symbol.callbackSlotPropName,
									]),
								]),
							),
						],
					),
				),
			]),
			source: input.symbol.source,
			outputFileName: `${exportName}.js`,
			site,
		};
	}
	const body: EmissionNode[] = [
		...imports.map((moduleImport) =>
			moduleImportNode({
				kind: moduleImport.kind,
				localName: moduleImport.localName,
				importedName: moduleImport.importedName,
				source: moduleImport.source,
			}),
		),
		exportNamedDeclarationNode(
			functionDeclarationNode(
				exportName,
				['context'],
				[
					...input.propReads.flatMap((propRead) =>
						stateInitializerPropReadStatements(propRead, input.sourceFileName),
					),
					constDeclarationNode(
						seedLocal,
						expressionFromSource(input.symbol.source, input.sourceFileName),
					),
					returnStatementNode(
						sharedSeedValueNode(
							() =>
								callNode(memberChainNode('context.graph.read'), [
									literalNode(input.symbol.graphNodeId),
									stringArrayNode([]),
								]),
							input.symbol.path,
							identifierNode(seedLocal),
						),
					),
				],
			),
		),
	];

	return {
		program: moduleProgramNode(body),
		source: input.symbol.source,
		outputFileName: `${exportName}.js`,
		site,
	};
}

// `read` is a factory because the same read appears twice per level - once
// spread, once as the object the next level reads through - and a node is not
// shared between two tree positions.
function sharedSeedValueNode(
	read: () => EmissionNode,
	path: ReadonlyArray<string>,
	value: EmissionNode,
): EmissionNode {
	const [head, ...rest] = path;
	if (head === undefined) return value;
	const nested = sharedSeedValueNode(
		() => optionalComputedMemberNode(read(), literalNode(head)),
		rest,
		value,
	);
	return objectNode([spreadNode(read()), stringKeyPropertyNode(head, nested)]);
}

/** The printed shared-seed module, with its source map (invariant 3). */
export function emitSharedSeedModuleNodes(input: SharedSeedEmissionInput): EmittedModule {
	return printEmittedModule(buildSharedSeedEmission(input));
}

type StateInitializerProjection = {
	/** The one text every printed node carries an offset into. */
	readonly source: string;
	readonly program: unknown;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly initializerExpression: EmissionNode;
};

/**
 * Parse the selected module-scope declarations and the initializer expression
 * together, once.
 *
 * One parse matters for the source map: a node's `start`/`end` index the text it
 * was parsed from, so declarations parsed separately from the initializer would
 * carry offsets into two different strings and the map would attribute one of
 * them to positions in the other. The initializer is parenthesized so it parses
 * as an expression statement in every authored form (an object literal at
 * statement start would otherwise be a block); `preserveParens: false` then
 * drops the wrapper, and the printer re-derives whatever parentheses the
 * expression actually needs.
 */
function stateInitializerProjection(
	declarations: readonly string[],
	initializerSource: string,
	filename: string,
): StateInitializerProjection {
	const projection = declarationCarryProjection(
		declarations,
		initializerSource,
		filename,
		'state-initializer',
	);

	return {
		source: projection.source,
		program: projection.program,
		declarationStatements: projection.declarationStatements,
		initializerExpression: projection.expression,
	};
}

type DeclarationCarryProjection = {
	/** The one text every printed node carries an offset into. */
	readonly source: string;
	readonly program: unknown;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly expression: EmissionNode;
};

/**
 * The one parse every "carry the module-scope declarations an authored
 * expression needs" emitter shares.
 *
 * The state-initializer band, the behavior band, and — through their own
 * variants — the derive and handler bands all need the same two things from one
 * text: the declaration statements to place at module scope, and the authored
 * expression to place inside the exported function. `label` only names the band
 * in the two errors, so each site's message reads as its own.
 */
function declarationCarryProjection(
	declarations: readonly string[],
	expressionSource: string,
	filename: string,
	label: string,
): DeclarationCarryProjection {
	const source = [...declarations, `(${expressionSource});`].join('\n');
	const { program, errors } = parseEmissionSource(source, filename, 'ts');
	if (errors.length > 0) {
		throw new Error(
			`symbol-modules: ${label} emission could not parse its projected source (${errors
				.map((error) => error.message)
				.join('; ')})`,
		);
	}

	const statements = asNodes((program as unknown as AnyNode).body);
	const last = statements.at(-1);
	if (!last || last.type !== 'ExpressionStatement' || !isNode(last.expression)) {
		throw new Error(
			`symbol-modules: ${label} emission expected its projected source to end in an expression statement`,
		);
	}

	return {
		source,
		program,
		declarationStatements: statements.slice(0, -1) as unknown as ReadonlyArray<EmissionNode>,
		expression: last.expression as unknown as EmissionNode,
	};
}

/**
 * `const <local> = context.graph.read("<id>", [...])`.
 *
 * Built directly rather than through the foundation's `graphReadCall`, which
 * omits the path argument on an empty path. The text this replaces always
 * passes the array, so passing it keeps the call shape unchanged.
 */
function stateInitializerPropReadStatements(
	propRead: StateInitializerPropRead,
	sourceFileName: string,
): EmissionNode[] {
	const read = callNode(memberChainNode('context.graph.read'), [
		literalNode(propRead.graphNodeId),
		stringArrayNode(propRead.path),
	]);
	if (propRead.defaultSource === undefined) {
		return [constDeclarationNode(propRead.localName, read)];
	}

	// A destructuring default runs only for an undefined prop, so the read is
	// compared, not coalesced.
	const passed = `marklessProp_${propRead.localName}`;
	return [
		constDeclarationNode(passed, read),
		constDeclarationNode(
			propRead.localName,
			conditionalNode(
				binaryNode('===', identifierNode(passed), identifierNode('undefined')),
				expressionFromSource(propRead.defaultSource, sourceFileName),
				identifierNode(passed),
			),
		),
	];
}

/**
 * One authored expression, parsed as a node the printer can place.
 *
 * Parenthesized so every authored form parses as an expression statement, the
 * same reason `behaviorProjection` wraps its factory; `preserveParens: false`
 * drops the wrapper and the printer re-derives whatever parentheses the
 * position actually needs.
 */
// `__MARKLESS_DEV_ENABLED__` folds to false in a production build, so the branch it guards ships no code.
function devEnabledNode(): EmissionNode {
	return logicalNode(
		'||',
		binaryNode(
			'===',
			unaryNode('typeof', identifierNode('__MARKLESS_DEV_ENABLED__')),
			literalNode('undefined'),
		),
		identifierNode('__MARKLESS_DEV_ENABLED__'),
	);
}

function expressionFromSource(source: string, filename: string): EmissionNode {
	const { program, errors } = parseEmissionSource(`(${source});`, filename, 'ts');
	const statements = asNodes((program as unknown as AnyNode).body);
	const last = statements.at(-1);
	if (
		errors.length > 0 ||
		statements.length !== 1 ||
		!last ||
		last.type !== 'ExpressionStatement' ||
		!isNode(last.expression)
	) {
		throw new Error(
			`symbol-modules: emission expected a single expression, got ${JSON.stringify(source)}`,
		);
	}
	return last.expression as unknown as EmissionNode;
}

/**
 * The prop and graph-value reads a state initializer needs, as data.
 *
 * It decides which names the initializer mentions from the parsed tree rather
 * than from a text scan, because the scan lives in the band a migrated site may
 * not call.
 */
export function stateInitializerReads(
	symbol: Extract<PlannedSymbol, { readonly kind: 'state-initializer' }>,
	semanticGraph: SymbolModulesInput['semanticGraph'],
	renderData: SymbolModulesInput['renderData'],
	sourceFileName: string,
): StateInitializerPropRead[] {
	if (!semanticGraph) return [];
	const componentName =
		semanticGraph.localDeclarations.find(
			(declaration) => declaration.scope === 'component' && declaration.name === symbol.name,
		)?.componentName ?? renderData?.root?.componentName;
	if (!componentName) return [];

	const propReads = componentPropReads(componentName, symbol.source, semanticGraph, sourceFileName);
	const propLocals = new Set(propReads.map((read) => read.localName));
	const referenced = initializerReferencedNames(symbol.source, sourceFileName);
	// This component's and the module's own state, storage() and sync computed() cells, which the graph already holds by the time this runs.
	const graphReads = semanticGraph.graphBindings.flatMap((binding) =>
		(binding.kind === 'state' || (binding.kind === 'computed' && binding.async !== true)) &&
		(binding.componentName === componentName || binding.componentName === undefined) &&
		binding.sharedDefinitionId === undefined &&
		binding.id !== symbol.graphNodeId &&
		referenced.has(binding.name) &&
		!propLocals.has(binding.name)
			? [{ localName: binding.name, graphNodeId: binding.id, path: [] }]
			: [],
	);
	return [...propReads, ...graphReads];
}

/**
 * The prop locals one component's authored expression names, each as the graph
 * read the rendering instance answers with its own props.
 */
export function componentPropReads(
	componentName: string,
	source: string,
	semanticGraph: SymbolModulesInput['semanticGraph'],
	sourceFileName: string,
): StateInitializerPropRead[] {
	if (!semanticGraph) return [];
	const propBinding = semanticGraph.graphBindings.find(
		(binding) => binding.kind === 'prop' && binding.componentName === componentName,
	);
	if (!propBinding) return [];

	const referenced = initializerReferencedNames(source, sourceFileName);
	if (propBinding.id !== 'prop:props') {
		return referenced.has(propBinding.name)
			? [{ localName: propBinding.name, graphNodeId: propBinding.id, path: [] }]
			: [];
	}

	return semanticGraph.componentPropBindings.flatMap((binding) =>
		binding.componentName === componentName && referenced.has(binding.localName)
			? [
					{
						localName: binding.localName,
						graphNodeId: 'prop:props',
						path: binding.propPath,
						...(binding.defaultSource === undefined
							? {}
							: { defaultSource: binding.defaultSource }),
					},
				]
			: [],
	);
}

/**
 * The module-scope declarations the initializer transitively needs, in the order
 * they were written: `referencedModuleDeclarations` entered from the names the
 * initializer reads.
 */
function referencedModuleDeclarationSources(
	initializerSource: string,
	declarations: readonly string[],
	filename: string,
	graphReadLocals: ReadonlySet<string>,
): string[] {
	// A name the function body binds to a graph read is not a reference to the module declaration it shadows.
	return referencedModuleDeclarations(
		new Set(
			[...initializerReferencedNames(initializerSource, filename)].filter(
				(name) => !graphReadLocals.has(name),
			),
		),
		declarations,
		filename,
	);
}

/**
 * The same transitive selection, entered from a reference set a caller already
 * holds rather than from an expression source.
 *
 * An event handler reaches the selection this way: its emitted body is built
 * before the module declarations are chosen, and it is the *emitted* body that
 * decides which names are still free. A name the lowering turned into a
 * `context.graph.read(...)` is no longer a reference to a module binding, so
 * selecting from the authored text instead would pull declarations the module
 * does not need.
 */
function referencedModuleDeclarations(
	seedReferences: ReadonlySet<string>,
	declarations: readonly string[],
	filename: string,
): string[] {
	const references = new Set(seedReferences);
	const remaining = declarations.map((declaration) => ({
		declaration,
		...moduleDeclarationNames(declaration, filename),
	}));

	const selected = new Set<string>();
	let changed = true;
	while (changed) {
		changed = false;
		for (let index = 0; index < remaining.length; index += 1) {
			const candidate = remaining[index]!;
			if (!candidate.names.some((name) => references.has(name))) continue;
			selected.add(candidate.declaration);
			for (const name of candidate.references) references.add(name);
			remaining.splice(index, 1);
			index -= 1;
			changed = true;
		}
	}
	// Authored order: reachability finds a subclass before the class it extends, which is still in its temporal dead zone.
	return declarations.filter((declaration) => selected.has(declaration));
}

const moduleDeclarationNamesMemo = createSourceMemo<{
	readonly names: ReadonlyArray<string>;
	readonly references: ReadonlySet<string>;
}>(2048);

function moduleDeclarationNames(declaration: string, filename: string) {
	return moduleDeclarationNamesMemo(filename, declaration, () => {
		const parsed = parseEmissionSource(declaration, filename, 'ts')
			.program as unknown as AnyNode;
		return {
			names: declaredStatementNames(parsed),
			references: referencedIdentifierNames(parsed),
		};
	});
}

const initializerReferencedNamesMemo = createSourceMemo<ReadonlySet<string>>(2048);

function initializerReferencedNames(
	initializerSource: string,
	filename: string,
): ReadonlySet<string> {
	return initializerReferencedNamesMemo(filename, initializerSource, () =>
		referencedIdentifierNames(
			parseEmissionSource(`(${initializerSource});`, filename, 'ts')
				.program as unknown as AnyNode,
		),
	);
}

/**
 * The destructuring defaults a prop read splices into the emitted module.
 *
 * These are authored expressions the module evaluates, so whatever they name has
 * to travel with them — and they are NOT part of the symbol's own source, which
 * is the only text the plan scanned when it chose the imports to carry.
 */
function propReadDefaultSources(
	propReads: ReadonlyArray<StateInitializerPropRead>,
): readonly string[] {
	return propReads.flatMap((propRead) =>
		propRead.defaultSource === undefined ? [] : [propRead.defaultSource],
	);
}

/** The identifiers a set of spliced authored expressions names, parsed once each. */
function splicedSourceReferencedNames(
	sources: readonly string[],
	filename: string,
): ReadonlySet<string> {
	const names = new Set<string>();
	for (const source of sources) {
		for (const name of initializerReferencedNames(source, filename)) names.add(name);
	}
	return names;
}

/** The names a parsed module's top-level declarations bind. */
function declaredStatementNames(program: AnyNode): string[] {
	return asNodes(program.body).flatMap((statement) => {
		if (statement.type === 'VariableDeclaration') {
			const names = new Set<string>();
			for (const declarator of asNodes(statement.declarations)) {
				collectPatternNames(declarator.id, names);
			}
			return [...names];
		}
		const id = statement.id;
		return isNode(id) && id.type === 'Identifier' && typeof id.name === 'string'
			? [id.name]
			: [];
	});
}

/**
 * Every identifier the tree mentions, excluding a non-computed member's
 * property name.
 *
 * That one exclusion is what `sourceReferencesIdentifier` approximates by
 * refusing a match preceded by a lone `.`; the tree states it exactly. Binding
 * positions are deliberately included, matching the text path, which appends a
 * selected declaration's whole source to the haystack.
 */
function referencedIdentifierNames(root: AnyNode): Set<string> {
	const names = new Set<string>();
	const seen = new Set<object>();
	const stack: AnyNode[] = [root];

	while (stack.length > 0) {
		const node = stack.pop()!;
		if (seen.has(node)) continue;
		seen.add(node);

		if (node.type === 'Identifier' && typeof node.name === 'string') names.add(node.name);

		const skipProperty = node.type === 'MemberExpression' && node.computed !== true;
		for (const [key, value] of Object.entries(node)) {
			if (key === 'parent' || key === 'loc' || key === 'range') continue;
			if (skipProperty && key === 'property') continue;
			if (Array.isArray(value)) {
				for (const item of value) if (isNode(item)) stack.push(item);
				continue;
			}
			if (isNode(value)) stack.push(value);
		}
	}

	return names;
}

/**
 * The AST path's import dedupe. Same key as `uniqueModuleImports`, which sits
 * inside the scanner band a migrated site may not call.
 *
 * Every band's carry funnels through this or its twin, which is why the
 * type-only drop lives here rather than at each of the six selection sites.
 */
function dedupeModuleImports(
	moduleImports: ReadonlyArray<SemanticModuleImport>,
): ReadonlyArray<SemanticModuleImport> {
	const seen = new Set<string>();
	const unique: SemanticModuleImport[] = [];

	for (const moduleImport of valueModuleImports(moduleImports)) {
		const key = [
			moduleImport.kind,
			moduleImport.localName,
			moduleImport.importedName ?? '',
			moduleImport.source,
		].join('\0');
		if (seen.has(key)) continue;

		seen.add(key);
		unique.push(moduleImport);
	}

	return unique;
}

// ---------------------------------------------------------------------------
// Sync computed derive emission — migrated to AST construction plus the printer
// per `specs/framework/14-emission-codegen-migration.md` stage 1, sketch item 2.
//
// The authored derive function is parsed once, its dependency reads are
// rewritten by *node identity* (invariant 6) rather than by span arithmetic over
// the authored text, and the exported wrapper is printed through
// `emit-codegen.ts` — which applies the TSRX-node assertion (invariant 4) and
// the non-null source-map guard (invariant 3) at this site.
//
// The module frame around the printed function (imports, the `authoredSource`
// export, the blank-line layout) is still assembled from lines. That is
// deliberate: those pieces are produced by helpers shared with emitters this
// unit does not own, and printing the whole module as one program would drop the
// authored blank lines the printer does not preserve — a byte change beyond the
// indentation difference this migration is scoped to.
// ---------------------------------------------------------------------------

/**
 * The authored derive source is a function *expression* (`() => ...`,
 * `function () { ... }`), which is not a module on its own — an anonymous
 * `function () {}` at statement position is a syntax error. Wrapping it in a
 * declarator makes it parseable without changing the text of the function
 * itself, so a dependency's authored `source` still matches the wrapped text
 * exactly.
 */
const DERIVE_SOURCE_PREFIX = 'const __marklessSyncComputedDerive = (\n';
const DERIVE_SOURCE_SUFFIX = '\n);';
const DERIVE_SOURCE_FILENAME = 'markless-sync-computed-derive.ts';

/**
 * The print input for one derive module's exported function.
 *
 * Exported so the site's focused test can run the foundation's determinism
 * helper (invariant 7: print twice, then reparse and reprint) against the exact
 * tree production builds.
 */
export function syncComputedDeriveEmissionInput(
	symbol: Extract<PlannedSymbol, { readonly kind: 'sync-computed-derive' }>,
	captureSlots: ReadonlyArray<CaptureSlot>,
	moduleDeclarations: readonly string[] = [],
): EmissionPrintInput {
	return syncComputedDeriveEmission(symbol, captureSlots, moduleDeclarations).input;
}

/**
 * The derive body, the module-scope declarations it needs, and the text both
 * were parsed from.
 *
 * Same two-pass shape as `eventHandlerModuleScopeCarry`, and for the same
 * reasons. Which declarations the module needs is a question about the *emitted*
 * body — a name the lowering turned into a `context.graph.read(...)` is no
 * longer a reference to a module binding — so the body is built once to ask it,
 * and only a non-empty answer costs a second parse. Declarations and derive are
 * reparsed as ONE text so every node's `start`/`end` indexes the string the
 * print site names, which is what keeps the source map honest.
 */
function syncComputedDeriveModuleScopeCarry(
	symbol: Extract<PlannedSymbol, { readonly kind: 'sync-computed-derive' }>,
	captureSlots: ReadonlyArray<CaptureSlot>,
	moduleDeclarations: readonly string[],
	buildResultCalls?: ReadonlyArray<BuildResultCall>,
): {
	readonly wrappedSource: string;
	readonly statements: ReadonlyArray<EmissionNode>;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
} {
	const bare = `${DERIVE_SOURCE_PREFIX}${symbol.source}${DERIVE_SOURCE_SUFFIX}`;
	const firstPass = syncComputedDeriveStatements(symbol, captureSlots, bare, buildResultCalls);
	const empty = {
		wrappedSource: bare,
		statements: firstPass.statements,
		declarationStatements: [] as ReadonlyArray<EmissionNode>,
	};
	if (moduleDeclarations.length === 0) return empty;

	const reached = new Set(
		referencedModuleDeclarations(
			deriveReferencedIdentifierNames(firstPass.statements),
			moduleDeclarations,
			DERIVE_SOURCE_FILENAME,
		),
	);
	if (reached.size === 0) return empty;
	// Authored order, not reachability order: reachability finds `const rate =
	// new Rate()` before it finds `class Rate`, and emitting them that way runs
	// the constructor while the class binding is still in its temporal dead zone.
	const selected = moduleDeclarations.filter((declaration) => reached.has(declaration));

	const carriedSource = `${selected.join('\n')}\n${bare}`;
	const carried = syncComputedDeriveStatements(
		symbol,
		captureSlots,
		carriedSource,
		buildResultCalls,
	);
	// A text that will not reparse into the same shape leaves the module exactly
	// as it was before this carry existed, rather than emitting a half-bound one.
	if (carried.declarationStatements.length !== selected.length) return empty;

	return {
		wrappedSource: carriedSource,
		statements: carried.statements,
		declarationStatements: carried.declarationStatements,
	};
}

function syncComputedDeriveEmission(
	symbol: Extract<PlannedSymbol, { readonly kind: 'sync-computed-derive' }>,
	captureSlots: ReadonlyArray<CaptureSlot>,
	moduleDeclarations: readonly string[],
	buildResultCalls?: ReadonlyArray<BuildResultCall>,
): {
	readonly input: EmissionPrintInput;
	readonly statements: ReadonlyArray<EmissionNode>;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
} {
	const exportName = symbolExportName(symbol.id);
	const carried = syncComputedDeriveModuleScopeCarry(
		symbol,
		captureSlots,
		moduleDeclarations,
		buildResultCalls,
	);
	const { wrappedSource, statements, declarationStatements } = carried;

	const input: EmissionPrintInput = {
		program: {
			type: 'Program',
			sourceType: 'module',
			body: [
				...declarationStatements,
				{
					type: 'ExportNamedDeclaration',
					specifiers: [],
					source: null,
					declaration: {
						type: 'FunctionDeclaration',
						id: identifierNode(exportName),
						async: false,
						generator: false,
						params: [identifierNode('context')],
						body: { type: 'BlockStatement', body: statements },
					},
				},
			],
		},
		// The tree's offsets are offsets into the wrapped text, so the map is
		// built against that text. Naming the *authored* file at every print site
		// is the separate source-map wiring unit in the campaign sketch.
		source: wrappedSource,
		outputFileName: `${exportName}.js`,
		site: {
			phase: 'payload',
			passId: 'symbol-modules',
			sourceFileName: DERIVE_SOURCE_FILENAME,
			symbolId: symbol.id,
		},
	};

	return { input, statements, declarationStatements };
}

function emitSyncComputedDeriveModule(
	symbol: Extract<PlannedSymbol, { readonly kind: 'sync-computed-derive' }>,
	captureSlots: ReadonlyArray<CaptureSlot>,
	omitAuthoredSource: boolean,
	moduleDeclarations: readonly string[],
	moduleImports: readonly SemanticModuleImport[],
	buildResultCalls: ReadonlyArray<BuildResultCall> = [],
): string {
	const emission = syncComputedDeriveEmission(
		symbol,
		captureSlots,
		moduleDeclarations,
		buildResultCalls,
	);
	const printed = printEmittedModule(emission.input);
	// A carried declaration's own free names decide imports too: a module-scope
	// class extending an imported base needs that import in this module.
	const referenced = new Set([
		...deriveReferencedIdentifierNames(emission.statements),
		...deriveReferencedIdentifierNames(emission.declarationStatements),
	]);
	const imports = uniqueModuleImports(
		[
			...(symbol.moduleImports ?? []),
			// A carried declaration can name an import the derive body never did.
			...(emission.declarationStatements.length === 0 ? [] : moduleImports),
			...buildResultImports(buildResultCalls),
		].filter((moduleImport) => referenced.has(moduleImport.localName)),
	);

	return [
		...imports.map(emitModuleImport),
		...(imports.length > 0 ? [''] : []),
		...authoredSourceLines(symbol.source, omitAuthoredSource),
		'',
		printed.code,
		'',
	].join('\n');
}

/**
 * The names the emitted body actually refers to, used to decide which module
 * imports the emitted module still needs.
 *
 * This replaces a call into the string-scanner band (`sourceReferencesIdentifier`
 * scans the emitted text), which is why it is here rather than reusing it: the
 * campaign requires a migrated site to reach no scanner. Reading the tree is
 * also more accurate — a name that appears only inside a string literal is not a
 * reference, and the text scan counted it as one.
 *
 * Non-computed member properties and non-computed object keys are excluded: they
 * are names of properties, not references to bindings.
 */
function deriveReferencedIdentifierNames(root: unknown): ReadonlySet<string> {
	const names = new Set<string>();
	const seen = new Set<object>();
	const stack: unknown[] = [root];

	while (stack.length > 0) {
		const value = stack.pop();
		if (!value || typeof value !== 'object') continue;
		if (seen.has(value)) continue;
		seen.add(value);

		if (Array.isArray(value)) {
			for (const item of value) stack.push(item);
			continue;
		}

		const node = value as AnyNode;
		if (node.type === 'Identifier' && typeof node.name === 'string') {
			names.add(node.name);
			continue;
		}

		for (const [key, child] of Object.entries(node)) {
			if (REFERENCE_WALK_IGNORED_KEYS.has(key)) continue;
			if (node.computed !== true && key === 'property' && node.type === 'MemberExpression') {
				continue;
			}
			if (node.computed !== true && key === 'key' && node.type === 'Property') continue;
			if (key === 'imported' && node.type === 'ImportSpecifier') continue;
			stack.push(child);
		}
	}

	return names;
}

/**
 * Side tables and back-pointers, which are not tree structure, and the
 * TypeScript annotation positions, which are not runtime references: a parameter
 * typed `next: ModalState` names a type, and counting that name as a reference
 * would keep an import alive and could report a graph binding as unresolved on
 * the strength of a type alias sharing its name.
 */
const REFERENCE_WALK_IGNORED_KEYS: ReadonlySet<string> = new Set([
	'parent',
	'loc',
	'range',
	'leadingComments',
	'trailingComments',
	'comments',
	'typeAnnotation',
	'returnType',
	'typeParameters',
	'typeArguments',
	'superTypeArguments',
]);

function syncComputedDeriveStatements(
	symbol: Extract<PlannedSymbol, { readonly kind: 'sync-computed-derive' }>,
	captureSlots: ReadonlyArray<CaptureSlot>,
	wrappedSource: string,
	buildResultCalls?: ReadonlyArray<BuildResultCall>,
): {
	readonly statements: EmissionNode[];
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
} {
	const parsed = parseDeriveProgram(wrappedSource);
	const body = parsed?.derive.body as AnyNode | undefined;
	if (!body) return { statements: [returnUndefinedStatement()], declarationStatements: [] };

	const statements =
		body.type === 'BlockStatement'
			? asNodes(body.body)
			: [{ type: 'ReturnStatement', argument: body } as AnyNode];

	rewriteDeriveReads(
		statements,
		symbol.dependencies ?? [],
		captureSlots,
		wrappedSource,
		symbol.rosterPosition,
		symbol.rosterCount,
	);
	for (const statement of statements)
		replaceBuildResultCalls(statement, wrappedSource, buildResultCalls);

	const declarationStatements = (parsed?.declarations ??
		[]) as unknown as ReadonlyArray<EmissionNode>;
	if (statements.length === 0) {
		return { statements: [returnUndefinedStatement()], declarationStatements };
	}
	return { statements: statements as unknown as EmissionNode[], declarationStatements };
}

function returnUndefinedStatement(): EmissionNode {
	return { type: 'ReturnStatement', argument: identifierNode('undefined') };
}

/**
 * The derive's function tree, and whatever module-scope declarations were parsed
 * ahead of it in the same text.
 *
 * The wrapper is always the *last* top-level statement, because a carry prepends
 * the declarations it selected to the same source before parsing. With no carry
 * the wrapper is also the first, so this reads both shapes.
 */
function parseDeriveProgram(
	wrappedSource: string,
): { readonly declarations: ReadonlyArray<AnyNode>; readonly derive: AnyNode } | null {
	let program: AnyNode;
	try {
		const parsed = parseEmissionSource(wrappedSource, DERIVE_SOURCE_FILENAME);
		if (parsed.errors.length > 0) return null;
		program = parsed.program as unknown as AnyNode;
	} catch {
		// A derive whose authored source does not parse has no tree to rewrite.
		// The caller emits `return undefined;` rather than shipping text that
		// cannot be printed.
		return null;
	}

	const statements = asNodes(program.body);
	const declaration = statements.at(-1);
	if (declaration?.type !== 'VariableDeclaration') return null;

	const init = asNodes(declaration.declarations)[0]?.init;
	if (!isNode(init)) return null;
	if (init.type !== 'ArrowFunctionExpression' && init.type !== 'FunctionExpression') return null;

	return { declarations: statements.slice(0, -1), derive: init };
}

/**
 * Keys the read walk does not descend into.
 *
 * This mirrors the ignore set `ast/nodes.ts#childNodes` uses, deliberately:
 * the string path this replaced detected reads by walking with `childNodes`, so
 * matching its blind spots — `id` above all, which keeps a declared function's
 * own name from being rewritten into a graph read — is what makes the migrated
 * emitter select the same reads as the emitter it replaces.
 */
const DERIVE_WALK_IGNORED_KEYS: ReadonlySet<string> = new Set([
	'closingElement',
	'comments',
	'id',
	'leadingComments',
	'loc',
	'metadata',
	'openingElement',
	'parent',
	'range',
	'trailingComments',
]);

/**
 * Rewrite every dependency read in the derive body to a graph or capture read,
 * in place, keyed on the node that carries the read.
 *
 * The outermost matching node wins: once a read is replaced the walk does not
 * descend into it, so a dependency on `user.profile` and a dependency on `user`
 * cannot both rewrite the same text. The string path had no such rule and
 * corrupted the second splice when the spans nested.
 */
function rewriteDeriveReads(
	statements: ReadonlyArray<AnyNode>,
	dependencies: ReadonlyArray<SemanticGraphDependency>,
	captureSlots: ReadonlyArray<CaptureSlot>,
	wrappedSource: string,
	rosterPosition?: SemanticElementRosterPosition,
	rosterCount?: SemanticElementRosterCount,
): void {
	if (dependencies.length === 0 && !rosterPosition && !rosterCount) return;

	let bound: ReadonlySet<number> | undefined;
	const namesLocal = (node: AnyNode) => {
		const root = rootIdentifierOffset(node, wrappedSource);
		if (root === null) return false;
		bound ??= localNameStarts(wrappedSource);
		return bound.has(root);
	};

	const visit = (
		node: AnyNode,
		parent: AnyNode | undefined,
		replace: ((next: EmissionNode) => void) | null,
	): void => {
		if (replace && (rosterPosition || rosterCount)) {
			const text = nodeText(node, wrappedSource);
			if (rosterPosition && text === rosterPosition.source) {
				replace(rosterPositionNode(rosterPosition));
				return;
			}
			if (rosterCount && text === rosterCount.source) {
				replace(rosterCountNode(rosterCount));
				return;
			}
		}
		const dependency = matchingDependency(node, parent, dependencies, wrappedSource);
		if (dependency && replace && !namesLocal(node)) {
			replace(deriveReadNode(dependency, captureSlots));
			return;
		}

		if (node.type === 'Property') {
			visitPropertyChildren(node, visit);
			return;
		}

		for (const [key, value] of Object.entries(node)) {
			if (DERIVE_WALK_IGNORED_KEYS.has(key)) continue;

			if (Array.isArray(value)) {
				value.forEach((item, index) => {
					if (!isNode(item)) return;
					visit(item, node, (next) => {
						value[index] = next;
					});
				});
				continue;
			}

			if (!isNode(value)) continue;
			visit(value, node, (next) => {
				(node as Record<string, unknown>)[key] = next;
			});
		}
	};

	for (const statement of statements) visit(statement, undefined, null);
}

/**
 * A shorthand property's key and value cover the same text, so a generic walk
 * would match both. Only the value is a read; replacing it also has to drop the
 * shorthand flag, or the printer would render the property as its key alone and
 * silently discard the rewritten read.
 */
function visitPropertyChildren(
	property: AnyNode,
	visit: (
		node: AnyNode,
		parent: AnyNode | undefined,
		replace: ((next: EmissionNode) => void) | null,
	) => void,
): void {
	const key = property.key;
	if (property.computed === true && isNode(key)) {
		visit(key, property, (next) => {
			(property as Record<string, unknown>).key = next;
		});
	}

	const value = property.value;
	if (!isNode(value)) return;

	visit(value, property, (next) => {
		(property as Record<string, unknown>).value = next;
		(property as Record<string, unknown>).shorthand = false;
	});
}

/** Where the derive declares and uses the names it binds itself, which a state of the same name does not reach. */
function localNameStarts(wrappedSource: string): ReadonlySet<number> {
	const module = moduleSemantics(wrappedSource, DERIVE_SOURCE_FILENAME);
	return new Set(
		module.bindings.flatMap((binding) =>
			binding.scope === module.rootScope
				? []
				: [...binding.declarations, ...binding.references.map(({ node }) => node)].map(({ start }) => start),
		),
	);
}

function matchingDependency(
	node: AnyNode,
	parent: AnyNode | undefined,
	dependencies: ReadonlyArray<SemanticGraphDependency>,
	wrappedSource: string,
): SemanticGraphDependency | null {
	if (!isGraphReadExpression(node)) return null;
	if (!isValuePositionGraphRead(node, parent)) return null;
	const text = nodeText(node, wrappedSource);
	if (text === null) return null;

	const written = dependencies.find((dependency) => dependency.source === text);
	if (written || node.type === 'Identifier') return written ?? null;
	const path = memberReadPath(node, { throughTypeAssertions: true });
	return dependencies.find((dependency) => dependency.source === path) ?? null;
}

function nodeText(node: AnyNode, wrappedSource: string): string | null {
	if (typeof node.start !== 'number' || typeof node.end !== 'number') return null;
	return wrappedSource.slice(node.start, node.end);
}

/**
 * `context.rosterPosition("<roster node>", "<member handle node>")` — the one
 * call both regimes answer: at server render from the order the instance emitted
 * its parts, after resume from the roster's live document order.
 *
 * The member handle travels as an id rather than as a value, because a derive
 * body holds no DOM node to pass; the answering side owns the lookup.
 */
function rosterPositionNode(record: SemanticElementRosterPosition): EmissionNode {
	return callNode(memberChainNode('context.rosterPosition'), [
		literalNode(record.rosterGraphNodeId),
		literalNode(record.handleGraphNodeId),
	]);
}

/**
 * `context.rosterCount("<roster node>")` — how many parts the family instance
 * has, answered at server render from the count it emitted and after resume from
 * the roster's live membership.
 */
function rosterCountNode(record: SemanticElementRosterCount): EmissionNode {
	return callNode(memberChainNode('context.rosterCount'), [
		literalNode(record.rosterGraphNodeId),
	]);
}

/**
 * A slot every incoming edge answers with the same compile-time value is the
 * value. The bound-symbol planner mints no row for such a slot, so nothing at
 * runtime would supply a capture context to read it from.
 */
function constantCaptureSlotNode(slot: CaptureSlot): EmissionNode | null {
	if (!captureSlotFoldsToConstant(slot)) return null;
	const constant = slot.routes.flatMap((route) =>
		route.kind === 'compiler-known-constant' ? [route.value] : [],
	)[0];
	return constantValueNode(
		slot.path.reduce<unknown>(
			(value, key) =>
				value === null || value === undefined
					? undefined
					: (value as Record<string, unknown>)[key],
			constant,
		),
	);
}

// Null for anything emission cannot spell exactly; the capture read stays.
function constantValueNode(value: unknown): EmissionNode | null {
	if (value === undefined) return identifierNode('undefined');
	if (value === null) return literalNode(null);
	if (typeof value === 'string' || typeof value === 'boolean') return literalNode(value);
	if (typeof value === 'number') return Number.isFinite(value) ? literalNode(value) : null;
	if (Array.isArray(value)) {
		const elements = value.map((entry) => constantValueNode(entry));
		return elements.every((entry) => entry !== null)
			? arrayNode(elements as ReadonlyArray<EmissionNode>)
			: null;
	}
	if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
		const properties: EmissionNode[] = [];
		for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
			const emitted = constantValueNode(entry);
			if (!emitted) return null;
			properties.push(stringKeyPropertyNode(key, emitted));
		}
		return objectNode(properties);
	}
	return null;
}

function captureSlotReadNode(slot: CaptureSlot): EmissionNode {
	return (
		constantCaptureSlotNode(slot) ??
		callNode(memberChainNode('context.capture.read'), [literalNode(slot.id)])
	);
}

function deriveReadNode(
	dependency: SemanticGraphDependency,
	captureSlots: ReadonlyArray<CaptureSlot>,
): EmissionNode {
	const slot = captureSlots.find((candidate) => captureSlotMatchesRead(candidate, dependency));
	if (slot) {
		return captureSlotReadNode(slot);
	}

	return graphReadCall({
		callee: 'context.graph.read',
		graphNodeId: dependency.graphNodeId,
		path: dependency.path,
	});
}

// ---------------------------------------------------------------------------
// Async-computed-runner emission through the AST printer.
//
// `specs/framework/14-emission-codegen-migration.md`, stage 1, sketch item 2,
// third emitter. Built the same way the state-initializer band above is built:
// nodes go to `emit-codegen.ts` and come back printed, with a source map.
//
// This band calls nothing in the scanner band (`topLevelBinaryOperators`
// through `sourceReferencesIdentifier`), which invariant 5 keeps alive until
// stage 1's final unit but which a migrated site may not reach. Two string-path
// helpers are therefore re-expressed here rather than shared:
// `graphReadCallSource` and `uniqueModuleImports` are inside the band, and
// `staticSourcePath` reaches it through `isIdentifierObjectKey`. The foundation's
// `graphReadCall` and the band-free `dedupeModuleImports` and
// `asyncRunnerDependencyBinding` below stand in for them, with the same
// behavior.
//
// It is not yet the wired path. `emitAsyncComputedRunnerModule` stays the active
// emitter; `test/emit-async-runner.test.ts` runs both over the same inputs and
// records where the printed bytes differ from the spliced ones. Invariant 2
// makes the swap an owner-approved step, not a side effect of this unit.
// ---------------------------------------------------------------------------

export type AsyncComputedRunnerEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'async-computed-runner' }>;
	readonly captureSlots: ReadonlyArray<CaptureSlot>;
	readonly omitAuthoredSource: boolean;
	/** The authored file the runner was extracted from; names the map. */
	readonly sourceFileName: string;
	/**
	 * The authored file's module-scope declarations, as `emitSymbolModules`
	 * projects them.
	 *
	 * A runner module is fetched and evaluated on its own, so a same-file
	 * module-scope `const`/`function`/`class` the authored runner names is not in
	 * scope there unless this emitter carries it across. Omitted means none, which
	 * is what a caller holding only one symbol's source can say.
	 */
	readonly moduleDeclarations?: readonly string[];
	/**
	 * The authored file's imports, as the semantic graph collected them.
	 *
	 * Only consulted for a carried declaration's own free names: the symbol's own
	 * `moduleImports` were selected against the runner, so an import only the
	 * carried declaration needs is not among them. A module that carries no
	 * declaration emits exactly the imports it did before.
	 */
	readonly moduleImports?: readonly SemanticModuleImport[];
};

/**
 * Build the print input for an async-computed-runner module.
 *
 * Split from the print so a test can run the determinism helper (invariant 7)
 * over the same tree the emitter would print, without emission paying for three
 * prints and two reparses per symbol in a real build.
 */
export function buildAsyncComputedRunnerEmission(
	input: AsyncComputedRunnerEmissionInput,
): EmissionPrintInput {
	const exportName = symbolExportName(input.symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: input.symbol.id,
	};

	const carried = asyncRunnerModuleScopeCarry(input);
	const projection = carried.projection;
	// A carried declaration can name an import the runner never did — a
	// module-scope class extending an imported base needs that import here.
	const imports = dedupeModuleImports([
		...(input.symbol.moduleImports ?? []),
		...(carried.declarationStatements.length === 0
			? []
			: (input.moduleImports ?? []).filter((moduleImport) =>
					carried.declarationReferences.has(moduleImport.localName),
				)),
	]);

	const body: EmissionNode[] = [
		...imports.map((moduleImport) =>
			moduleImportNode({
				kind: moduleImport.kind,
				localName: moduleImport.localName,
				importedName: moduleImport.importedName,
				source: moduleImport.source,
			}),
		),
		...carried.declarationStatements,
		...(input.omitAuthoredSource
			? []
			: [
					exportNamedDeclarationNode(
						constDeclarationNode('authoredSource', literalNode(input.symbol.source)),
					),
				]),
		exportNamedDeclarationNode(
			functionDeclarationNode(
				exportName,
				['context'],
				[
					asyncRunnerReadBindingStatement(),
					...asyncRunnerDependencyStatements(
						input.symbol.dependencies ?? [],
						input.captureSlots,
					),
					constDeclarationNode('run', projection.runnerExpression),
					returnStatementNode(
						callNode(identifierNode('run'), [
							objectNode([
								propertyNode('key', memberChainNode('context.key')),
								propertyNode('signal', memberChainNode('context.signal')),
								shorthandPropertyNode('read'),
							]),
						]),
					),
				],
			),
		),
	];

	return {
		program: moduleProgramNode(body),
		source: projection.source,
		outputFileName: `${exportName}.js`,
		site,
	};
}

/** The printed async-computed-runner module, with its source map (invariant 3). */
export function emitAsyncComputedRunnerModuleNodes(
	input: AsyncComputedRunnerEmissionInput,
): EmittedModule {
	return printEmittedModule(buildAsyncComputedRunnerEmission(input));
}

/**
 * `const read = context.graph?.read ? context.graph.read.bind(context.graph) : context.read;`
 *
 * The runner is handed a `read` that works against either shape of context: the
 * compiled graph exposes `context.graph.read`, which has to stay bound to the
 * graph, while a bare async context exposes `context.read` directly.
 */
function asyncRunnerReadBindingStatement(): EmissionNode {
	return constDeclarationNode(
		'read',
		conditionalNode(
			optionalMemberNode(memberChainNode('context.graph'), 'read'),
			callNode(memberChainNode('context.graph.read.bind'), [
				memberChainNode('context.graph'),
			]),
			memberChainNode('context.read'),
		),
	);
}

// A prop or slotted name read only through members (`account.name`) is rebuilt from those reads, so a bound row's slot answers each one.
function asyncRunnerDependencyStatements(
	dependencies: ReadonlyArray<SemanticGraphDependency>,
	captureSlots: ReadonlyArray<CaptureSlot>,
): EmissionNode[] {
	const byName = new Map<
		string,
		Array<{
			readonly binding: ReturnType<typeof asyncRunnerDependencyBinding>;
			readonly dependency: SemanticGraphDependency;
			readonly slot: CaptureSlot | undefined;
		}>
	>();
	for (const dependency of dependencies) {
		const binding = asyncRunnerDependencyBinding(dependency);
		const slot = captureSlots.find((candidate) =>
			captureSlotMatchesRead(candidate, dependency),
		);
		byName.set(binding.name, [
			...(byName.get(binding.name) ?? []),
			{ binding, dependency, slot },
		]);
	}

	return [...byName].map(([name, reads]) => {
		const whole = reads.find((read) => read.binding.memberPath.length === 0);
		const answered = reads.some(
			(read) =>
				read.binding.memberPath.length > 0 &&
				(read.slot ||
					read.dependency.graphNodeId.startsWith(PROTOCOL_PROP_GRAPH_NODE_PREFIX) ||
					// A shared instance's member resolves to that member's own node, not the instance's.
					read.binding.memberPath.length > read.dependency.path.length),
		);
		if (whole || !answered) return constDeclarationNode(name, asyncRunnerRootRead(whole ?? reads[0]!));
		return constDeclarationNode(
			name,
			memberReadsObjectNode(
				reads.map((read) => ({
					path: read.binding.memberPath,
					value: read.slot
						? captureSlotReadNode(read.slot)
						: graphReadCall({
								callee: 'read',
								graphNodeId: read.dependency.graphNodeId,
								path: read.dependency.path,
							}),
				})),
			),
		);
	});
}

function asyncRunnerRootRead(read: {
	readonly binding: ReturnType<typeof asyncRunnerDependencyBinding>;
	readonly slot: CaptureSlot | undefined;
}): EmissionNode {
	return read.slot && read.binding.memberPath.length === 0
		? captureSlotReadNode(read.slot)
		: graphReadCall({
				callee: 'read',
				graphNodeId: read.binding.graphNodeId,
				path: read.binding.path,
			});
}

// `{ name: <a>, owner: { id: <b> } }` from member reads; a shorter path already holds the longer ones under it.
function memberReadsObjectNode(
	reads: ReadonlyArray<{ readonly path: ReadonlyArray<string>; readonly value: EmissionNode }>,
): EmissionNode {
	const keys = [...new Set(reads.flatMap((read) => read.path.slice(0, 1)))];
	return objectNode(
		keys.map((key) => {
			const under = reads.filter((read) => read.path[0] === key);
			const own = under.find((read) => read.path.length === 1);
			return stringKeyPropertyNode(
				key,
				own
					? own.value
					: memberReadsObjectNode(
							under.map((read) => ({ path: read.path.slice(1), value: read.value })),
						),
			);
		}),
	);
}

/** The local name a dependency binds, the member reads on it, and the graph path the name itself stands for. */
function asyncRunnerDependencyBinding(dependency: SemanticGraphDependency): {
	readonly name: string;
	readonly memberPath: ReadonlyArray<string>;
	readonly graphNodeId: string;
	readonly path: ReadonlyArray<string>;
} {
	const { name, members } = dependency.local;
	return {
		name,
		memberPath: members,
		graphNodeId: dependency.graphNodeId,
		path: dependency.path.slice(0, Math.max(0, dependency.path.length - members.length)),
	};
}

type AsyncRunnerProjection = {
	/** The one text every printed node carries an offset into. */
	readonly source: string;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly runnerExpression: EmissionNode;
};

/**
 * Parse the selected module-scope declarations and the runner expression
 * together, once.
 *
 * The runner and the declarations are the only authored spans — the imports, the
 * `read` binding, the dependency reads, and the call are all synthesized — so
 * this is the whole of the source the map points into. One parse matters for
 * that map: a node's `start`/`end` index the text it was parsed from, so
 * declarations parsed separately would carry offsets into a string the print
 * site never names. The runner is parenthesized so it parses as an expression
 * statement whatever its authored form; `preserveParens: false` drops the
 * wrapper and the printer re-derives whatever parentheses the expression
 * actually needs in initializer position.
 *
 * A declaration list that does not reparse into exactly one statement each is
 * refused rather than emitted; with no declarations the refusal is the original
 * "runner source must be a single expression" check, unchanged.
 */
function asyncRunnerProjection(
	runnerSource: string,
	filename: string,
	declarations: readonly string[] = [],
): AsyncRunnerProjection {
	const projection = declarationCarryProjection(
		declarations,
		runnerSource,
		filename,
		'async-computed-runner',
	);
	if (projection.declarationStatements.length !== declarations.length) {
		throw new Error(
			'symbol-modules: async-computed-runner emission expected its projected source to be its declarations and a single expression',
		);
	}

	return {
		source: projection.source,
		declarationStatements: projection.declarationStatements,
		runnerExpression: projection.expression,
	};
}

/**
 * The runner expression, the module-scope declarations it needs, and the free
 * names those declarations bring with them.
 *
 * Same two-pass shape as `behaviorModuleScopeCarry`. The runner is spliced whole
 * rather than lowered — its dependencies become `const` bindings *around* it, so
 * a name the dependency band already bound is shadowed inside the exported
 * function and a declaration carried under the same name changes nothing — so
 * the first pass is just the runner's own parse and the names it mentions are
 * the seed. Only a non-empty answer costs a second parse, and that one parses
 * declarations and runner as ONE text so every node's `start`/`end` indexes the
 * string the print site names.
 */
function asyncRunnerModuleScopeCarry(input: AsyncComputedRunnerEmissionInput): {
	readonly projection: AsyncRunnerProjection;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly declarationReferences: ReadonlySet<string>;
} {
	const projection = asyncRunnerProjection(input.symbol.source, input.sourceFileName);
	const empty = {
		projection,
		declarationStatements: [] as ReadonlyArray<EmissionNode>,
		declarationReferences: new Set<string>() as ReadonlySet<string>,
	};

	const declarations = input.moduleDeclarations ?? [];
	if (declarations.length === 0) return empty;

	const reached = new Set(
		referencedModuleDeclarations(
			deriveReferencedIdentifierNames(projection.runnerExpression),
			declarations,
			input.sourceFileName,
		),
	);
	if (reached.size === 0) return empty;
	// Authored order, not reachability order: reachability finds `const client =
	// new Client()` before it finds `class Client`, and emitting them that way
	// runs the constructor while the class binding is still in its temporal dead
	// zone.
	const selected = declarations.filter((declaration) => reached.has(declaration));

	let carried: AsyncRunnerProjection;
	try {
		carried = asyncRunnerProjection(input.symbol.source, input.sourceFileName, selected);
	} catch {
		// A text that will not reparse into the same shape leaves the module exactly
		// as it was before this carry existed, rather than emitting a half-bound one.
		return empty;
	}

	return {
		projection: carried,
		declarationStatements: carried.declarationStatements,
		declarationReferences: deriveReferencedIdentifierNames(carried.declarationStatements),
	};
}

/** The runner of an async value the browser never runs: it asks the page's own address for the value instead. */
export function emitPageReloadRunnerModule(symbolId: string, graphNodeId: string): string {
	return [
		'import { marklessAskPage } from "@markless/web/fns/ask-page";',
		`export function ${symbolExportName(symbolId)}(context) {`,
		`  return marklessAskPage(context, ${JSON.stringify(graphNodeId)});`,
		'}',
		'',
	].join('\n');
}

function symbolExportName(symbolId: string): string {
	const name = symbolId.replace(/[^$0-9A-Z_a-z]/g, '_');
	if (/^[$A-Z_a-z]/.test(name)) return name;
	return `_${name}`;
}

/** `dedupeModuleImports`' scanner-band twin; drops type-only imports the same way. */
function uniqueModuleImports(
	moduleImports: ReadonlyArray<SemanticModuleImport>,
): ReadonlyArray<SemanticModuleImport> {
	const seen = new Set<string>();
	const unique: SemanticModuleImport[] = [];

	for (const moduleImport of valueModuleImports(moduleImports)) {
		const key = [
			moduleImport.kind,
			moduleImport.localName,
			moduleImport.importedName ?? '',
			moduleImport.source,
		].join('\0');
		if (seen.has(key)) continue;

		seen.add(key);
		unique.push(moduleImport);
	}

	return unique;
}

function emitModuleImport(moduleImport: SemanticModuleImport): string {
	const source = JSON.stringify(moduleImport.source);
	if (moduleImport.kind === 'default') {
		return `import ${moduleImport.localName} from ${source};`;
	}
	if (moduleImport.kind === 'namespace') {
		return `import * as ${moduleImport.localName} from ${source};`;
	}
	if (moduleImport.importedName === moduleImport.localName) {
		return `import { ${moduleImport.localName} } from ${source};`;
	}
	return `import { ${moduleImport.importedName} as ${moduleImport.localName} } from ${source};`;
}

// ---------------------------------------------------------------------------
// Arm emission through the AST printer.
//
// `specs/framework/14-emission-codegen-migration.md`, stage 1, sketch item 3 —
// the two arm emitters, taken together because they emit the same module shape
// over different arm data. This band builds nodes and prints them through
// `emit-codegen.ts`; it calls nothing in the string-scanner band
// (`topLevelBinaryOperators` through `sourceReferencesIdentifier`), which
// invariant 5 keeps alive until the stage's final unit but which a migrated site
// may not reach. Neither arm emitter reached that band on the text path either:
// their only inputs are render data and `JSON.stringify`.
//
// It is not yet the wired path. `emitBranchUpdateModule` and
// `emitAsyncBoundaryUpdateModule` above still produce the bytes the compiler
// ships; `test/emit-arm-modules.test.ts` runs both paths over the same arms and
// records where the printed bytes differ from the assembled ones. Invariant 2
// makes the swap an owner-approved step, not a side effect of this unit.
//
// These two sites are assembled, not extracted: unlike every emitter migrated
// before them, not one character of their output comes from authored text. The
// arm HTML is render data, the selector and escaper helpers are the emitter's
// own fixed code, and the graph reads are built from ids. Two consequences the
// spec's map invariant does not anticipate, recorded here rather than papered
// over:
//
//   - No printed node carries a span, so the emitted map has no segments. The
//     DOM-binding band above reached the same state for the same reason; here it
//     is total rather than near-total, since there is no authored expression
//     behind the module at all.
//   - `source` is therefore not recoverable from the symbol. `branch-update`
//     carries `testSource`, but that text is not what the module emits — the
//     emitted test is rebuilt from `testRead` ids — and `async-boundary-update`
//     carries no source field whatsoever. Rather than pass a misleading
//     substitute, both inputs take `authoredSource` explicitly: the authored
//     module's own text, which is what `sourceFileName` already names and what
//     the map's `sourcesContent` should therefore hold.
//
// The non-null-map guard (invariant 3) still runs, and still passes, but at
// these two sites it proves less than it reads as: the `@tsrx/yuku` printer returns
// a non-null map for an empty `source` too, so the guard cannot distinguish a
// module whose source was threaded through from one whose source is absent. The
// guard is kept because invariant 3 requires it and because it does catch a
// print site that forgot `sourceMap` entirely.
// ---------------------------------------------------------------------------

export type BranchUpdateEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'branch-update' }>;
	readonly arms: PublicRenderPlanBranchArms;
	/** The authored file the branch site was compiled from; names the map. */
	readonly sourceFileName: string;
	/**
	 * The authored module's text, for the map's `sourcesContent`.
	 *
	 * Passed rather than derived: this site assembles its whole module, so no
	 * field on the symbol holds text the emitted module is made of.
	 */
	readonly authoredSource: string;
};

/**
 * Build the print input for a branch-update module.
 *
 * Split from the print so a test can run the determinism helper (invariant 7)
 * over the same tree the emitter would print, without emission paying for three
 * prints and two reparses per symbol in a real build.
 */
export function buildBranchUpdateEmission(input: BranchUpdateEmissionInput): EmissionPrintInput {
	const exportName = symbolExportName(input.symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: input.symbol.id,
	};

	const arms = input.arms;
	const testExpression = arms.testRead
		? graphReadCall({
				callee: 'context.graph.read',
				graphNodeId: arms.testRead.graphNodeId,
				path: arms.testRead.path,
			})
		: identifierNode('undefined');

	// Switch sites select by case value; if-sites select by truthiness. The text
	// path parenthesizes the truthiness test by hand; the printer derives the
	// parentheses `??` over a conditional actually needs.
	const armSelector = arms.armTests
		? callNode(identifierNode('marklessSelectSwitchArm'), [
				testExpression,
				jsonValueNode(arms.armTests),
			])
		: conditionalNode(testExpression, literalNode(0), literalNode(1));

	// Arm-scoped flips may carry repeat parts: rows rebuild from a live graph
	// read of the collection at flip time (still no component execution).
	const hasRepeatParts = arms.arms.some((arm) => arm.some((part) => 'repeat' in part));
	const hasEmptyRepeatParts = arms.arms.some((arm) =>
		arm.some((part) => 'repeat' in part && part.repeat.empty !== undefined),
	);
	const hasAttributeParts = arms.arms.some((arm) => arm.some((part) => 'attribute' in part));
	const hasRowAttributeParts = armsHaveRowAttributeParts(arms.arms);
	const hasRawParts = armsHaveRawParts(arms.arms);

	const body: EmissionNode[] = [
		...(hasRawParts ? [projectionHtmlImportNode()] : []),
		...(hasAttributeParts || hasRowAttributeParts
			? [
					moduleImportNode({
						kind: 'named',
						localName: 'marklessAttributeHtml',
						source: '@markless/web/fns/attribute-html',
					}),
				]
			: []),
		constDeclarationNode('marklessBranchArms', jsonValueNode(arms.arms)),
		...(arms.armTests ? [switchArmSelectorFunctionNode()] : []),
		exportNamedDeclarationNode(
			functionDeclarationNode(
				exportName,
				['context'],
				[
					constDeclarationNode(
						'arm',
						logicalNode('??', memberChainNode('context.arm'), armSelector),
					),
					constDeclarationNode(
						'armParts',
						computedMemberNode(
							identifierNode('marklessBranchArms'),
							identifierNode('arm'),
						),
					),
					// The runtime's proof the arm exists: empty html is then a value, not a miss.
					constDeclarationNode(
						'resolved',
						binaryNode('!==', identifierNode('armParts'), identifierNode('undefined')),
					),
					constDeclarationNode(
						'parts',
						logicalNode('??', identifierNode('armParts'), arrayNode([])),
					),
					constDeclarationNode(
						'html',
						armPartsHtmlExpression(
							'marklessBranchText',
							hasRepeatParts,
							hasAttributeParts,
							hasRawParts,
						),
					),
					returnStatementNode(
						objectNode([
							shorthandPropertyNode('arm'),
							shorthandPropertyNode('html'),
							shorthandPropertyNode('resolved'),
						]),
					),
				],
			),
		),
		armTextEscaperFunctionNode('marklessBranchText'),
		...(hasRepeatParts
			? [
					branchRowsFunctionNode(
						'marklessBranchText',
						hasEmptyRepeatParts,
						hasRowAttributeParts,
					),
				]
			: []),
	];

	return {
		program: moduleProgramNode(body),
		source: input.authoredSource,
		outputFileName: `${exportName}.js`,
		site,
	};
}

/** The printed branch-update module, with its source map (invariant 3). */
export function emitBranchUpdateModuleNodes(input: BranchUpdateEmissionInput): EmittedModule {
	return printEmittedModule(buildBranchUpdateEmission(input));
}

export type AsyncBoundaryUpdateEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'async-boundary-update' }>;
	readonly arms: PublicRenderPlanAsyncBoundaryArms;
	/** The authored file the boundary was compiled from; names the map. */
	readonly sourceFileName: string;
	/** The authored module's text, for the map's `sourcesContent`. */
	readonly authoredSource: string;
	/** Each arm's planned records, returned with its html so a client settle registers them. */
	readonly records?: BoundarySettleRecords;
};

/**
 * Build the print input for an async-boundary-update module.
 *
 * Split from the print for the same reason `buildBranchUpdateEmission` is: the
 * determinism helper (invariant 7) needs the tree, and a real build must not pay
 * for three prints and two reparses per symbol.
 */
export function buildAsyncBoundaryUpdateEmission(
	input: AsyncBoundaryUpdateEmissionInput,
): EmissionPrintInput {
	const exportName = symbolExportName(input.symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: input.symbol.id,
	};

	const hasRepeatParts = input.arms.arms.some((arm) => arm.some((part) => 'repeat' in part));
	const hasEmptyRepeatParts = input.arms.arms.some((arm) =>
		arm.some((part) => 'repeat' in part && part.repeat.empty !== undefined),
	);
	const records = input.records;
	const rowsShiftLocators = records?.rowElements.some((counts) => counts.length > 0) === true;
	const armRecordsAt = (): EmissionNode =>
		computedMemberNode(identifierNode('marklessBoundaryRecords'), identifierNode('arm'));
	const armRecordsNode = rowsShiftLocators
		? callNode(identifierNode('marklessBoundaryArmRecords'), [
				armRecordsAt(),
				computedMemberNode(
					identifierNode('marklessBoundaryRowElements'),
					identifierNode('arm'),
				),
				identifierNode('parts'),
				memberChainNode('context.graph'),
			])
		: armRecordsAt();
	const hasRawParts = armsHaveRawParts(input.arms.arms);
	const hasRowAttributeParts = armsHaveRowAttributeParts(input.arms.arms);
	const body: EmissionNode[] = [
		...(hasRawParts ? [projectionHtmlImportNode()] : []),
		...(hasRowAttributeParts
			? [
					moduleImportNode({
						kind: 'named',
						localName: 'marklessAttributeHtml',
						source: '@markless/web/fns/attribute-html',
					}),
				]
			: []),
		constDeclarationNode('marklessBoundaryArms', jsonValueNode(input.arms.arms)),
		...(records
			? [constDeclarationNode('marklessBoundaryRecords', jsonValueNode(records.arms))]
			: []),
		...(records && rowsShiftLocators
			? [
					constDeclarationNode(
						'marklessBoundaryRowElements',
						jsonValueNode(records.rowElements),
					),
				]
			: []),
		exportNamedDeclarationNode(
			functionDeclarationNode(
				exportName,
				['context'],
				[
					// Dev only: a waiting block asks for its arms' records alone, to fetch their code beside its data.
					...(records
						? [
								ifStatementNode(
									logicalNode(
										'&&',
										devEnabledNode(),
										memberChainNode('context.armRecordsOnly'),
									),
									returnStatementNode(identifierNode('marklessBoundaryRecords')),
								),
							]
						: []),
					// The runtime passes the settled status; arm 1 is @catch, arm 0 is @try.
					constDeclarationNode(
						'arm',
						conditionalNode(
							binaryNode(
								'===',
								memberChainNode('context.status'),
								literalNode('rejected'),
							),
							literalNode(1),
							literalNode(0),
						),
					),
					constDeclarationNode(
						'parts',
						logicalNode(
							'??',
							computedMemberNode(
								identifierNode('marklessBoundaryArms'),
								identifierNode('arm'),
							),
							arrayNode([]),
						),
					),
					constDeclarationNode(
						'html',
						armPartsHtmlExpression(
							'marklessBoundaryText',
							hasRepeatParts,
							false,
							hasRawParts,
						),
					),
					returnStatementNode(
						objectNode([
							shorthandPropertyNode('arm'),
							shorthandPropertyNode('html'),
							...(records ? [propertyNode('armRecords', armRecordsNode)] : []),
						]),
					),
				],
			),
		),
		armTextEscaperFunctionNode('marklessBoundaryText'),
		...(hasRepeatParts
			? [
					branchRowsFunctionNode(
						'marklessBoundaryText',
						hasEmptyRepeatParts,
						hasRowAttributeParts,
					),
				]
			: []),
		...(records && rowsShiftLocators ? [boundaryArmRecordsFunctionNode()] : []),
	];

	return {
		program: moduleProgramNode(body),
		source: input.authoredSource,
		outputFileName: `${exportName}.js`,
		site,
	};
}

/** The printed async-boundary-update module, with its source map (invariant 3). */
export function emitAsyncBoundaryUpdateModuleNodes(
	input: AsyncBoundaryUpdateEmissionInput,
): EmittedModule {
	return printEmittedModule(buildAsyncBoundaryUpdateEmission(input));
}

// Rows rendered before an element shift its locator by rows times the row element count.
function boundaryArmRecordsFunctionNode(): EmissionNode {
	const rowElementsRendered = callNode(
		memberNode(
			callNode(
				memberNode(
					callNode(memberChainNode('parts.filter'), [
						arrowFunctionNode(
							['part'],
							binaryNode(
								'!==',
								memberChainNode('part.repeat'),
								identifierNode('undefined'),
							),
						),
					]),
					'map',
				),
				[
					arrowFunctionNode(
						['part'],
						callNode(memberChainNode('graph.read'), [
							memberChainNode('part.repeat.read.graphNodeId'),
							memberChainNode('part.repeat.read.path'),
						]),
					),
				],
			),
			'map',
		),
		[
			arrowFunctionNode(
				['items', 'at'],
				binaryNode(
					'*',
					conditionalNode(
						callNode(memberChainNode('Array.isArray'), [identifierNode('items')]),
						memberChainNode('items.length'),
						literalNode(0),
					),
					computedMemberNode(identifierNode('rowElements'), identifierNode('at')),
				),
			),
		],
	);
	const shiftedIndex = binaryNode(
		'+',
		memberChainNode('locator.index'),
		callNode(
			memberNode(
				callNode(memberChainNode('rows.slice'), [
					literalNode(0),
					logicalNode('??', memberChainNode('locator.repeats'), literalNode(0)),
				]),
				'reduce',
			),
			[
				arrowFunctionNode(
					['sum', 'count'],
					binaryNode('+', identifierNode('sum'), identifierNode('count')),
				),
				literalNode(0),
			],
		),
	);
	return functionDeclarationNode(
		'marklessBoundaryArmRecords',
		['records', 'rowElements', 'parts', 'graph'],
		[
			ifStatementNode(
				binaryNode('===', identifierNode('records'), identifierNode('undefined')),
				returnStatementNode(identifierNode('records')),
			),
			constDeclarationNode('rows', rowElementsRendered),
			returnStatementNode(
				objectNode([
					spreadNode(identifierNode('records')),
					propertyNode(
						'locators',
						callNode(memberChainNode('records.locators.map'), [
							arrowFunctionNode(
								['locator'],
								objectNode([
									propertyNode(
										'hostNodeId',
										memberChainNode('locator.hostNodeId'),
									),
									propertyNode('index', shiftedIndex),
									propertyNode('tagName', memberChainNode('locator.tagName')),
								]),
							),
						]),
					),
				]),
			),
		],
	);
}

/**
 * `parts.map((part) => ...).join("")` — the arm-to-HTML expression both arm
 * emitters build, differing only in which escaper they call and whether they
 * handle repeat parts.
 *
 * Shared between the two bands rather than written twice because the two text
 * paths are already character-identical apart from the escaper name; a shared
 * builder means a future change cannot drift them apart silently.
 */
type RowAttributePart = {
	attribute: {
		name: string;
		itemPath?: ReadonlyArray<string>;
		read?: { graphNodeId: string; path: ReadonlyArray<string> };
		alwaysPresent?: true;
	};
};

function armsHaveRowAttributeParts(
	arms: ReadonlyArray<ReadonlyArray<PublicRenderPlanBranchArms['arms'][number][number]>>,
): boolean {
	return arms.some((arm) =>
		arm.some(
			(part) => 'repeat' in part && part.repeat.rowParts.some((row) => 'attribute' in row),
		),
	);
}

function armPartsHtmlExpression(
	escaperName: string,
	hasRepeatParts: boolean,
	hasAttributeParts = false,
	hasRawParts = false,
): EmissionNode {
	const partRead = (): EmissionNode =>
		callNode(memberChainNode('context.graph.read'), [
			memberChainNode('part.read.graphNodeId'),
			memberChainNode('part.read.path'),
		]);
	const textRead = callNode(identifierNode(escaperName), [partRead()]);
	const escapedRead = hasRawParts
		? conditionalNode(
				memberChainNode('part.raw'),
				callNode(identifierNode('marklessProjectionHtml'), [
					partRead(),
					callNode(memberChainNode('context.graph.read'), [
						literalNode(PROTOCOL_PROPS_GRAPH_NODE_ID),
						arrayNode([]),
					]),
					memberChainNode('part.raw'),
					identifierNode(escaperName),
				]),
				textRead,
			)
		: textRead;

	const readOrRows = hasRepeatParts
		? conditionalNode(
				binaryNode('!==', memberChainNode('part.repeat'), identifierNode('undefined')),
				callNode(identifierNode('marklessBranchRows'), [
					memberChainNode('part.repeat'),
					memberChainNode('context.graph'),
				]),
				escapedRead,
			)
		: escapedRead;

	const nonTextPart = hasAttributeParts
		? conditionalNode(
				binaryNode('!==', memberChainNode('part.attribute'), identifierNode('undefined')),
				callNode(identifierNode('marklessAttributeHtml'), [
					memberChainNode('part.attribute.name'),
					callNode(memberChainNode('context.graph.read'), [
						memberChainNode('part.attribute.read.graphNodeId'),
						memberChainNode('part.attribute.read.path'),
					]),
					memberChainNode('part.attribute.alwaysPresent'),
				]),
				readOrRows,
			)
		: readOrRows;

	return callNode(
		memberNode(
			callNode(memberChainNode('parts.map'), [
				arrowFunctionNode(
					['part'],
					conditionalNode(
						binaryNode(
							'!==',
							memberChainNode('part.text'),
							identifierNode('undefined'),
						),
						memberChainNode('part.text'),
						nonTextPart,
					),
				),
			]),
			'join',
		),
		[literalNode('')],
	);
}

function armsHaveRawParts(
	arms: ReadonlyArray<ReadonlyArray<PublicRenderPlanBranchArmPart>>,
): boolean {
	return arms.some((arm) => arm.some((part) => 'raw' in part && part.raw !== undefined));
}

function projectionHtmlImportNode(): EmissionNode {
	return moduleImportNode({
		kind: 'named',
		localName: 'marklessProjectionHtml',
		source: '@markless/web/fns/projection-html',
	});
}

/**
 * The three HTML replacements the arm escapers apply, in the order the text path
 * chains them. Order is emitted bytes, so it is data rather than three literal
 * call sites.
 */
const ARM_TEXT_ESCAPES: ReadonlyArray<readonly [string, string]> = [
	['&', '&amp;'],
	['<', '&lt;'],
	['>', '&gt;'],
];

/**
 * `function <name>(value) { return String(value == null ? "" : value).replaceAll(...)...; }`
 *
 * The two emitters give this function two different names —
 * `marklessBranchText` and `marklessBoundaryText` — with identical bodies, so
 * the name is a parameter and the body is built once.
 */
function armTextEscaperFunctionNode(name: string): EmissionNode {
	const coerced: EmissionNode = callNode(identifierNode('String'), [
		conditionalNode(
			binaryNode('==', identifierNode('value'), literalNode(null)),
			literalNode(''),
			identifierNode('value'),
		),
	]);
	const escaped = ARM_TEXT_ESCAPES.reduce<EmissionNode>(
		(node, [from, to]) =>
			callNode(memberNode(node, 'replaceAll'), [literalNode(from), literalNode(to)]),
		coerced,
	);

	return functionDeclarationNode(name, ['value'], [returnStatementNode(escaped)]);
}

/**
 * `function marklessSelectSwitchArm(value, tests) { ... }` — the switch-site arm
 * picker, emitted only when the site carries `armTests`.
 *
 * `tests[index]` is built twice rather than once and shared: a node reused at
 * two positions is one object in two places in the tree, which the printer
 * happens to tolerate but which makes any later per-node bookkeeping (spans,
 * comments, map segments) ambiguous.
 */
function switchArmSelectorFunctionNode(): EmissionNode {
	const testAtIndex = (): EmissionNode =>
		computedMemberNode(identifierNode('tests'), identifierNode('index'));

	return functionDeclarationNode(
		'marklessSelectSwitchArm',
		['value', 'tests'],
		[
			forStatementNode(
				letDeclarationNode('index', literalNode(0)),
				binaryNode('<', identifierNode('index'), memberChainNode('tests.length')),
				postfixUpdateNode('++', identifierNode('index')),
				[
					ifStatementNode(
						logicalNode(
							'&&',
							binaryNode('!==', testAtIndex(), literalNode(null)),
							binaryNode('===', identifierNode('value'), testAtIndex()),
						),
						returnStatementNode(identifierNode('index')),
					),
				],
			),
			returnStatementNode(callNode(memberChainNode('tests.indexOf'), [literalNode(null)])),
		],
	);
}

/**
 * `function marklessBranchRows(repeat, graph) { ... }` — the row rebuilder,
 * emitted only when an arm carries repeat parts.
 *
 * A row part is one of three shapes: static text, an item-relative path walked
 * against the row's own item, or a graph read. The walk is a `reduce` that
 * short-circuits on a nullish intermediate, exactly as the text path writes it.
 */
function branchRowsFunctionNode(
	escaperName = 'marklessBranchText',
	withEmpty = false,
	withAttributes = false,
): EmissionNode {
	const walkItem = (path: string): EmissionNode =>
		callNode(memberChainNode(`${path}.reduce`), [
			arrowFunctionNode(
				['value', 'key'],
				conditionalNode(
					binaryNode('==', identifierNode('value'), literalNode(null)),
					identifierNode('value'),
					computedMemberNode(identifierNode('value'), identifierNode('key')),
				),
			),
			identifierNode('item'),
		]);
	const valueRow = conditionalNode(
		binaryNode('!==', memberChainNode('row.text'), identifierNode('undefined')),
		memberChainNode('row.text'),
		conditionalNode(
			binaryNode('!==', memberChainNode('row.itemPath'), identifierNode('undefined')),
			callNode(identifierNode(escaperName), [walkItem('row.itemPath')]),
			callNode(identifierNode(escaperName), [
				callNode(memberChainNode('graph.read'), [
					memberChainNode('row.read.graphNodeId'),
					memberChainNode('row.read.path'),
				]),
			]),
		),
	);

	const rowExpression = withAttributes
		? conditionalNode(
				binaryNode('!==', memberChainNode('row.attribute'), identifierNode('undefined')),
				callNode(identifierNode('marklessAttributeHtml'), [
					memberChainNode('row.attribute.name'),
					conditionalNode(
						binaryNode(
							'!==',
							memberChainNode('row.attribute.itemPath'),
							identifierNode('undefined'),
						),
						walkItem('row.attribute.itemPath'),
						callNode(memberChainNode('graph.read'), [
							memberChainNode('row.attribute.read.graphNodeId'),
							memberChainNode('row.attribute.read.path'),
						]),
					),
					memberChainNode('row.attribute.alwaysPresent'),
				]),
				valueRow,
			)
		: valueRow;
	const rowHtml = callNode(
		memberNode(
			callNode(memberChainNode('repeat.rowParts.map'), [
				arrowFunctionNode(['row'], rowExpression),
			]),
			'join',
		),
		[literalNode('')],
	);

	return functionDeclarationNode(
		'marklessBranchRows',
		['repeat', 'graph'],
		[
			constDeclarationNode(
				'items',
				callNode(memberChainNode('graph.read'), [
					memberChainNode('repeat.read.graphNodeId'),
					memberChainNode('repeat.read.path'),
				]),
			),
			ifStatementNode(
				unaryNode(
					'!',
					callNode(memberChainNode('Array.isArray'), [identifierNode('items')]),
				),
				returnStatementNode(literalNode('')),
			),
			...(withEmpty
				? [
						ifStatementNode(
							binaryNode('===', memberChainNode('items.length'), literalNode(0)),
							returnStatementNode(
								logicalNode('??', memberChainNode('repeat.empty'), literalNode('')),
							),
						),
					]
				: []),
			returnStatementNode(
				callNode(
					memberNode(
						callNode(memberChainNode('items.map'), [
							arrowFunctionNode(['item'], rowHtml),
						]),
						'join',
					),
					[literalNode('')],
				),
			),
		],
	);
}

// ---------------------------------------------------------------------------
// Value-expression emission through the AST printer.
//
// `specs/framework/14-emission-codegen-migration.md`, stage 1, sketch item 4 —
// `emitSymbolModule`, the general path, together with the value-source cluster
// it reaches: `supportedValueSource` through `binaryValueOperatorPrecedence`
// (the spec measures that cluster at lines 1552-2107 of the 2,789-line
// baseline; it sits at `supportedValueSource` .. `binaryValueOperatorPrecedence`
// in this file today).
//
// The cluster's whole job is to re-derive, from characters, facts a parser
// already knows: where a top-level operator is, which colon separates an object
// key from its value, which comma is a real separator and which one is inside a
// nested literal or a string. This band asks the parser instead. One parse of
// the authored value source, one recursive walk that keeps the same support
// envelope, and the printer supplies precedence, parentheses, and quoting.
//
// It is not the wired path. `supportedValueSource` and `eventWriteValueSource`
// above still produce the bytes the compiler ships;
// `test/emit-symbol-module.test.ts` runs both over the same value sources and
// records exactly where the printed text differs from the spliced text.
// Invariant 5 keeps the scanners alive until stage 1's final unit, and this band
// calls none of them: the four predicates it needs (`isIdentifierObjectKey`'s
// regex, `isSupportedObjectLiteralKey`'s three regexes,
// `isSupportedStaticCallCallee`'s dotted-path regex, and the
// `knownGlobalStaticCallRoots` set) are re-expressed inside the band rather
// than shared, exactly as the async-runner band re-expresses its two.
// ---------------------------------------------------------------------------

/** `foo` — the identifier shape `isIdentifierObjectKey` tests for. */
const VALUE_IDENTIFIER_PATTERN = /^[$A-Z_a-z][$0-9A-Z_a-z]*$/;

/** `a.b.c` — the callee shape `isSupportedStaticCallCallee` tests for. */
const VALUE_STATIC_CALLEE_PATTERN = /^[$A-Z_a-z][$0-9A-Z_a-z]*(?:\.[$A-Z_a-z][$0-9A-Z_a-z]*)*$/;

/** The band-local twin of `knownGlobalStaticCallRoots`. */
const VALUE_GLOBAL_CALL_ROOTS: ReadonlySet<string> = new Set([
	'Array',
	'Boolean',
	'Date',
	'JSON',
	'Math',
	'Number',
	'Object',
	'String',
]);

/**
 * The operators `binaryValueOperators` lists, as a set.
 *
 * Membership is the whole of what the AST path needs from that table: the
 * precedence half (`binaryValueOperatorPrecedence`, `splitOperator`) exists only
 * to find the split point in a flat string, which a parse already gives, and the
 * re-parenthesization half is the printer's job under `preserveParens: false`.
 */
const VALUE_BINARY_OPERATORS: ReadonlySet<string> = new Set([
	'===',
	'!==',
	'>>>',
	'<<',
	'>>',
	'>=',
	'<=',
	'&&',
	'||',
	'??',
	'**',
	'==',
	'!=',
	'>',
	'<',
	'+',
	'-',
	'*',
	'/',
	'%',
	'&',
	'|',
	'^',
]);

/** The prefix operators `unaryValueOperator` accepts. */
const VALUE_UNARY_OPERATORS: ReadonlySet<string> = new Set(['!', '+', '-', '~']);

export type ValueExpressionEmissionInput = {
	/** The authored expression text, as the lowering recorded it. */
	readonly valueSource: string | undefined;
	readonly eventParameters: ReadonlyArray<string>;
	readonly graphReads: ReadonlyArray<LoweredStateRead>;
	readonly moduleImports: ReadonlyArray<SemanticModuleImport>;
	readonly localNames: ReadonlySet<string>;
	/**
	 * Handle reads that outrank a graph read of the same text.
	 *
	 * A handler's write value is lowered through this band, so without it a handle
	 * on the right of an assignment — `modal.opened = openOverlay(contentEl)` —
	 * lowers to `graph.read("element:contentEl")` and the callee is handed
	 * `undefined`.
	 */
	readonly elementHandleReads?: ReadonlyArray<LoweredElementHandleRead>;
	/** The read an update's parameter stands in for: the state and path the assignment replaces. */
	readonly updaterRead?: { readonly graphNodeId: string; readonly path: ReadonlyArray<string>; readonly name: string };
	/** A handler's value captures: a prop read one of them routes is read through it, not the graph. */
	readonly captureSlots?: ReadonlyArray<CaptureSlot>;
	/** The authored file the value came from; names the map at the print site. */
	readonly sourceFileName: string;
	/** The calls the build ran ahead of time; omitted means none. */
	readonly buildResultCalls?: ReadonlyArray<BuildResultCall>;
};

export type ValueExpressionEmission = {
	readonly node: EmissionNode;
	/**
	 * The projected text every node in `node` carries an offset into.
	 *
	 * A print site has to hand this to `printEmittedModule` as its `source`, or
	 * the map attributes the value's positions to a different string.
	 */
	readonly source: string;
};

/**
 * The AST twin of `supportedValueSource`.
 *
 * Same envelope, decided from a tree instead of from characters: `null` for any
 * shape the string path also refuses, so a caller's supported/unsupported
 * branch does not move when the swap lands.
 */
export function buildValueExpressionEmission(
	input: ValueExpressionEmissionInput,
): ValueExpressionEmission | null {
	const projection = valueExpressionProjection(input.valueSource, input.sourceFileName);
	if (!projection) return null;

	const node = valueExpressionNode(projection.expression, projection.source, input);
	return node ? { node, source: projection.source } : null;
}

/**
 * The AST twin of `eventWriteValueSource`: the supported envelope first, then
 * the identifier-rewrite fallback for everything else.
 *
 * The fallback is where the text path is least defensible. `replaceIdentifierPath`
 * matches on characters with only identifier-boundary guards, so it rewrites a
 * graph-read name that happens to appear inside a string literal, and it turns
 * an authored shorthand property `{ count }` into the syntactically invalid
 * `{ context.locals?.count }`. Rewriting by node identity (invariant 6) cannot do
 * either: a string literal is not an identifier node, and a shorthand property
 * is expanded to `count: <rewritten>` because that is what the tree says it is.
 * Both divergences are recorded in the parity test rather than hidden here.
 */
export function buildEventWriteValueEmission(
	input: ValueExpressionEmissionInput,
): ValueExpressionEmission | null {
	const supported = buildValueExpressionEmission(input);
	if (supported) return supported;

	const projection = valueExpressionProjection(input.valueSource, input.sourceFileName);
	if (!projection) return null;

	return {
		node: rewriteGraphReadsAndLocals(projection.expression, projection.source, input),
		source: projection.source,
	};
}

type ValueExpressionProjection = {
	/** The one text every node parsed here carries an offset into. */
	readonly source: string;
	readonly expression: AnyNode;
};

/**
 * Parse one authored value expression, once.
 *
 * The expression is parenthesized so it parses as an expression statement in
 * every authored form — an object literal at statement start would otherwise be
 * a block, and a string literal would be a directive. `preserveParens: false`
 * then drops the wrapper, and the printer re-derives whatever parentheses the
 * expression actually needs in the position it lands in.
 */
function valueExpressionProjection(
	valueSource: string | undefined,
	filename: string,
): ValueExpressionProjection | null {
	const trimmed = valueSource?.trim();
	if (!trimmed) return null;

	const source = `(${trimmed});`;
	const { program, errors } = parseEmissionSource(source, filename, 'ts');
	if (errors.length > 0) return null;

	const statements = asNodes((program as unknown as AnyNode).body);
	if (statements.length !== 1) return null;

	const only = statements[0];
	if (!only || only.type !== 'ExpressionStatement' || !isNode(only.expression)) return null;

	return { source, expression: only.expression };
}

/** The authored text a node spans, trimmed — the string the scanners compared. */
function valueNodeText(node: AnyNode, source: string): string {
	const { start, end } = node;
	if (typeof start !== 'number' || typeof end !== 'number') return '';

	return source.slice(start, end).trim();
}

/**
 * One node of `supportedValueSource`, in the same order it tries its cases.
 *
 * The four leaf cases run first and on the node's own authored text, because
 * that is what the string path matches on: a graph read is recognized by its
 * recorded `source` string, not by its shape. Only when all four miss does the
 * walk descend into the node's structure.
 */
function valueExpressionNode(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	const text = valueNodeText(node, source);
	if (!text) return null;

	const literalOrEventField =
		literalValueNode(node, text) ?? eventFieldValueNode(text, input.eventParameters);
	if (literalOrEventField) return literalOrEventField;

	// Ahead of the graph read: state lowering resolves a handle read to the
	// element binding's graph node, and a graph node is not where a DOM element
	// lives. A refusal stops here rather than falling through, because the graph
	// read below matches the same text.
	const handle = elementHandleValueLowering(
		node,
		text,
		input.elementHandleReads ?? [],
		input.localNames,
	);
	if (handle) return handle.kind === 'lowered' ? handle.node : null;

	const leaf =
		graphReadValueNode(text, input.graphReads, input.captureSlots, input.updaterRead) ??
		localValueNode(text, input.localNames);
	if (leaf) return leaf;

	if (node.type === 'ArrayExpression') return arrayLiteralValueNode(node, source, input);
	if (node.type === 'ObjectExpression') return objectLiteralValueNode(node, source, input);
	if (node.type === 'CallExpression') return staticCallValueNode(node, source, input);
	if (node.type === 'UnaryExpression') return unaryValueNode(node, source, input);
	if (node.type === 'ConditionalExpression') return conditionalValueNode(node, source, input);
	if (node.type === 'BinaryExpression' || node.type === 'LogicalExpression') {
		return binaryValueNode(node, source, input);
	}

	return null;
}

/**
 * `literalValueSource`, node-shaped.
 *
 * The parsed node is returned as it stands rather than rebuilt: it carries its
 * authored `raw`, so the quote the author wrote survives under
 * `quotes: 'preserve'`, and it carries its span, so the map points at the
 * literal the author typed. `-1` is a unary node here and a matched literal in
 * the string path; returning the node verbatim keeps both readings the same
 * bytes.
 */
function literalValueNode(node: AnyNode, text: string): EmissionNode | null {
	if (/^(?:true|false|null|undefined)$/.test(text)) return node as unknown as EmissionNode;
	if (/^[+-]?(?:\d+|\d*\.\d+)(?:e[+-]?\d+)?$/i.test(text)) return node as unknown as EmissionNode;
	if (/^(['"])(?:\\.|(?!\1).)*\1$/.test(text)) return node as unknown as EmissionNode;

	return null;
}

/** `eventFieldAssignmentSource`, node-shaped. */
function eventFieldValueNode(
	text: string,
	eventParameters: ReadonlyArray<string>,
): EmissionNode | null {
	const eventParameter = eventParameters[0];
	if (!eventParameter) return null;
	if (text === eventParameter) return memberChainNode('context.event');
	if (!text.startsWith(`${eventParameter}.`)) return null;

	const fields = text
		.slice(eventParameter.length + 1)
		.split('.')
		.filter(Boolean);
	if (fields.length === 0) return null;
	if (fields.some((field) => !VALUE_IDENTIFIER_PATTERN.test(field))) return null;

	if (fields[0] === 'currentTarget') {
		const currentTargetFields = fields.slice(1);
		return currentTargetFields.length === 0
			? memberChainNode('context.element')
			: optionalPathNode(memberChainNode('context.element'), currentTargetFields);
	}

	return optionalPathNode(memberChainNode('context.event'), fields);
}

/** `graphReadSource`, node-shaped. */
function graphReadValueNode(
	text: string,
	graphReads: ReadonlyArray<LoweredStateRead>,
	captureSlots: ReadonlyArray<CaptureSlot> = [],
	updaterRead?: ValueExpressionEmissionInput['updaterRead'],
): EmissionNode | null {
	const graphRead = graphReads.find((read) => read.source === text);
	if (!graphRead) return null;
	const slot = captureSlots.find((candidate) => captureSlotMatchesRead(candidate, graphRead));
	if (slot) return callNode(memberChainNode('context.capture.read'), [literalNode(slot.id)]);
	if (updaterRead && readsUpdated(graphRead, updaterRead)) return identifierNode(updaterRead.name);

	return graphReadCall({
		callee: 'context.graph.read',
		graphNodeId: graphRead.graphNodeId,
		path: graphRead.path,
	});
}

/** `localValueSource`, node-shaped. */
function localValueNode(text: string, localNames: ReadonlySet<string>): EmissionNode | null {
	const path = staticDottedPath(text);
	if (!path || path.length < 2) return null;
	if (!localNames.has(path[0] ?? '')) return null;

	return optionalPathNode(memberChainNode('context.locals'), [
		...rowLocalPath(localNames, path[0]!),
		...path.slice(1),
	]);
}

/** The band-local twin of `staticSourcePath`, which reaches the scanner band. */
function staticDottedPath(text: string): ReadonlyArray<string> | null {
	const parts = text.split('.');
	if (parts.length === 0) return null;
	if (parts.some((part) => !VALUE_IDENTIFIER_PATTERN.test(part))) return null;

	return parts;
}

/**
 * `<base>?.<a>?.<b>` as one `ChainExpression`.
 *
 * ESTree puts a single `ChainExpression` around the whole optional chain rather
 * than one per link, so the links nest inside and only the outermost is wrapped.
 * `optionalMemberNode` in the foundation builds a one-link chain, which cannot
 * express the multi-field paths this band emits for `context.event?.a?.b`.
 */
function optionalPathNode(base: EmissionNode, path: ReadonlyArray<string>): EmissionNode {
	let expression = base;
	for (const part of path) {
		const named = VALUE_IDENTIFIER_PATTERN.test(part);
		expression = {
			type: 'MemberExpression',
			object: expression,
			property: named ? identifierNode(part) : literalNode(part),
			computed: !named,
			optional: true,
		};
	}

	return { type: 'ChainExpression', expression };
}

/**
 * `arrayLiteralValueSource`, node-shaped.
 *
 * `splitTopLevelArrayElementSources` and `formatArrayLiteralElements` exist to
 * keep holes and a trailing comma straight while splitting characters; the
 * parser reports a hole as a `null` element, which is the same fact without the
 * bookkeeping.
 */
function arrayLiteralValueNode(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	const elements: (EmissionNode | null)[] = [];

	for (const element of Array.isArray(node.elements) ? node.elements : []) {
		if (element === null || element === undefined) {
			elements.push(null);
			continue;
		}
		if (!isNode(element)) return null;

		if (element.type === 'SpreadElement') {
			if (!isNode(element.argument)) return null;
			const spread = valueExpressionNode(element.argument, source, input);
			if (!spread) return null;
			elements.push(spreadNode(spread));
			continue;
		}

		const value = valueExpressionNode(element, source, input);
		if (!value) return null;
		elements.push(value);
	}

	return { type: 'ArrayExpression', elements };
}

/** `objectLiteralValueSource` and `objectLiteralPropertySource`, node-shaped. */
function objectLiteralValueNode(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	const properties: EmissionNode[] = [];

	for (const property of asNodes(node.properties)) {
		if (property.type === 'SpreadElement') {
			if (!isNode(property.argument)) return null;
			const spread = valueExpressionNode(property.argument, source, input);
			if (!spread) return null;
			properties.push(spreadNode(spread));
			continue;
		}

		if (property.type !== 'Property') return null;
		if (property.kind !== 'init' || property.method === true) return null;
		if (!isNode(property.key) || !isNode(property.value)) return null;

		const value = valueExpressionNode(property.value, source, input);
		if (!value) return null;

		const key = objectLiteralKeyNode(property, source, input);
		if (!key) return null;

		properties.push({
			type: 'Property',
			kind: 'init',
			method: false,
			shorthand: false,
			computed: property.computed === true,
			key,
			value,
		});
	}

	return { type: 'ObjectExpression', properties };
}

/**
 * `objectLiteralKeySource`, node-shaped.
 *
 * A computed key is a value in its own right and goes back through the walk. A
 * plain key is returned verbatim, and gated on the same three shapes
 * `isSupportedObjectLiteralKey` accepts, so a key form the string path refuses
 * (`1e3:`, `0x10:`) is still refused here.
 */
function objectLiteralKeyNode(
	property: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	const key = property.key;
	if (!isNode(key)) return null;

	if (property.computed === true) return valueExpressionNode(key, source, input);

	const text = valueNodeText(key, source);
	if (!isSupportedObjectLiteralKeyText(text)) return null;

	return key as unknown as EmissionNode;
}

/** The band-local twin of `isSupportedObjectLiteralKey`. */
function isSupportedObjectLiteralKeyText(text: string): boolean {
	return (
		VALUE_IDENTIFIER_PATTERN.test(text) ||
		/^(['"])(?:\\.|(?!\1).)*\1$/.test(text) ||
		/^(?:\d+|\d*\.\d+)$/.test(text)
	);
}

/** `staticCallValueSource`, node-shaped. */
function staticCallValueNode(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	if (node.optional === true) return null;
	if (!isNode(node.callee)) return null;

	const calleeText = valueNodeText(node.callee, source);
	if (!VALUE_STATIC_CALLEE_PATTERN.test(calleeText)) return null;
	if (!canEmitStaticCalleeText(calleeText, input.moduleImports)) return null;

	const args: EmissionNode[] = [];
	for (const argument of Array.isArray(node.arguments) ? node.arguments : []) {
		if (!isNode(argument)) return null;
		// The string path splits arguments on top-level commas and hands each one
		// to `supportedValueSource`, which refuses a leading `...`. A spread
		// argument is therefore unsupported on both paths.
		if (argument.type === 'SpreadElement') return null;

		const value = valueExpressionNode(argument, source, input);
		if (!value) return null;
		args.push(value);
	}

	return callNode(node.callee as unknown as EmissionNode, args);
}

/** The band-local twin of `canEmitStaticCallCallee`. */
function canEmitStaticCalleeText(
	callee: string,
	moduleImports: ReadonlyArray<SemanticModuleImport>,
): boolean {
	const [rootName] = callee.split('.');
	if (!rootName) return false;
	if (moduleImports.some((moduleImport) => moduleImport.localName === rootName)) return true;
	if (callee.includes('.')) return VALUE_GLOBAL_CALL_ROOTS.has(rootName);

	return false;
}

/** `unaryValueSource`, node-shaped. */
function unaryValueNode(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	const operator = typeof node.operator === 'string' ? node.operator : '';
	if (node.prefix !== true || !VALUE_UNARY_OPERATORS.has(operator)) return null;
	if (!isNode(node.argument)) return null;

	const argument = valueExpressionNode(node.argument, source, input);
	if (!argument) return null;

	return { type: 'UnaryExpression', operator, prefix: true, argument };
}

/** `conditionalValueSource`, node-shaped. */
function conditionalValueNode(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	if (!isNode(node.test) || !isNode(node.consequent) || !isNode(node.alternate)) return null;

	const test = valueExpressionNode(node.test, source, input);
	const consequent = valueExpressionNode(node.consequent, source, input);
	const alternate = valueExpressionNode(node.alternate, source, input);
	if (!test || !consequent || !alternate) return null;

	return conditionalNode(test, consequent, alternate);
}

/** `binaryValueSource`, node-shaped, for both the binary and logical forms. */
function binaryValueNode(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode | null {
	const operator = typeof node.operator === 'string' ? node.operator : '';
	if (!VALUE_BINARY_OPERATORS.has(operator)) return null;
	if (!isNode(node.left) || !isNode(node.right)) return null;

	const left = valueExpressionNode(node.left, source, input);
	const right = valueExpressionNode(node.right, source, input);
	if (!left || !right) return null;

	if (operator === '&&' || operator === '||' || operator === '??') {
		return logicalNode(operator, left, right);
	}

	return binaryNode(operator, left, right);
}

/**
 * The AST twin of `spliceGraphReadsAndLocals` — rewriting by node identity
 * rather than by character search (invariant 6).
 *
 * A node is rewritten when its own authored text is a recorded graph read's
 * source, outermost first, which is what the string path's longest-source-first
 * sort approximates. A bare identifier that names a row local becomes
 * `context.locals?.<name>`. Everything else is cloned through unchanged.
 *
 * Two positions are never rewritten, because they are not value positions: the
 * property of a non-computed member access, and the key of a non-computed
 * property. A shorthand property is expanded to `key: <rewritten>` rather than
 * left shorthand, since a rewritten value can no longer be spelled by its key.
 */
function rewriteGraphReadsAndLocals(
	node: AnyNode,
	source: string,
	input: ValueExpressionEmissionInput,
): EmissionNode {
	// A property is checked before its own text is, because a shorthand
	// property's text is its key's text: matching there would replace the whole
	// property with a bare expression, which is what the string path does and
	// what makes its output unparseable.
	if (node.type === 'Property') {
		const key = isNode(node.key) ? node.key : null;
		const value = isNode(node.value) ? node.value : null;
		if (!key || !value) return node as unknown as EmissionNode;

		return {
			...(node as unknown as EmissionNode),
			shorthand: false,
			key:
				node.computed === true
					? rewriteGraphReadsAndLocals(key, source, input)
					: (key as unknown as EmissionNode),
			value: rewriteGraphReadsAndLocals(value, source, input),
		};
	}

	const text = valueNodeText(node, source);

	const stored = buildResultReadNode(node, text, input.buildResultCalls);
	if (stored) return stored;

	const handle = text
		? elementHandleValueLowering(node, text, input.elementHandleReads ?? [], input.localNames)
		: null;
	if (handle?.kind === 'lowered') return handle.node;
	// A refused handle read keeps the authored name, which the graph read below
	// would otherwise swallow into a `graph.read` that answers `undefined`.
	if (handle) return node as unknown as EmissionNode;

	const graphRead = text ? input.graphReads.find((read) => read.source === text) : undefined;
	const graphSlot = graphRead
		? input.captureSlots?.find((candidate) => captureSlotMatchesRead(candidate, graphRead))
		: undefined;
	if (graphSlot)
		return callNode(memberChainNode('context.capture.read'), [literalNode(graphSlot.id)]);
	if (graphRead && input.updaterRead && readsUpdated(graphRead, input.updaterRead))
		return identifierNode(input.updaterRead.name);
	if (graphRead) {
		return graphReadCall({
			callee: 'context.graph.read',
			graphNodeId: graphRead.graphNodeId,
			path: graphRead.path,
		});
	}

	if (
		node.type === 'Identifier' &&
		typeof node.name === 'string' &&
		input.localNames.has(node.name)
	) {
		return optionalPathNode(
			memberChainNode('context.locals'),
			rowLocalPath(input.localNames, node.name),
		);
	}

	if (node.type === 'MemberExpression' && node.computed !== true && isNode(node.object)) {
		return {
			...(node as unknown as EmissionNode),
			object: rewriteGraphReadsAndLocals(node.object, source, input),
		};
	}

	const rewritten: Record<string, unknown> = { ...(node as Record<string, unknown>) };
	for (const [key, child] of Object.entries(node)) {
		if (key === 'parent' || key === 'loc' || key === 'range') continue;

		if (Array.isArray(child)) {
			rewritten[key] = child.map((item) =>
				isNode(item) ? rewriteGraphReadsAndLocals(item, source, input) : item,
			);
			continue;
		}
		if (isNode(child)) {
			rewritten[key] = rewriteGraphReadsAndLocals(child, source, input);
		}
	}

	return rewritten as unknown as EmissionNode;
}

// ---------------------------------------------------------------------------
// Event-handler emission through the AST printer.
//
// `specs/framework/14-emission-codegen-migration.md`, stage 1, sketch item 5:
// "`emitEventHandlerModule`, the largest and riskiest: the span-splicing band at
// lines 490-900, capture-slot substitution, and write lowering. This is the unit
// that must also settle comment migration across a move."
//
// **Comment migration across a move is settled, and the answer is yes.** The
// spec lists it as an open question because probe `p5c` has no recorded output
// and the acceptance case printed without `attachComments`. Re-probed against
// the installed the `@tsrx/yuku` printer while writing this band, and asserted in
// `test/emit-event-handler.test.ts`: with `EMISSION_PARSE_OPTIONS`'
// `attachComments: true`, the parser hangs each comment off the *node* it
// belongs to, in that node's own `comments` array. Moving the node into a
// synthesized `Program` moves the array with it, and `comments: 'all'` prints it
// back in place. Three classes were checked — a leading line comment, a leading
// block comment, and a trailing same-line comment — and all three survive the
// move. The band relies on that: a node this walk *replaces* has its `comments`
// carried onto the replacement (`carryEventHandlerComments`), because a
// replacement is the one operation that would otherwise drop them.
//
// The emitter also *writes* two comments of its own, and both are built rather
// than carried:
//
// - `/* scalar leaf marker: context.graph.update({ */` above a scalar-leaf
//   export, through the foundation's `withLeadingBlockComment`. It is not
//   decoration: `packages/bundler/test/rolldown.test.ts` asserts that a
//   scalar-leaf symbol module still contains the text `context.graph.update({`,
//   which after the leaf rewrite exists only inside this comment.
// - `/* legacy callback binding was: const <p> = context.event; */` under each
//   argument-vector parameter binding, through the band-local
//   `withTrailingBlockComment`. The foundation owns only the leading form; the
//   trailing form is `position: 'after'`, which the same printer accepts.
//
// Everything else here is the span-splicing band rebuilt as a tree walk. The
// authored handler is parsed once, and reads, writes, capture-slot invocations,
// and element-handle calls are rewritten by *node identity* (invariant 6) rather
// than by the offset arithmetic `spliceEventHandlerBody` does over the authored
// text. Outermost wins by construction: a rewritten node is not descended into,
// which is what the string path's "drop every strictly nested span" filter
// approximates.
//
// It is not the wired path. `emitEventHandlerModule` above still produces the
// bytes the compiler ships, and `SYMBOL_MODULE_AST_KINDS` does not list these
// two kinds; `test/emit-event-handler.test.ts` runs both paths over the same
// symbols and names every class of byte difference between them. Invariant 2
// makes the swap an owner-approved step rather than a side effect of this unit.
//
// The band calls nothing in the scanner band (`topLevelBinaryOperators` through
// `sourceReferencesIdentifier`), which invariant 5 keeps alive until stage 1's
// final unit. Three of that band's helpers are re-expressed here rather than
// shared, exactly as the value band re-expresses its four: `isIdentifierObjectKey`
// (as the value band's `VALUE_IDENTIFIER_PATTERN`, reused because a fourth copy
// of one regex buys nothing), `compoundAssignmentOperator` (as
// `EVENT_COMPOUND_ASSIGNMENT_OPERATORS`), and `sourceReferencesIdentifier` (as
// `deriveReferencedIdentifierNames`, which reads the tree instead of scanning
// emitted text and so does not count a name that appears only inside a string).
// ---------------------------------------------------------------------------

export type EventHandlerEmissionInput = {
	readonly symbol: Extract<PlannedSymbol, { readonly kind: 'event-handler' | 'callback-prop' }>;
	/** Row-local names in scope, as `emitSymbolModules` selects them. */
	readonly localNames: ReadonlySet<string>;
	/** The component-routed capture slots, as `emitSymbolModules` filters them. */
	readonly captureSlots: ReadonlyArray<CaptureSlot>;
	/**
	 * Callee texts of the module's callback slots that no component fills, as
	 * `unfilledCallbackSlotSources` reads them off the semantic graph. A call
	 * through one folds to `undefined`; omitted means none.
	 */
	readonly unfilledCallbackSlotSources?: ReadonlySet<string>;
	/** Whether some other symbol binds this one as a callback route. */
	readonly usesArgumentVector: boolean;
	/** The authored file the handler was extracted from; names the map. */
	readonly sourceFileName: string;
	/**
	 * The authored file's module-scope declarations, as `emitSymbolModules`
	 * projects them.
	 *
	 * A handler symbol module is a module of its own, so a same-file module-scope
	 * `const`/`function`/`class` the handler body still names after lowering is
	 * not in scope there unless this emitter carries it across. Omitted means
	 * none, which is what a caller that only has one symbol's source can say.
	 */
	readonly moduleDeclarations?: readonly string[];
	/**
	 * The authored file's imports, as the semantic graph collected them.
	 *
	 * Only consulted for a carried module-scope declaration's own free names: the
	 * symbol's `moduleImports` were selected against the handler body, so an
	 * import that only the carried declaration needs is not among them. A module
	 * that carries no declaration filters exactly the imports it did before.
	 */
	readonly moduleImports?: readonly SemanticModuleImport[];
	/** An attach behavior's parameter is its element, not an event. */
	readonly parametersFrom?: 'element';
	/** `quietTurnGlobals`: names a `setInterval` call or a `new EventSource`/`new WebSocket` reaches the browser's global through; omitted means none. */
	readonly quietTurnGlobals?: ReadonlySet<string>;
	/** The calls in this handler the build ran ahead of time; omitted means none. */
	readonly buildResultCalls?: ReadonlyArray<BuildResultCall>;
};

/** The body of the `/* scalar leaf marker: ... *\/` comment, delimiters excluded. */
const EVENT_SCALAR_LEAF_MARKER = ' scalar leaf marker: context.graph.update({ ';

const FIELD_AT_EVENT_FN = 'marklessFieldAtEvent';
const NOTE_FIELD_WRITES_FN = 'marklessNoteFieldWrites';

/** The one import a scalar-leaf module carries. */
const EVENT_SCALAR_WRITE_IMPORT: SemanticModuleImport = {
	kind: 'named',
	localName: 'marklessWriteScalar',
	importedName: 'marklessWriteScalar',
	source: '@markless/web/fns/write-scalar',
};

/** The band-local twin of `compoundAssignmentOperator`. */
const EVENT_COMPOUND_ASSIGNMENT_OPERATORS: ReadonlyMap<string, string> = new Map([
	['**=', '**'],
	['&&=', '&&'],
	['||=', '||'],
	['??=', '??'],
	['+=', '+'],
	['-=', '-'],
	['*=', '*'],
	['/=', '/'],
	['%=', '%'],
	['&=', '&'],
	['|=', '|'],
	['^=', '^'],
	['<<=', '<<'],
	['>>=', '>>'],
	['>>>=', '>>>'],
]);

/** The literal shapes `emitElementHandleCall` accepts as an argument. */
const EVENT_HANDLE_ARGUMENT_LITERAL =
	/^(?:'[^']*'|"[^"]*"|`[^`]*`|-?\d+(?:\.\d+)?|true|false|null|undefined)$/;

/**
 * Keys the handler walk does not descend into.
 *
 * The same set `DERIVE_WALK_IGNORED_KEYS` uses, for the same reason: the string
 * path detected reads by walking with `childNodes`, so matching its blind spots
 * is what makes this emitter select the same nodes. `comments` matters twice
 * over here — a parsed comment object has a `type` field, so `isNode` accepts
 * it, and a walk that did not skip the key would try to rewrite comments as
 * expressions.
 */
const EVENT_WALK_IGNORED_KEYS: ReadonlySet<string> = DERIVE_WALK_IGNORED_KEYS;

type EventHandlerSymbol = EventHandlerEmissionInput['symbol'];

/** Called with positional arguments rather than a browser event object: a callback prop, or an update moment's (element) and (element, snapshot). */
function takesArgumentVector(symbol: EventHandlerSymbol): boolean {
	return symbol.kind === 'callback-prop' || isUpdateMoment(symbol);
}

function isUpdateMoment(symbol: EventHandlerSymbol): boolean {
	return symbol.kind === 'event-handler' && isUpdateMomentEvent(symbol.eventName);
}

type EventElementHandleCall = NonNullable<
	Extract<PlannedSymbol, { readonly kind: 'event-handler' }>['elementHandleCalls']
>[number];

/**
 * Build the print input for one event-handler or callback-prop module.
 *
 * Split from the print so the site's focused test can run the foundation's
 * determinism helper (invariant 7) over the exact tree the emitter would print.
 * `null` is never returned today — both kinds always produce a module, as the
 * string path does — but the signature matches its sibling
 * `buildSymbolModuleEmission`, whose `null` means "no module for this symbol".
 */
export function buildEventHandlerEmission(
	input: EventHandlerEmissionInput,
): EmissionPrintInput | null {
	const { symbol } = input;
	const exportName = symbolExportName(symbol.id);
	const site: EmissionSite = {
		phase: 'payload',
		passId: 'symbol-modules',
		sourceFileName: input.sourceFileName,
		symbolId: symbol.id,
	};
	const projection = eventHandlerProjection(symbol.source, input.sourceFileName);
	// Every node with a span carries an offset into this one text, so it is what
	// the print site hands the printer as its `source` (invariant 3).
	const source = projection?.source ?? symbol.source;

	const shownReads = symbol.kind === 'event-handler' ? symbol.shownReads : undefined;
	const readsAfterWrite = symbol.readsAfterWrite;
	const entryMarks = symbol.entryMarks;
	const catchRunner = symbol.catchRunnerGraphNodeId;
	const scalarLeaf =
		input.captureSlots.length === 0 &&
		!shownReads &&
		!readsAfterWrite &&
		!entryMarks &&
		!catchRunner &&
		!input.buildResultCalls?.length
			? eventHandlerScalarLeafStatements(input, projection)
			: null;
	if (scalarLeaf) {
		return {
			program: moduleProgramNode([
				moduleImportNode({
					kind: EVENT_SCALAR_WRITE_IMPORT.kind,
					localName: EVENT_SCALAR_WRITE_IMPORT.localName,
					importedName: EVENT_SCALAR_WRITE_IMPORT.importedName,
					source: EVENT_SCALAR_WRITE_IMPORT.source,
				}),
				withLeadingBlockComment(
					exportNamedDeclarationNode(
						eventHandlerFunctionNode(exportName, false, scalarLeaf, symbol),
					),
					EVENT_SCALAR_LEAF_MARKER,
				),
			]),
			source,
			outputFileName: `${exportName}.js`,
			site,
		};
	}

	const importedReference = eventHandlerImportedReference(symbol);
	const statementsFor = (handler: EventHandlerProjection | null): EmissionNode[] =>
		importedReference
			? [importedHandlerCallStatement(input, handler)]
			: eventHandlerAuthoredStatements(input, handler, handler?.source ?? symbol.source);

	// The string path decides which imports survive by scanning the emitted
	// *body* text only, so this reads the same statements and no others.
	const carried = eventHandlerModuleScopeCarry(input, symbol, projection, source, statementsFor);
	const { declarationStatements } = carried;
	const isAsync =
		!importedReference &&
		(symbol.source.trimStart().startsWith('async ') ||
			input.captureSlots.some(callbackCaptureSlot));
	const bodyStatements = !catchRunner
		? carried.bodyStatements
		: isAsync
			? [handlerCatchNode(carried.bodyStatements, catchRunner)]
			: carried.bodyStatements.map((statement) =>
					catchReturnedPromises(statement, catchRunner),
				);
	const catchFn = isAsync ? HANDLER_CATCH_FN : HANDLER_CATCH_RETURNED_FN;
	const referenced = catchRunner ? new Set([...carried.referenced, catchFn]) : carried.referenced;
	const imports = uniqueModuleImports(
		[
			...(symbol.moduleImports ?? []),
			// A carried declaration can name an import the handler body never did.
			...(declarationStatements.length === 0 ? [] : (input.moduleImports ?? [])),
			...buildResultImports(input.buildResultCalls ?? []),
		].filter((moduleImport) => referenced.has(moduleImport.localName)),
	);
	const navigation = handleReadingNavigate(symbol, imports);

	return {
		program: moduleProgramNode([
			...(navigation
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: AFTER_NAVIGATE_FN,
							importedName: 'afterNavigate',
							source: '@markless/web/fns/outliving-handles',
						}),
						moduleImportNode({
							kind: 'named' as const,
							localName: ROUTER_NAVIGATE_FN,
							importedName: navigation.importedName,
							source: navigation.source,
						}),
					]
				: []),
			// Only a symbol that dispatches through a slot its own module resolved
			// carries this import, so no other page pays for it.
			...(referenced.has(ROW_ITEM_PATH_FN)
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: ROW_ITEM_PATH_FN,
							source: '@markless/web/fns/row-item-path',
						}),
					]
				: []),
			...[WRITE_THROUGH_FN, OBJECT_ASSIGN_FN, ELEMENT_PATH_FN]
				.filter((name) => referenced.has(name))
				.map((localName) =>
					moduleImportNode({
						kind: 'named' as const,
						localName,
						source: '@markless/web/fns/write-through',
					}),
				),
			...(referenced.has(CHANGED_FN)
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: CHANGED_FN,
							source: '@markless/web/fns/changed',
						}),
					]
				: []),
			...(referenced.has(CALLBACK_SLOT_FN)
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: CALLBACK_SLOT_FN,
							source: '@markless/web/fns/callback-slot',
						}),
					]
				: []),
			...(referenced.has(CATCH_RESET_FN)
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: CATCH_RESET_FN,
							source: '@markless/web/fns/catch-reset',
						}),
					]
				: []),
			...(referenced.has(REPEATING_TIMER_FN)
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: REPEATING_TIMER_FN,
							source: '@markless/web/fns/repeating-timer',
						}),
					]
				: []),
			...(referenced.has(MESSAGE_SOURCE_FN)
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: MESSAGE_SOURCE_FN,
							source: '@markless/web/fns/message-source',
						}),
					]
				: []),
			...(catchRunner
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: catchFn,
							source: '@markless/web/fns/handler-catch',
						}),
					]
				: []),
			...(readsAfterWrite
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: READS_AFTER_WRITE_FN,
							source: '@markless/web/fns/read-after-write',
						}),
					]
				: []),
			...(shownReads
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: SHOWN_READS_FN,
							source: '@markless/web/fns/shown-reads',
						}),
					]
				: []),
			...(entryMarks
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: ENTRY_MARK_START_FN,
							source: '@markless/web/fns/async-plane',
						}),
						moduleImportNode({
							kind: 'named' as const,
							localName: ENTRY_MARK_END_FN,
							source: '@markless/web/fns/async-plane',
						}),
					]
				: []),
			...imports.map((moduleImport) =>
				moduleImportNode({
					kind: moduleImport.kind,
					localName: moduleImport.localName,
					importedName: moduleImport.importedName,
					source: moduleImport.source,
				}),
			),
			...declarationStatements,
			...(symbol.seesFieldAtEvent
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: FIELD_AT_EVENT_FN,
							source: '@markless/web/fns/field-at-event',
						}),
					]
				: []),
			...(symbol.notesFieldWrites
				? [
						moduleImportNode({
							kind: 'named' as const,
							localName: NOTE_FIELD_WRITES_FN,
							source: '@markless/web/fns/field-writes',
						}),
					]
				: []),
			exportNamedDeclarationNode(
				fieldAtEventNode(symbol, eventHandlerFunctionNode(exportName, isAsync, [
					...(navigation ? [afterNavigateStatement(navigation.localName)] : []),
					...(readsAfterWrite
						? [readsAfterWriteStatement(readsAfterWrite, input.captureSlots)]
						: []),
					...(shownReads ? [shownReadsStatement(shownReads)] : []),
					...(importedReference ? [] : eventHandlerParameterStatements(input, projection)),
					...(entryMarks
						? [
								entryMarkCallStatement(ENTRY_MARK_START_FN, entryMarks),
								tryFinallyNode(bodyStatements, [
									entryMarkCallStatement(ENTRY_MARK_END_FN, entryMarks),
								]),
							]
						: bodyStatements),
				], symbol)),
			),
		]),
		source: carried.source,
		outputFileName: `${exportName}.js`,
		site,
	};
}

/**
 * The router's `navigate` as the handler imports it, when the handler also reads an element handle:
 * a handle read after `await navigate()` names the page the navigation shows, not the one it retired.
 */
function handleReadingNavigate(
	symbol: EventHandlerEmissionInput['symbol'],
	imports: ReadonlyArray<SemanticModuleImport>,
): SemanticModuleImport | undefined {
	if (!symbol.elementHandleReads?.length) return undefined;
	return imports.find(
		(moduleImport) =>
			moduleImport.kind === 'named' &&
			moduleImport.source === '@markless/router' &&
			moduleImport.importedName === 'navigate',
	);
}

/** `const navigate = (...args) => marklessAfterNavigate(context, marklessRouterNavigate(...args));` */
function afterNavigateStatement(localName: string): EmissionNode {
	const args = identifierNode('args');
	return constDeclarationNode(localName, {
		type: 'ArrowFunctionExpression',
		id: null,
		params: [{ type: 'RestElement', argument: args }],
		body: callNode(identifierNode(AFTER_NAVIGATE_FN), [
			identifierNode('context'),
			callNode(identifierNode(ROUTER_NAVIGATE_FN), [{ type: 'SpreadElement', argument: args }]),
		]),
		expression: true,
		async: false,
		generator: false,
	} as EmissionNode);
}

/**
 * The emitted body, the module-scope declarations it needs, and the reference
 * set both together produce.
 *
 * Two passes, and the second only happens when the first found a free name that
 * a module-scope declaration binds. The order is forced: which declarations the
 * module needs is a question about the *emitted* body, and the emitted body is
 * built from a parse. So the body is built once to ask the question, and — only
 * when the answer is non-empty — the declarations and the handler are reparsed
 * together as one text and the body is rebuilt from that parse.
 *
 * Reparsing rather than splicing two trees is what keeps the source map honest:
 * a node's `start`/`end` index the text it came from, so declarations parsed
 * separately would carry offsets into a string the print site never sees. This
 * is the same one-text rule `stateInitializerProjection` follows, and the reason
 * is the same.
 */
function eventHandlerModuleScopeCarry(
	input: EventHandlerEmissionInput,
	symbol: EventHandlerSymbol,
	projection: EventHandlerProjection | null,
	source: string,
	statementsFor: (handler: EventHandlerProjection | null) => EmissionNode[],
): {
	readonly bodyStatements: EmissionNode[];
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly referenced: ReadonlySet<string>;
	readonly source: string;
} {
	const firstPass = statementsFor(projection);
	const empty = {
		bodyStatements: firstPass,
		declarationStatements: [] as ReadonlyArray<EmissionNode>,
		referenced: deriveReferencedIdentifierNames(firstPass),
		source,
	};

	const declarations = input.moduleDeclarations ?? [];
	if (declarations.length === 0 || !projection) return empty;

	const reached = new Set(
		referencedModuleDeclarations(
			deriveReferencedIdentifierNames(firstPass),
			declarations,
			input.sourceFileName,
		),
	);
	if (reached.size === 0) return empty;
	// Authored order, not reachability order. Reachability finds `const nav = new
	// Nav()` before it finds `class Nav`, and emitting them that way runs the
	// constructor while the class binding is still in its temporal dead zone —
	// a module that throws the moment the first interaction loads it. Authored
	// order is the order the consumer already proved evaluates.
	const selected = declarations.filter((declaration) => reached.has(declaration));

	const reprojected = eventHandlerModuleScopeProjection(
		selected,
		symbol.source,
		input.sourceFileName,
	);
	// A projection that will not reparse leaves the module exactly as it was
	// before this carry existed, rather than emitting a half-bound one.
	if (!reprojected) return empty;

	const bodyStatements = statementsFor(reprojected.handler);

	return {
		bodyStatements,
		declarationStatements: reprojected.declarationStatements,
		// A carried declaration's own free names decide imports too: a module-scope
		// class extending an imported base needs that import in this module.
		referenced: new Set([
			...deriveReferencedIdentifierNames(bodyStatements),
			...deriveReferencedIdentifierNames(reprojected.declarationStatements),
		]),
		source: reprojected.source,
	};
}

/**
 * Parse the selected module-scope declarations and the authored handler together
 * as one text, and split the result back into the two the emitter needs.
 *
 * `null` for every shape `eventHandlerProjection` also refuses, so the caller's
 * fallback is the module it would have emitted anyway.
 */
function eventHandlerModuleScopeProjection(
	declarations: readonly string[],
	handlerSource: string,
	filename: string,
): {
	readonly source: string;
	readonly declarationStatements: ReadonlyArray<EmissionNode>;
	readonly handler: EventHandlerProjection;
} | null {
	const trimmed = handlerSource.trim();
	if (!trimmed) return null;

	const source = [...declarations, `(${trimmed});`].join('\n');
	let parsed: ReturnType<typeof parseEmissionSource>;
	try {
		parsed = parseEmissionSource(source, filename, 'ts');
	} catch {
		return null;
	}
	if (parsed.errors.length > 0) return null;

	const statements = asNodes((parsed.program as unknown as AnyNode).body);
	const last = statements.at(-1);
	if (!last || last.type !== 'ExpressionStatement' || !isNode(last.expression)) return null;

	return {
		source,
		declarationStatements: statements.slice(0, -1) as unknown as ReadonlyArray<EmissionNode>,
		handler: { source, expression: last.expression },
	};
}

/** The printed handler module, with its source map (invariant 3). */
export function emitEventHandlerModuleNodes(
	input: EventHandlerEmissionInput,
): EmittedModule | null {
	const emission = buildEventHandlerEmission(input);
	return emission ? printEmittedModule(emission) : null;
}

/**
 * The row-local names `emitSymbolModules` puts in scope for one symbol.
 *
 * Exported so the site's parity test can feed both paths the identical local-name
 * set the dispatcher would. The selection is recursive over render chunks, so
 * restating it in the test would be restating a rule rather than testing one.
 */
export function eventHandlerRowLocalNames(
	renderData: SymbolModulesInput['renderData'],
	symbolId: string,
): ReadonlySet<string> {
	return rowLocalNamesBySymbol(renderData).get(symbolId) ?? emptyLocalNames;
}

/**
 * `export [async ]function <name>(context) { ... }` — the declaration both
 * module shapes export.
 *
 * The foundation's `functionDeclarationNode` builds only the synchronous form,
 * and a handler that awaits a capture invocation has to be `async`.
 */
function eventHandlerFunctionNode(
	name: string,
	isAsync: boolean,
	statements: ReadonlyArray<EmissionNode>,
	symbol?: object,
): EmissionNode {
	const eventName = (symbol as { readonly eventName?: unknown } | undefined)?.eventName;
	return {
		type: 'FunctionDeclaration',
		id: identifierNode(name),
		async: isAsync,
		generator: false,
		params: [identifierNode('context')],
		body: {
			type: 'BlockStatement',
			body: [
				...(typeof eventName === 'string' && protocolGlobalEvent(eventName) ? globalEventPrelude() : []),
				...statements,
			],
		},
	};
}

// `function name(context) { return marklessFieldAtEvent(context, (context) => { ... }) }`.
function fieldAtEventNode(symbol: EventHandlerSymbol, handler: EmissionNode): EmissionNode {
	if (!symbol.seesFieldAtEvent) return handler;
	return {
		...handler,
		async: false,
		body: {
			type: 'BlockStatement',
			body: [
				returnStatementNode(
					callNode(identifierNode(FIELD_AT_EVENT_FN), [
						symbol.notesFieldWrites
							? callNode(identifierNode(NOTE_FIELD_WRITES_FN), [identifierNode('context')])
							: identifierNode('context'),
						{
							...handler,
							type: 'ArrowFunctionExpression',
							id: null,
							expression: false,
						} as EmissionNode,
					]),
				),
			],
		},
	} as EmissionNode;
}

// The relay's carrier says whether this owner still hears the browser's event; the handler then runs on that event.
function globalEventPrelude(): EmissionNode[] {
	return [
		{
			type: 'IfStatement',
			test: {
				type: 'UnaryExpression',
				operator: '!',
				prefix: true,
				argument: {
					type: 'CallExpression',
					callee: memberChainNode(`context.event.${PROTOCOL_GLOBAL_EVENT_ENTER}`),
					arguments: [],
					optional: false,
				},
			},
			consequent: { type: 'ReturnStatement', argument: null },
			alternate: null,
		},
		{
			type: 'ExpressionStatement',
			expression: {
				type: 'AssignmentExpression',
				operator: '=',
				left: identifierNode('context'),
				right: {
					type: 'ObjectExpression',
					properties: [
						{ type: 'SpreadElement', argument: identifierNode('context') },
						objectPropertyNode('event', memberChainNode('context.event.detail')),
					],
				},
			},
		},
	] as EmissionNode[];
}

function objectPropertyNode(key: string, value: EmissionNode): EmissionNode {
	return {
		type: 'Property',
		key: identifierNode(key),
		value,
		kind: 'init',
		computed: false,
		method: false,
		shorthand: false,
	} as EmissionNode;
}

/**
 * Attach a trailing block comment to a statement.
 *
 * The mirror of the foundation's `withLeadingBlockComment`, which owns only
 * `position: 'before'`. `sameLine: false` puts the comment on its own line after
 * the statement, which is the layout the string path writes for the legacy
 * callback binding note.
 */
function withTrailingBlockComment(node: EmissionNode, value: string): EmissionNode {
	return {
		...node,
		comments: [{ type: 'Block', position: 'after', sameLine: false, value }],
	};
}

/**
 * Carry a replaced node's comments onto its replacement.
 *
 * Rewriting is the one operation that can drop an authored comment: a cloned
 * node keeps its `comments` array through the spread, but a node swapped out for
 * a synthesized graph call would leave its comments behind with the node that no
 * longer exists.
 */
function carryEventHandlerComments(from: AnyNode, to: EmissionNode): EmissionNode {
	const comments = from.comments;
	if (!Array.isArray(comments) || comments.length === 0) return to;
	if (Array.isArray((to as { readonly comments?: unknown }).comments)) return to;

	return { ...to, comments };
}

type EventHandlerProjection = {
	/** The one text every node parsed here carries an offset into. */
	readonly source: string;
	readonly expression: AnyNode;
};

/**
 * Parse the authored handler once, as an expression.
 *
 * The handler is parenthesized for the same reason the behavior and value bands
 * parenthesize theirs: an anonymous `function () {}` at statement position is a
 * syntax error, and `preserveParens: false` drops the wrapper again before
 * anything is printed. The one-character offset the wrapper introduces is why
 * every text comparison in this band goes through `valueNodeText`, which reads
 * the node's own span, rather than through arithmetic on the authored source.
 */
function eventHandlerProjection(
	handlerSource: string,
	filename: string,
): EventHandlerProjection | null {
	const trimmed = handlerSource.trim();
	if (!trimmed) return null;

	const source = `(${trimmed});`;
	let parsed: ReturnType<typeof parseEmissionSource>;
	try {
		parsed = parseEmissionSource(source, filename, 'ts');
	} catch {
		// A handler whose authored source does not parse has no tree to rewrite.
		// The caller emits `void context;`, which is what the string path's own
		// body-locator failure produces.
		return null;
	}
	if (parsed.errors.length > 0) return null;

	const statements = asNodes((parsed.program as unknown as AnyNode).body);
	const only = statements[0];
	if (statements.length !== 1 || !only || only.type !== 'ExpressionStatement') return null;
	if (!isNode(only.expression)) return null;

	return { source, expression: only.expression };
}

/** The parsed handler when it is a function; `null` for every other shape. */
function eventHandlerFunctionExpression(projection: EventHandlerProjection | null): AnyNode | null {
	const expression = projection?.expression;
	if (!expression) return null;
	if (expression.type !== 'ArrowFunctionExpression' && expression.type !== 'FunctionExpression') {
		return null;
	}

	return expression;
}

/**
 * The handler body as statements: a block's own statements, or the concise
 * arrow's expression wrapped in a `return`, which is the `return <expr>;` the
 * string path's `eventHandlerBodySource` synthesizes for the same shape.
 */
function eventHandlerBodyNodes(fn: AnyNode): AnyNode[] {
	const body = fn.body;
	if (!isNode(body)) return [];
	if (body.type === 'BlockStatement') return asNodes(body.body);

	return [{ type: 'ReturnStatement', argument: body } as AnyNode];
}

/** `void context;`, the body the string path emits when it finds none. */
function voidContextStatement(): EmissionNode {
	return {
		type: 'ExpressionStatement',
		expression: {
			type: 'UnaryExpression',
			operator: 'void',
			prefix: true,
			argument: identifierNode('context'),
		},
	};
}

/** The band-local twin of `importedHandlerReference`. */
function eventHandlerImportedReference(symbol: EventHandlerSymbol): SemanticModuleImport | null {
	const source = symbol.source.trim();
	if (!source) return null;

	const firstName = source.split('.')[0] ?? '';
	if (!VALUE_IDENTIFIER_PATTERN.test(firstName)) return null;

	return (
		(symbol.moduleImports ?? []).find((moduleImport) => moduleImport.localName === firstName) ??
		null
	);
}

/**
 * `return <imported>(context.event);`, or the argument-vector form
 * `return <imported>(...(context.args ?? []));` for a callback prop that some
 * other symbol binds, or that takes more than one parameter.
 *
 * The callee is the parsed reference node when there is one, so it carries its
 * authored span into the source map; a handler whose source did not parse falls
 * back to a synthesized member chain over the same dotted name.
 */
function importedHandlerCallStatement(
	input: EventHandlerEmissionInput,
	projection: EventHandlerProjection | null,
): EmissionNode {
	const { symbol } = input;
	const parameters = symbol.parameters ?? [];
	const callee = projection
		? (projection.expression as unknown as EmissionNode)
		: memberChainNode(symbol.source.trim());
	const usesArguments =
		(symbol.kind === 'callback-prop' && (input.usesArgumentVector || parameters.length > 1)) ||
		isUpdateMoment(symbol);

	return returnStatementNode(
		callNode(
			callee,
			usesArguments
				? [spreadNode(logicalNode('??', memberChainNode('context.args'), arrayNode([])))]
				: symbol.kind === 'callback-prop'
					? [
							spreadNode(
								logicalNode(
									'??',
									memberChainNode('context.args'),
									arrayNode([memberChainNode('context.event')]),
								),
							),
						]
					: [memberChainNode('context.event')],
		),
	);
}

/**
 * `const <p> = context.event;` per parameter, or the argument-vector form with
 * its legacy-binding note underneath.
 */
function eventHandlerParameterStatements(
	input: EventHandlerEmissionInput,
	projection: EventHandlerProjection | null,
): EmissionNode[] {
	const { symbol } = input;
	const parameters = symbol.parameters ?? [];
	if (parameters.length === 0 || takesPatternParameters(symbol, projection)) return [];

	// The binder is not always visible here, so a callback prop tests for the
	// argument vector at call time rather than being compiled for one route.
	const argumentAt = (index: number): EmissionNode => ({
		type: 'ChainExpression',
		expression: {
			type: 'MemberExpression',
			object: memberChainNode('context.args'),
			property: literalNode(index),
			computed: true,
			optional: true,
		},
	});

	return parameters.map((parameter, index) => {
		if (input.parametersFrom === 'element')
			return constDeclarationNode(parameter, memberChainNode('context.element'));
		if (isUpdateMoment(symbol)) return constDeclarationNode(parameter, argumentAt(index));
		if (symbol.kind !== 'callback-prop') {
			return constDeclarationNode(parameter, memberChainNode('context.event'));
		}

		if (!input.usesArgumentVector && parameters.length <= 1) {
			return constDeclarationNode(parameter, {
				type: 'ConditionalExpression',
				test: memberChainNode('context.args'),
				consequent: argumentAt(index),
				alternate: memberChainNode('context.event'),
			});
		}

		return withTrailingBlockComment(
			constDeclarationNode(parameter, argumentAt(index)),
			` legacy callback binding was: const ${parameter} = context.event; `,
		);
	});
}

/** The band-local twin of `eventHandlerAuthoredBody`. */
function eventHandlerAuthoredStatements(
	input: EventHandlerEmissionInput,
	projection: EventHandlerProjection | null,
	source: string,
): EmissionNode[] {
	const { symbol } = input;
	const trimmed = symbol.source.trim();

	const directCallbackSlot = input.captureSlots.find(
		(slot) => callbackCaptureSlot(slot) && slot.source.trim() === trimmed,
	);
	if (directCallbackSlot) {
		return [
			returnStatementNode(
				eventAwaitNode(
					callbackSlotInvokeNode(directCallbackSlot, [memberChainNode('context.event')]),
				),
			),
		];
	}

	const directReset =
		symbol.kind === 'event-handler' || symbol.kind === 'callback-prop'
			? symbol.catchResets?.find((reset) => reset.name === trimmed)
			: undefined;
	if (directReset) return [returnStatementNode(catchResetCall(directReset))];

	const directReferenceRead = (symbol.reads ?? []).find((read) => read.source.trim() === trimmed);
	if (directReferenceRead && VALUE_IDENTIFIER_PATTERN.test(trimmed)) {
		return [
			returnStatementNode(
				callNode(
					graphReadCall({
						callee: 'context.graph.read',
						graphNodeId: directReferenceRead.graphNodeId,
						path: directReferenceRead.path,
					}),
					[memberChainNode('context.event')],
				),
			),
		];
	}

	const fn = eventHandlerFunctionExpression(projection);
	if (!fn) return [voidContextStatement()];

	const statements = eventHandlerBodyNodes(fn);
	if (statements.length === 0) return [voidContextStatement()];

	// Narrowed by the handler's own bindings before the first statement is walked:
	// a parameter or declaration named like the row local is that binding.
	const rewrite = scopedEventHandlerRewrite(fn, eventHandlerRewrite(input, source), true);
	return [
		...(takesPatternParameters(symbol, projection)
			? [patternParametersStatement(input, asNodes(fn.params), rewrite)]
			: []),
		...statements.map((statement) => rewriteEventHandlerNode(statement, undefined, rewrite)),
	];
}

/** A parameter that is not a plain name; a callback prop's plain pattern is already one of its `parameters`. */
function takesPatternParameters(
	symbol: EventHandlerSymbol,
	projection: EventHandlerProjection | null,
): boolean {
	return asNodes(eventHandlerFunctionExpression(projection)?.params).some(
		(parameter) =>
			parameter.type !== 'Identifier' &&
			(symbol.kind !== 'callback-prop' || patternEvaluates(parameter)),
	);
}

function patternEvaluates(pattern: AnyNode): boolean {
	let evaluates = false;
	walkNode(pattern, (node) => {
		evaluates ||=
			node.type === 'AssignmentPattern' || (node.type === 'Property' && node.computed === true);
	});
	return evaluates;
}

/** `const [<parameters>] = [<arguments>];`, which binds them as the call would. */
function patternParametersStatement(
	input: EventHandlerEmissionInput,
	parameters: ReadonlyArray<AnyNode>,
	rewrite: EventHandlerRewrite,
): EmissionNode {
	const args = memberChainNode('context.args');
	const event = memberChainNode('context.event');
	return {
		type: 'VariableDeclaration',
		kind: 'const',
		declarations: [
			{
				type: 'VariableDeclarator',
				id: {
					type: 'ArrayPattern',
					elements: parameters.map((parameter) =>
						rewriteEventHandlerNode(parameter, undefined, rewrite),
					),
				},
				init: isUpdateMoment(input.symbol)
					? logicalNode('??', args, arrayNode([]))
					: input.symbol.kind === 'callback-prop'
						? logicalNode('??', args, arrayNode([event]))
						: arrayNode([
								input.parametersFrom === 'element' ? memberChainNode('context.element') : event,
							]),
			},
		],
	};
}

type EventHandlerRewrite = {
	readonly source: string;
	readonly symbol: EventHandlerSymbol;
	readonly reads: ReadonlyArray<LoweredStateRead>;
	readonly valueSlots: ReadonlyArray<CaptureSlot>;
	readonly callbackSlots: ReadonlyArray<CaptureSlot>;
	readonly unfilledCallbackSlotSources: ReadonlySet<string>;
	/** The handler's own parameters, as capture arguments still see them. */
	readonly eventParameters: ReadonlyArray<string>;
	/** The parameters write lowering sees, which a callback prop blanks. */
	readonly writeValueInput: ValueExpressionEmissionInput;
	readonly elementHandleCalls: ReadonlyArray<EventElementHandleCall>;
	/** Handle reads in value position, which lower to `getElementHandle`. */
	readonly elementHandleReads: ReadonlyArray<LoweredElementHandleRead>;
	/** Row-local names, which shadow a handle of the same name. */
	readonly localNames: ReadonlySet<string>;
	readonly claimedWrites: Set<LoweredStateWrite>;
	readonly claimedHandleCalls: Set<EventElementHandleCall>;
	readonly boundHandleNames: ReadonlySet<string>;
	readonly quietTurnGlobals: ReadonlySet<string>;
	readonly buildResultCalls?: ReadonlyArray<BuildResultCall>;
};

function eventHandlerRewrite(
	input: EventHandlerEmissionInput,
	source: string,
): EventHandlerRewrite {
	const { symbol } = input;
	const parameters = symbol.parameters ?? [];
	const handleReads =
		symbol.kind === 'event-handler' || symbol.kind === 'callback-prop'
			? (symbol.elementHandleReads ?? [])
			: [];
	// A callback prop's parameters are its arguments, not a DOM event to read fields off.
	const eventParameters =
		takesArgumentVector(symbol) || input.parametersFrom === 'element' ? [] : parameters;

	return {
		source,
		symbol,
		reads: symbol.reads ?? [],
		valueSlots: input.captureSlots.filter((slot) => !callbackCaptureSlot(slot)),
		callbackSlots: input.captureSlots.filter(callbackCaptureSlot),
		unfilledCallbackSlotSources: input.unfilledCallbackSlotSources ?? new Set(),
		eventParameters,
		writeValueInput: {
			valueSource: undefined,
			eventParameters,
			graphReads: symbol.reads ?? [],
			elementHandleReads: handleReads,
			captureSlots: input.captureSlots.filter((slot) => !callbackCaptureSlot(slot)),
			moduleImports: symbol.moduleImports ?? [],
			localNames: input.localNames,
			sourceFileName: input.sourceFileName,
			buildResultCalls: input.buildResultCalls,
		},
		elementHandleCalls:
			symbol.kind === 'event-handler' ? (symbol.elementHandleCalls ?? []) : [],
		elementHandleReads: handleReads,
		localNames: input.localNames,
		claimedWrites: new Set(),
		claimedHandleCalls: new Set(),
		boundHandleNames: new Set(),
		quietTurnGlobals: input.quietTurnGlobals ?? new Set(),
		buildResultCalls: input.buildResultCalls,
	};
}

const FUNCTION_LIKE_NODE_TYPES: ReadonlySet<string> = new Set([
	'ArrowFunctionExpression',
	'FunctionExpression',
	'FunctionDeclaration',
]);

function isFunctionLikeNode(node: AnyNode): boolean {
	return FUNCTION_LIKE_NODE_TYPES.has(String(node.type));
}

// Nested bindings shadow component handles without changing the shared claim sets.
function scopedEventHandlerRewrite(
	fn: AnyNode,
	rewrite: EventHandlerRewrite,
	isHandler = false,
): EventHandlerRewrite {
	const localNames = localNamesVisibleIn(fn, rewrite.localNames);
	const ownNames = new Set<string>();
	for (const parameter of asNodes(fn.params)) collectPatternNames(parameter, ownNames);
	if (isNode(fn.body)) collectOwnScopeBindingNames(fn.body, ownNames);
	const boundHandleNames = new Set([...rewrite.boundHandleNames, ...ownNames]);
	// Reads are matched by their text, and a copied shared() method may name a parameter like a value of the component.
	const readsOutside = (read: LoweredStateRead) => isHandler || !ownNames.has(rootIdentifierName(read.source));
	const reads = rewrite.reads.filter(readsOutside);
	// A nested function's own binding shadows the handler's parameter; the emitted module still declares that parameter, so a kept name stays correct.
	const shadowed = isHandler ? new Set<string>() : boundHandleNames;
	const eventParameters = rewrite.eventParameters.filter((name) => !shadowed.has(name));
	const writeEventParameters = rewrite.writeValueInput.eventParameters.filter(
		(name) => !shadowed.has(name),
	);
	if (
		localNames === rewrite.localNames &&
		boundHandleNames.size === rewrite.boundHandleNames.size &&
		reads.length === rewrite.reads.length &&
		eventParameters.length === rewrite.eventParameters.length &&
		writeEventParameters.length === rewrite.writeValueInput.eventParameters.length
	)
		return rewrite;

	return {
		...rewrite,
		reads,
		localNames,
		boundHandleNames,
		eventParameters,
		writeValueInput: {
			...rewrite.writeValueInput,
			graphReads: rewrite.writeValueInput.graphReads.filter(readsOutside),
			localNames,
			eventParameters: writeEventParameters,
		},
	};
}

/** The row locals a function neither takes as a parameter nor declares. */
function localNamesVisibleIn(fn: AnyNode, localNames: ReadonlySet<string>): ReadonlySet<string> {
	if (localNames.size === 0) return localNames;

	const bound = new Set<string>();
	for (const parameter of asNodes(fn.params)) collectPatternNames(parameter, bound);
	if (isNode(fn.body)) collectOwnScopeBindingNames(fn.body, bound);
	if (bound.size === 0) return localNames;

	const visible: Set<string> & { itemPaths?: RowLocalNames['itemPaths'] } = new Set<string>();
	for (const name of localNames) {
		if (!bound.has(name)) visible.add(name);
	}
	const itemPaths = (localNames as RowLocalNames).itemPaths;
	if (itemPaths) visible.itemPaths = itemPaths;

	return visible.size === localNames.size ? localNames : visible;
}

/**
 * Every name a function body declares in its own scope.
 *
 * Nested functions are not descended into — their parameters and declarations
 * belong to them, and the walk narrows again when it enters one — but a nested
 * function's own name does bind out here, so the id is taken and the body is
 * not. Over-collecting only silences a lowering; under-collecting would emit
 * `context.locals` for a name that is something else, so the walk errs toward
 * taking a name.
 */
function collectOwnScopeBindingNames(root: AnyNode, into: Set<string>): void {
	const stack: unknown[] = [root];

	while (stack.length > 0) {
		const value = stack.pop();
		if (!value || typeof value !== 'object') continue;

		if (Array.isArray(value)) {
			for (const item of value) stack.push(item);
			continue;
		}

		const node = value as AnyNode;
		if (isFunctionLikeNode(node)) {
			collectPatternNames(node.id, into);
			continue;
		}
		if (node.type === 'VariableDeclarator') collectPatternNames(node.id, into);
		if (node.type === 'ClassDeclaration' || node.type === 'ClassExpression') {
			collectPatternNames(node.id, into);
		}
		if (node.type === 'CatchClause') collectPatternNames(node.param, into);

		for (const [key, child] of Object.entries(node)) {
			if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
			stack.push(child);
		}
	}
}

/**
 * One node of the handler body, rewritten.
 *
 * The four rewrites are tried outermost-first and a match stops the descent,
 * which is how this walk reproduces the string path's "drop every strictly
 * nested span" filter without sorting spans. Order matters between them exactly
 * once: a capture-slot invocation and an element-handle call are both
 * `CallExpression`s, and a write can enclose a read, so the enclosing form is
 * always asked first.
 */
function rewriteEventHandlerNode(
	node: AnyNode,
	parent: AnyNode | undefined,
	rewrite: EventHandlerRewrite,
): EmissionNode {
	if (node.type === 'Property') {
		return rewriteEventHandlerProperty(node, (child, childParent) =>
			rewriteEventHandlerNode(child, childParent, rewrite),
		);
	}

	const text = valueNodeText(node, rewrite.source);

	const stored = buildResultReadNode(node, text, rewrite.buildResultCalls);
	if (stored) return stored;

	const invocation = captureInvocationNode(node, rewrite);
	if (invocation) return carryEventHandlerComments(node, invocation);

	const unfilled = unfilledCallbackSlotNode(node, rewrite);
	if (unfilled) return carryEventHandlerComments(node, unfilled);

	const passed = passedStateCallNode(node, rewrite);
	if (passed) return carryEventHandlerComments(node, passed);

	const write = eventWriteNode(node, rewrite);
	if (write) return carryEventHandlerComments(node, write);

	const handleCall = elementHandleCallNode(node, text, rewrite);
	if (handleCall) return carryEventHandlerComments(node, handleCall);

	const reset = catchResetNode(node, rewrite);
	if (reset) return carryEventHandlerComments(node, reset);

	const read = eventReadNode(node, parent, text, rewrite);
	if (read) return carryEventHandlerComments(node, read);

	const unclaimedWrite = unclaimedWriteNode(node, rewrite);
	if (unclaimedWrite) return carryEventHandlerComments(node, unclaimedWrite);

	const timer = repeatingTimerCallNode(node, rewrite);
	if (timer) return carryEventHandlerComments(node, timer);

	const messageSource = messageSourceNewNode(node, rewrite);
	if (messageSource) return carryEventHandlerComments(node, messageSource);

	if (node.type === 'ChainExpression' && isNode(node.expression)) {
		return chainExpressionNode(node, rewriteEventHandlerNode(node.expression, node, rewrite));
	}

	// A non-computed member's property is a property name, not a reference, so
	// only the object is walked — the same rule `rewriteGraphReadsAndLocals`
	// applies in the value band.
	if (node.type === 'MemberExpression' && node.computed !== true && isNode(node.object)) {
		return {
			...(node as unknown as EmissionNode),
			object: rewriteEventHandlerNode(node.object, node, rewrite),
		};
	}

	if (isFunctionLikeNode(node)) {
		const scoped = scopedEventHandlerRewrite(node, rewrite);
		const rewritten = rewriteEventHandlerChildren(node, (child) =>
			rewriteEventHandlerNode(child, node, scoped),
		);

		return asyncIfAwaited(node, rewritten);
	}

	if (node.type === 'AwaitExpression' && isNode(node.argument) && !awaitsInlinedMethod(node))
		return {
			...(node as unknown as EmissionNode),
			argument: releasingDispatchNode(rewriteEventHandlerNode(node.argument, node, rewrite)),
		};

	return rewriteEventHandlerChildren(node, (child) =>
		rewriteEventHandlerNode(child, node, rewrite),
	);
}

// The shared-method inliner awaits a dispatching method as `await (async (...) => {...})(...)`; awaits inside it are walked on their own.
function awaitsInlinedMethod(node: AnyNode): boolean {
	const argument = node.argument as AnyNode;
	const callee = argument.type === 'CallExpression' ? (argument.callee as AnyNode) : undefined;
	return callee?.type === 'ArrowFunctionExpression' && callee.async === true;
}

/**
 * `(context.releaseQueue?.(), <argument>)` for an `await` the author wrote: from the
 * handler's first wait on its own work, the page's next event need not wait for it.
 */
function releasingDispatchNode(argument: EmissionNode): EmissionNode {
	return {
		type: 'SequenceExpression',
		expressions: [
			{
				type: 'ChainExpression',
				expression: {
					type: 'CallExpression',
					callee: memberChainNode('context.releaseQueue'),
					arguments: [],
					optional: true,
				},
			},
			argument,
		],
	};
}

/**
 * A nested function the rewrite gave an `await` has to be declared `async`.
 *
 * The band turns a filled callback slot into `await context.capture.invoke(...)`,
 * and the author's function did not have to be async to call the callback. In a
 * module, `await` outside an async function is a reserved word, so the emitted
 * module was a SyntaxError — `carousel.onChange?.(next)` inside a `setInterval`
 * callback is exactly that shape. The handler's own declaration is marked from
 * the same fact upstream (`eventHandlerFunctionNode`); this covers every function
 * nested inside it.
 *
 * A callback that becomes async returns a promise its caller — `setInterval` —
 * ignores, which is the same thing the handler band already does everywhere a
 * callback slot is invoked, and the only way to spell the authored call at all.
 */
function asyncIfAwaited(node: AnyNode, rewritten: EmissionNode): EmissionNode {
	if (node.async === true) return rewritten;
	if (!containsOwnAwait((rewritten as unknown as AnyNode).body)) return rewritten;

	return { ...rewritten, async: true };
}

/**
 * An `await` this function body owns — a nested function owns its own, and is
 * marked from its own body by the same walk.
 */
function containsOwnAwait(node: unknown): boolean {
	if (Array.isArray(node)) return node.some((item) => containsOwnAwait(item));
	if (!isNode(node)) return false;
	if (node.type === 'AwaitExpression') return true;
	if (isFunctionLikeNode(node)) return false;

	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
		if (containsOwnAwait(child)) return true;
	}

	return false;
}

// The call runs as authored, then each path it wrote is marked changed before the handler reads on.
function passedStateCallNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode | null {
	const chain = node.type === 'ChainExpression' && isNode(node.expression) ? node : null;
	const call = chain ? (chain.expression as AnyNode) : node;
	if (call.type !== 'CallExpression') return null;
	const args = asNodes(call.arguments);
	const claimed = new Set<string>();
	const writes = (rewrite.symbol.writes ?? []).filter((write) => {
		const passedTo = write.passedTo;
		if (!passedTo || rewrite.claimedWrites.has(write)) return false;
		const argument = args[passedTo.argumentIndex];
		if (!argument || valueNodeText(argument, rewrite.source) !== passedTo.argument)
			return false;
		if (!isNode(call.callee) || valueNodeText(call.callee, rewrite.source) !== passedTo.callee)
			return false;
		const key = `${passedTo.argumentIndex}:${write.graphNodeId}:${JSON.stringify(write.path)}:${JSON.stringify(write.row?.itemPath ?? null)}`;
		if (claimed.has(key)) return false;
		claimed.add(key);
		return true;
	});
	if (writes.length === 0) return null;
	for (const write of writes) rewrite.claimedWrites.add(write);

	const rewritten = rewriteEventHandlerChildren(call, (child) =>
		rewriteEventHandlerNode(child, call, rewrite),
	);
	// The paths are found before the call runs: a row the call removes has no path after it.
	return callNode(identifierNode(CHANGED_FN), [
		memberChainNode('context.graph'),
		arrayNode(
			writes.map((write) =>
				arrayNode([
					literalNode(write.graphNodeId),
					rowItemPathNode(write) ?? stringArrayNode(write.path),
				]),
			),
		),
		chain ? chainExpressionNode(chain, rewritten) : rewritten,
	]);
}

/**
 * A write no recorded `LoweredStateWrite` claimed, with its TARGET left alone.
 *
 * The upstream lowering records no write for an assignment inside a nested arrow
 * — `openOverlay(el, { onDismiss: () => { hits = hits + 1; } })` records only the
 * reads — so `eventWriteNode` finds nothing to lower and the generic descent used
 * to reach the target identifier and rewrite it as a value read. That emitted
 * `context.graph.read("state:hits") = ...`, which is not a legal assignment
 * target and not even parseable, so the module shipped broken and the read-back
 * check that exists to catch exactly this went quiet because it could not reparse
 * what it was handed.
 *
 * Refusing the target keeps the authored name standing instead, which is the
 * shape `unresolvedGraphReferences` is built to see: the module reparses, the
 * name is free, it is a graph binding in this file, and the compile fails with a
 * `MARKLESS_SYMBOL_MODULE_UNRESOLVED_GRAPH_REFERENCE` error naming it. The value
 * side is still lowered, because reading state there is legal and supported.
 *
 * `null` for every node that is not a write, which sends the caller on.
 */
function unclaimedWriteNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode | null {
	if (node.type === 'AssignmentExpression' && isNode(node.left)) {
		return {
			...(node as unknown as EmissionNode),
			left: eventWriteTargetNode(node.left, rewrite),
			right: isNode(node.right)
				? rewriteEventHandlerNode(node.right, node, rewrite)
				: (node.right as unknown as EmissionNode),
		};
	}

	if (node.type === 'UpdateExpression' && isNode(node.argument)) {
		return {
			...(node as unknown as EmissionNode),
			argument: eventWriteTargetNode(node.argument, rewrite),
		};
	}

	if (node.type === 'UnaryExpression' && node.operator === 'delete' && isNode(node.argument)) {
		return {
			...(node as unknown as EmissionNode),
			argument: eventWriteTargetNode(node.argument, rewrite),
		};
	}

	return null;
}

/**
 * The target of a write the lowering did not claim, left as the author wrote it.
 *
 * Only the reference spine is preserved. A computed key is an ordinary value —
 * `rows[selectedIndex] = next` reads `selectedIndex` — so that subexpression is
 * still walked, which is the one place inside a target where lowering a read is
 * both legal and required.
 */
function eventWriteTargetNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode {
	// `box.scrollTop = top` assigns through the element the handle names.
	const text = valueNodeText(node, rewrite.source);
	const handle = text ? elementHandleReadLowering(node, text, rewrite) : null;
	if (handle?.kind === 'lowered' && handle.node.type !== 'ChainExpression') return handle.node;

	if (node.type === 'MemberExpression') {
		return {
			...(node as unknown as EmissionNode),
			object: isNode(node.object)
				? eventWriteTargetNode(node.object, rewrite)
				: (node.object as unknown as EmissionNode),
			property:
				node.computed === true && isNode(node.property)
					? rewriteEventHandlerNode(node.property, node, rewrite)
					: (node.property as unknown as EmissionNode),
		};
	}

	if (node.type === 'ChainExpression' && isNode(node.expression)) {
		return {
			...(node as unknown as EmissionNode),
			expression: eventWriteTargetNode(node.expression, rewrite),
		};
	}

	return node as unknown as EmissionNode;
}

/**
 * Re-wrap an optional chain around its rewritten interior, or drop the wrapper
 * when there is no longer a chain to describe.
 *
 * A guarded callback — `onChange?.('next')` — parses as a `ChainExpression`
 * around the call. When the captured prop routes to a value the call survives
 * and the wrapper still belongs; when it routes to a callback symbol the whole
 * call becomes `await context.capture.invoke(...)`, and ESTree has no
 * `ChainExpression` around an `AwaitExpression`. The printer tolerates the
 * malformed shape today, which is exactly why it is not worth depending on.
 */
function chainExpressionNode(chain: AnyNode, expression: EmissionNode): EmissionNode {
	const type = (expression as { readonly type?: string }).type;
	if (type !== 'MemberExpression' && type !== 'CallExpression') return expression;

	return { ...(chain as unknown as EmissionNode), expression };
}

/**
 * A shorthand property's key and value cover the same text, so a generic walk
 * would match both. Only the value is a read, and replacing it has to drop the
 * shorthand flag or the printer renders the property as its key alone and
 * silently discards the rewrite.
 */
function rewriteEventHandlerProperty(
	property: AnyNode,
	visit: (node: AnyNode, parent: AnyNode) => EmissionNode,
): EmissionNode {
	const key = isNode(property.key) ? property.key : null;
	const value = isNode(property.value) ? property.value : null;
	if (!key || !value) return property as unknown as EmissionNode;

	return {
		...(property as unknown as EmissionNode),
		shorthand: false,
		key: property.computed === true ? visit(key, property) : (key as unknown as EmissionNode),
		value: visit(value, property),
	};
}

/** Clone a node, rewriting every child node and leaving everything else alone. */
function rewriteEventHandlerChildren(
	node: AnyNode,
	visit: (child: AnyNode) => EmissionNode,
): EmissionNode {
	const rewritten: Record<string, unknown> = { ...(node as Record<string, unknown>) };

	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;

		if (Array.isArray(child)) {
			rewritten[key] = child.map((item) => (isNode(item) ? visit(item) : item));
			continue;
		}
		if (isNode(child)) rewritten[key] = visit(child);
	}

	return rewritten as unknown as EmissionNode;
}

/** `await context.capture.invoke("slot", [ ... ])`. */
function captureInvocationNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode | null {
	if (node.type !== 'CallExpression' || !isNode(node.callee)) return null;

	const calleeText = valueNodeText(node.callee, rewrite.source);
	const slot = rewrite.callbackSlots.find((candidate) => candidate.source === calleeText);
	if (!slot) return null;

	const args = (Array.isArray(node.arguments) ? node.arguments : []).flatMap((argument) =>
		isNode(argument) ? [rewriteCaptureArgumentNode(argument, undefined, rewrite)] : [],
	);

	return eventAwaitNode(callbackSlotInvokeNode(slot, args));
}

/**
 * `undefined`, for a dispatch through a callback slot nothing fills.
 *
 * Nothing answers the slot, so there is no route to invoke and no argument whose
 * evaluation any consumer could observe — which is exactly the semantics of the
 * `slot?.(...)` the author wrote. Folding here is what makes the authored callee
 * impossible to print: it names a shared() factory local that does not exist in
 * the handler module, and `captureInvocationNode` above matches only slots the
 * capture analysis minted, which it does only for a slot some component fills.
 */
function unfilledCallbackSlotNode(
	node: AnyNode,
	rewrite: EventHandlerRewrite,
): EmissionNode | null {
	if (rewrite.unfilledCallbackSlotSources.size === 0) return null;
	if (node.type !== 'CallExpression' || !isNode(node.callee)) return null;

	const calleeText = valueNodeText(node.callee, rewrite.source);
	if (!rewrite.unfilledCallbackSlotSources.has(calleeText)) return null;

	return identifierNode('undefined');
}

const CALLBACK_SLOT_FN = 'marklessInvokeCallbackSlot';

// A slot this module resolved itself dispatches straight through the graph node
// the widget root wrote its answering symbol id into; every other one still goes
// through the capture context a composing module built.
function callbackSlotInvokeNode(
	slot: CaptureSlot,
	args: ReadonlyArray<EmissionNode>,
): EmissionNode {
	const resolved = resolvedCallbackSlotRoute(slot);
	if (!resolved) return captureInvokeNode(slot.id, args, widgetCallbackCaptureSlot(slot));
	return callNode(identifierNode(CALLBACK_SLOT_FN), [
		identifierNode('context'),
		literalNode(resolved.graphNodeId),
		arrayNode(args),
	]);
}

// A widget callback slot is dropped when no consumer filled it, so the part's
// own symbol may run with no capture context at all; that call must no-op.
function widgetCallbackCaptureSlot(slot: CaptureSlot): boolean {
	return slot.routes.some((route) => route.kind === 'widget-callback-route');
}

function captureInvokeNode(
	slotId: string,
	args: ReadonlyArray<EmissionNode>,
	optional = false,
): EmissionNode {
	const invocationArguments = [literalNode(slotId), arrayNode(args)];
	const invocation = callNode(memberChainNode('context.capture.invoke'), invocationArguments);
	if (!optional) return invocation;

	return conditionalNode(
		memberChainNode('context.capture'),
		invocation,
		identifierNode('undefined'),
	);
}

function eventAwaitNode(argument: EmissionNode): EmissionNode {
	return { type: 'AwaitExpression', argument };
}

/**
 * The band-local twin of `captureArgumentSource`: reads become capture or graph
 * reads, and a reference to the handler's own event parameter becomes the
 * `context.event` field path the runtime supplies instead.
 *
 * The string path runs those two as separate passes over text, the second a
 * regular expression over the output of the first. Here they are one walk, which
 * is why a parameter name inside a string literal — which the regular expression
 * rewrites — is left alone.
 */
function rewriteCaptureArgumentNode(
	node: AnyNode,
	parent: AnyNode | undefined,
	rewrite: EventHandlerRewrite,
): EmissionNode {
	if (node.type === 'Property') {
		return rewriteEventHandlerProperty(node, (child, childParent) =>
			rewriteCaptureArgumentNode(child, childParent, rewrite),
		);
	}

	const text = valueNodeText(node, rewrite.source);

	const read = eventReadNode(node, parent, text, rewrite);
	if (read) return carryEventHandlerComments(node, read);

	if (isGraphReadExpression(node)) {
		const eventField = eventFieldValueNode(text, rewrite.eventParameters);
		if (eventField) return carryEventHandlerComments(node, eventField);
	}

	if (node.type === 'ChainExpression' && isNode(node.expression)) {
		return chainExpressionNode(
			node,
			rewriteCaptureArgumentNode(node.expression, node, rewrite),
		);
	}

	if (node.type === 'MemberExpression' && node.computed !== true && isNode(node.object)) {
		return {
			...(node as unknown as EmissionNode),
			object: rewriteCaptureArgumentNode(node.object, node, rewrite),
		};
	}

	const scoped = isFunctionLikeNode(node) ? scopedEventHandlerRewrite(node, rewrite) : rewrite;
	return rewriteEventHandlerChildren(node, (child) =>
		rewriteCaptureArgumentNode(child, node, scoped),
	);
}

/**
 * `context.capture.read("slot")`, `context.graph.read("id", ["path"])`, or
 * `context.locals?.<row local>`.
 */
function eventReadNode(
	node: AnyNode,
	parent: AnyNode | undefined,
	text: string,
	rewrite: EventHandlerRewrite,
): EmissionNode | null {
	if (!text) return null;
	if (!isGraphReadExpression(node)) return null;
	if (!isValuePositionGraphRead(node, parent)) return null;

	// A refusal returns `null` rather than falling through: the recorded read
	// below matches the same text and would emit a `graph.read` off the element
	// binding, which answers `undefined`. Declining sends the walk into the
	// node's children, where the authored name survives for the guard to fail on.
	const handleRead = elementHandleReadLowering(node, text, rewrite);
	if (handleRead) return handleRead.kind === 'lowered' ? handleRead.node : null;

	// Ahead of the recorded reads, for the same reason the handle read refuses a
	// row local: inside the row, the row's name is the row's item.
	const localRead = localReadNode(node, parent, text, rewrite);
	if (localRead) return localRead;

	const read = rewrite.reads.find((candidate) => candidate.source === text);
	if (!read) return null;

	const slot = rewrite.valueSlots.find((candidate) => captureSlotMatchesRead(candidate, read));
	if (slot) return callNode(memberChainNode('context.capture.read'), [literalNode(slot.id)]);
	const updaterRead = rewrite.writeValueInput.updaterRead;
	if (updaterRead && readsUpdated(read, updaterRead)) return identifierNode(updaterRead.name);

	return graphReadCall({
		callee: 'context.graph.read',
		graphNodeId: read.graphNodeId,
		path: read.path,
	});
}

const readsUpdated = (
	read: LoweredStateRead,
	target: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> },
): boolean =>
	read.graphNodeId === target.graphNodeId &&
	read.path.length === target.path.length &&
	read.path.every((segment, index) => segment === target.path[index]);

// An `await` or `yield` in the value itself, not in a function inside it: the read before it runs earlier than the write.
function pausesOutsideFunctions(node: AnyNode): boolean {
	if (node.type === 'AwaitExpression' || node.type === 'YieldExpression') return true;
	if (isFunctionLikeNode(node)) return false;
	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
		if (Array.isArray(child)) {
			if (child.some((item) => isNode(item) && pausesOutsideFunctions(item))) return true;
		} else if (isNode(child) && pausesOutsideFunctions(child)) return true;
	}
	return false;
}

// Whether a node is, by the state lowering's own reads, exactly the state and path an assignment replaces.
function isAssignedStateRead(
	node: AnyNode,
	target: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> },
	rewrite: EventHandlerRewrite,
): boolean {
	const text = valueNodeText(node, rewrite.source);
	if (!text) return false;
	const read =
		rewrite.reads.find((candidate) => candidate.source === text) ??
		rewrite.writeValueInput.graphReads.find((candidate) => candidate.source === text);
	return (
		!!read &&
		readsUpdated(read, target) &&
		!rewrite.valueSlots.some((candidate) => captureSlotMatchesRead(candidate, read))
	);
}

// `pending.filter(...)`, `pending.filter(...).map(...)`: a method on the assigned state's own value.
function callsAssignedStateMethod(
	node: AnyNode,
	target: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> },
	rewrite: EventHandlerRewrite,
): boolean {
	const callee = node.callee as AnyNode | undefined;
	if (node.optional === true || callee?.type !== 'MemberExpression' || callee.computed === true) return false;
	const receiver = callee.object as AnyNode | undefined;
	if (!receiver) return false;
	return receiver.type === 'CallExpression'
		? callsAssignedStateMethod(receiver, target, rewrite)
		: isAssignedStateRead(receiver, target, rewrite);
}

type AssignedTarget = { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
// A part of an update's value that must run once, before the update: a call, or the copy of what a spread iterates.
type OncePart = { readonly node: AnyNode; readonly spread: boolean };

// An update runs again on the value a page still shows, so its value repeats only reads; a call, `new` or spread of
// something else runs once ahead of it and the replay reuses its result. `null` when that cannot keep the value's
// meaning: the part reads the assigned state, sits in a function or a branch that may skip it, or is a `delete`.
function replayedValueParts(
	node: AnyNode,
	target: AssignedTarget,
	rewrite: EventHandlerRewrite,
	branch = false,
	insideFunction = false,
	parts: OncePart[] = [],
): OncePart[] | null {
	const once = (part: AnyNode, spread: boolean): OncePart[] | null =>
		insideFunction || branch || readsAssignedNode(part, target, rewrite) ? null : (parts.push({ node: part, spread }), parts);
	if (isAssignedStateRead(node, target, rewrite)) return insideFunction ? null : parts;
	if (node.type === 'UnaryExpression' && node.operator === 'delete') return null;
	if (
		node.type === 'NewExpression' ||
		node.type === 'TaggedTemplateExpression' ||
		node.type === 'ImportExpression' ||
		(node.type === 'CallExpression' && !callsAssignedStateMethod(node, target, rewrite))
	)
		return once(node, false);
	const inside = insideFunction || isFunctionLikeNode(node);
	const iterated = node.type === 'ArrayExpression' || node.type === 'CallExpression' ? asNodes(node.type === 'ArrayExpression' ? node.elements : node.arguments) : [];
	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
		if (key === 'property' && node.type === 'MemberExpression' && node.computed !== true) continue;
		const skippable =
			branch ||
			node.type === 'ChainExpression' ||
			(node.type === 'LogicalExpression' && key === 'right') ||
			(node.type === 'ConditionalExpression' && key !== 'test');
		for (const item of Array.isArray(child) ? child : [child]) {
			if (!isNode(item)) continue;
			const spread = item.type === 'SpreadElement' && iterated.includes(item) && isNode(item.argument) ? item.argument : undefined;
			const ownValue =
				spread && (spread.type === 'CallExpression' ? callsAssignedStateMethod(spread, target, rewrite) : isAssignedStateRead(spread, target, rewrite));
			const walked =
				spread && !ownValue
					? once(spread, true)
					: replayedValueParts(item, target, rewrite, skippable, inside, parts);
			if (!walked) return null;
		}
	}
	return parts;
}

// Whether a node reads the assigned state's graph node at any path, inside functions too.
function readsAssignedNode(node: AnyNode, target: AssignedTarget, rewrite: EventHandlerRewrite): boolean {
	const text = valueNodeText(node, rewrite.source);
	const read =
		text &&
		(rewrite.reads.find((candidate) => candidate.source === text) ??
			rewrite.writeValueInput.graphReads.find((candidate) => candidate.source === text));
	if (read && read.graphNodeId === target.graphNodeId) return true;
	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
		if (key === 'property' && node.type === 'MemberExpression' && node.computed !== true) continue;
		for (const item of Array.isArray(child) ? child : [child])
			if (isNode(item) && readsAssignedNode(item, target, rewrite)) return true;
	}
	return false;
}

// Whether the handler writes the assigned path, or a path holding or inside it, anywhere but this assignment: a once
// part run ahead of the update could reach that write, which JavaScript runs after reading the value it replaces.
function writesOverlapElsewhere(authored: LoweredStateWrite, target: AssignedTarget, rewrite: EventHandlerRewrite): boolean {
	return (rewrite.symbol.writes ?? []).some((other) => {
		if (other === authored || other.graphNodeId !== target.graphNodeId) return false;
		const path = other.through ? other.through.path : other.path;
		const shared = Math.min(path.length, target.path.length);
		return path.slice(0, shared).every((segment, index) => segment === target.path[index]);
	});
}

// The value with each once part standing as the parameter that carries its result.
function withOnceParameters(node: AnyNode, parts: ReadonlyArray<OncePart>, names: ReadonlyArray<string>): AnyNode {
	const index = parts.findIndex((part) => part.node === node);
	if (index >= 0) return { type: 'Identifier', name: names[index] } as AnyNode;
	const copy: Record<string, unknown> = { ...(node as Record<string, unknown>) };
	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
		if (Array.isArray(child)) copy[key] = child.map((item) => (isNode(item) ? withOnceParameters(item, parts, names) : item));
		else if (isNode(child)) copy[key] = withOnceParameters(child, parts, names);
	}
	return copy as AnyNode;
}

// `((once) => <update>)(<part>)`: each part runs once, ahead of the update, and the replay reuses it.
function onceAheadOfUpdate(
	update: EmissionNode,
	parts: ReadonlyArray<OncePart>,
	names: ReadonlyArray<string>,
	rewrite: EventHandlerRewrite,
): EmissionNode {
	if (parts.length === 0) return update;
	return callNode(
		arrowFunctionNode(names, update),
		parts.map(({ node, spread }) => {
			const value = eventWriteValueNode(node, rewrite);
			return spread ? arrayNode([spreadNode(value)]) : value;
		}),
	);
}

function onceParameterNames(node: AnyNode, count: number): string[] {
	const taken = new Set<string>();
	collectIdentifierNames(node, taken);
	const names: string[] = [];
	for (let index = 0; names.length < count; index++) {
		const name = index === 0 ? 'once' : `once${index}`;
		if (!taken.has(name)) names.push(name);
	}
	return names;
}

// Whether a value reads the assigned state outside any function inside it.
function readsAssignedState(
	node: AnyNode,
	target: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> },
	rewrite: EventHandlerRewrite,
): boolean {
	if (isAssignedStateRead(node, target, rewrite)) return true;
	if (isFunctionLikeNode(node)) return false;
	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
		if (key === 'property' && node.type === 'MemberExpression' && node.computed !== true) continue;
		if (Array.isArray(child)) {
			if (child.some((item) => isNode(item) && readsAssignedState(item, target, rewrite))) return true;
		} else if (isNode(child) && readsAssignedState(child, target, rewrite)) return true;
	}
	return false;
}

/**
 * `context.locals?.<name>` for a `@for` row local read as a value.
 *
 * The row's item is not in the graph — the repeat runtime hands it to the module
 * through `context.locals` — so a read of it matches no `LoweredStateRead` and
 * used to survive as the authored name. When that name also named a graph
 * binding the unresolved-reference guard failed the build; when it named nothing
 * else, the module shipped referring to an identifier it never binds. Both reach
 * `context.locals` here, by the same route `localValueNode` already gives the
 * right-hand side of a write, so `measure(row.id)` and `picked = row.id` name
 * one value.
 *
 * The path must be static dotted text: `row[i]` is refused so the walk descends
 * instead and lowers the base and the computed key separately, and a callee is
 * refused because an optional chain cannot be called in that position — both
 * leave the name authored rather than emitting something the route cannot say.
 */
function localReadNode(
	node: AnyNode,
	parent: AnyNode | undefined,
	text: string,
	rewrite: EventHandlerRewrite,
): EmissionNode | null {
	if (rewrite.localNames.size === 0) return null;
	if (node.type !== 'Identifier' && node.type !== 'MemberExpression') return null;
	if (parent?.type === 'CallExpression' || parent?.type === 'NewExpression') {
		if (parent.callee === node) return null;
	}

	const path = staticDottedPath(text);
	if (!path || !rewrite.localNames.has(path[0] ?? '')) return null;

	return optionalPathNode(memberChainNode('context.locals'), [
		...rowLocalPath(rewrite.localNames, path[0]!),
		...path.slice(1),
	]);
}

/**
 * The lowered graph call for a write whose authored node this is.
 *
 * A write the lowering cannot express is left as the author wrote it, which is
 * what the string path does when `emitEventWriteExpression` returns `null`: the
 * span is dropped from the replacement list and the authored text survives.
 */
function eventWriteNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode | null {
	const writes = rewrite.symbol.writes ?? [];

	return (
		matchedWriteNode(node, writes, rewrite, (write) => !rewrite.claimedWrites.has(write)) ??
		// A shared() method called twice in one handler — `modal.setOpen(true)` in
		// the body and `modal.setOpen(false)` inside an options callback — is
		// inlined once per call site, so the same authored write appears twice in
		// the source being walked. The lowering upstream records it once, and
		// consuming that record on the first copy left the second naming the
		// factory-local instance: a ReferenceError on dispatch that nothing said.
		// A record another occurrence already claimed still describes this one —
		// the graph node, path and operator all come from the node's own text — so
		// the second copy lowers off the same record rather than being left alone.
		matchedWriteNode(node, writes, rewrite, (write) => rewrite.claimedWrites.has(write))
	);
}

function matchedWriteNode(
	node: AnyNode,
	writes: ReadonlyArray<LoweredStateWrite>,
	rewrite: EventHandlerRewrite,
	admits: (write: LoweredStateWrite) => boolean,
): EmissionNode | null {
	for (const write of writes) {
		if (!admits(write)) continue;
		if (!eventWriteNodeMatches(node, write, rewrite.source)) continue;

		const lowered = loweredEventWriteNode(node, write, rewrite);
		if (!lowered) continue;

		rewrite.claimedWrites.add(write);
		return lowered;
	}

	return null;
}

/**
 * Whether this node is the authored form of that write.
 *
 * Matched on shape and on the target's own authored text, never on an offset:
 * the string path's `handlerBodyWriteSpan` reconstructs a span by subtracting
 * the symbol's start from the write's, then falls back to `indexOf` on a
 * re-assembled source string when that lands wrong.
 */
function eventWriteNodeMatches(node: AnyNode, write: LoweredStateWrite, source: string): boolean {
	if (write.operation === 'assign') {
		if (node.type !== 'AssignmentExpression') return false;
		if (node.operator !== (write.assignmentOperator ?? '=')) return false;

		return isNode(node.left) && valueNodeText(node.left, source) === write.source;
	}

	if (write.operation === 'update') {
		if (node.type !== 'UpdateExpression') return false;
		if (write.updateOperator && node.operator !== write.updateOperator) return false;
		if (write.prefix !== undefined && node.prefix !== write.prefix) return false;

		return isNode(node.argument) && valueNodeText(node.argument, source) === write.source;
	}

	if (write.operation === 'delete') {
		if (node.type !== 'UnaryExpression' || node.operator !== 'delete') return false;

		return isNode(node.argument) && valueNodeText(node.argument, source) === write.source;
	}

	if (write.operation === 'call' && write.objectAssign) {
		if (node.type !== 'CallExpression' || !isNode(node.callee)) return false;
		if (valueNodeText(node.callee, source) !== 'Object.assign') return false;
		const target = asNodes(node.arguments)[0];
		return !!target && valueNodeText(target, source) === write.source;
	}

	if (write.operation === 'call') {
		if (node.type !== 'CallExpression' || !isNode(node.callee)) return false;

		const callee = node.callee;
		if (callee.type !== 'MemberExpression' || callee.computed === true) return false;
		if (!isNode(callee.object) || !isNode(callee.property)) return false;
		if (callee.property.type !== 'Identifier' || callee.property.name !== write.method) {
			return false;
		}

		return valueNodeText(callee.object, source) === write.source;
	}

	return false;
}

/** The band-local twin of `emitEventWrite`, built from the authored node. */
function loweredEventWriteNode(
	node: AnyNode,
	authored: LoweredStateWrite,
	rewrite: EventHandlerRewrite,
): EmissionNode | null {
	const write = authored.through ? { ...authored, path: authored.through.path } : authored;
	const pathNode = rowItemPathNode(write);
	const throughCallee = (method: 'write' | 'update' | 'delete' | 'call') =>
		authored.through
			? memberNode(writeThroughCall(authored.through, authored.graphNodeId), method)
			: undefined;
	if (write.operation === 'assign') {
		if (!isNode(node.right)) return null;
		const right = node.right;
		const logical = write.assignmentOperator === '&&=' || write.assignmentOperator === '||=' || write.assignmentOperator === '??=';
		const replayable = !containsWriteExpression(right) && !pausesOutsideFunctions(right);
		// A plain assignment whose value reads exactly what it replaces is an update, so a page still showing an earlier value applies it there too.
		const onceParts = !replayable
			? null
			: write.assignmentOperator
				? replayedValueParts(right, write, rewrite, logical)
				: !write.row && !write.through && readsAssignedState(right, write, rewrite)
					? replayedValueParts(right, write, rewrite)
					: null;
		const parts = !onceParts || (onceParts.length > 0 && writesOverlapElsewhere(authored, write, rewrite)) ? null : onceParts;
		const names = parts ? onceParameterNames(right, parts.length) : [];
		const replayed = parts && parts.length > 0 ? withOnceParameters(right, parts, names) : right;
		const updaterRead =
			parts && !write.assignmentOperator
				? { graphNodeId: write.graphNodeId, path: write.path, name: freshUpdaterParameter(right as unknown as EmissionNode) }
				: undefined;
		const value = eventWriteValueNode(
			parts ? replayed : right,
			updaterRead ? { ...rewrite, writeValueInput: { ...rewrite.writeValueInput, updaterRead } } : rewrite,
		);
		if (!value) return null;
		const operator = write.assignmentOperator ? EVENT_COMPOUND_ASSIGNMENT_OPERATORS.get(write.assignmentOperator) : undefined;
		if (write.assignmentOperator && !operator) return null;
		const combined = (current: EmissionNode) =>
			!operator
				? value
				: operator === '&&' || operator === '||' || operator === '??'
					? logicalNode(operator, current, value)
					: binaryNode(operator, current, value);

		if (parts) {
			const parameterName = updaterRead?.name ?? freshUpdaterParameter(value);
			return onceAheadOfUpdate(
				graphUpdateCall({
					calleeNode: throughCallee('update'),
					graphNodeId: write.graphNodeId,
					path: write.path,
					pathNode,
					returnValue: 'next',
					parameterName,
					updateExpression: combined(identifierNode(parameterName)),
				}),
				parts,
				names,
				rewrite,
			);
		}
		// A compound right side that cannot replay is read and written once, in JavaScript's order.
		const current = operator && isNode(node.left) ? eventWriteValueNode(node.left, rewrite) : undefined;
		if (operator && !current) return null;
		return graphWriteCall({
			calleeNode: throughCallee('write'),
			graphNodeId: write.graphNodeId,
			path: write.path,
			pathNode,
			value: current ? combined(current) : value,
		});
	}

	if (write.operation === 'update' && write.updateOperator) {
		return graphUpdateCall({
			calleeNode: throughCallee('update'),
			graphNodeId: write.graphNodeId,
			path: write.path,
			pathNode,
			returnValue: 'next',
			updateExpression: numberStepNode(write.updateOperator),
		});
	}

	if (write.operation === 'delete') {
		return graphDeleteCall({
			calleeNode: throughCallee('delete'),
			graphNodeId: write.graphNodeId,
			path: write.path,
			pathNode,
		});
	}

	if (write.operation === 'call' && write.objectAssign) {
		const args = eventWriteArgumentNodes(node, rewrite);
		if (!args || args.length === 0) return null;
		const [target, ...sources] = args;
		return callNode(identifierNode(OBJECT_ASSIGN_FN), [
			authored.through
				? writeThroughCall(authored.through, authored.graphNodeId)
				: memberChainNode('context.graph'),
			literalNode(write.graphNodeId),
			pathNode ?? stringArrayNode(write.path),
			target!,
			arrayNode(sources),
		]);
	}

	if (write.operation === 'call' && write.method) {
		const args = eventWriteArgumentNodes(node, rewrite);
		if (!args) return null;

		return graphMethodCall({
			calleeNode: throughCallee('call'),
			graphNodeId: write.graphNodeId,
			path: write.path,
			pathNode,
			method: write.method,
			args,
		});
	}

	return null;
}

// The updater's parameter must not shadow a name the authored value reads.
function freshUpdaterParameter(value: EmissionNode): string {
	const names = new Set<string>();
	collectIdentifierNames(value, names);
	let name = 'value';
	for (let index = 1; names.has(name); index++) name = `value${index}`;
	return name;
}

function collectIdentifierNames(node: unknown, names: Set<string>): void {
	if (Array.isArray(node)) {
		for (const item of node) collectIdentifierNames(item, names);
		return;
	}
	if (!node || typeof node !== 'object') return;
	const record = node as Record<string, unknown>;
	if (record.type === 'Identifier' && typeof record.name === 'string') names.add(record.name);
	for (const [key, child] of Object.entries(record)) {
		if (typeof child !== 'object' || EVENT_WALK_IGNORED_KEYS.has(key)) continue;
		if (record.computed !== true && (key === 'property' || key === 'key')) continue;
		collectIdentifierNames(child, names);
	}
}

const ROW_ITEM_PATH_FN = 'marklessRowItemPath';
const WRITE_THROUGH_FN = 'marklessWriteThrough';
const OBJECT_ASSIGN_FN = 'marklessObjectAssign';
const ELEMENT_PATH_FN = 'marklessElementPath';
const CHANGED_FN = 'marklessChanged';
const AFTER_NAVIGATE_FN = 'marklessAfterNavigate';
const ROUTER_NAVIGATE_FN = 'marklessRouterNavigate';
const CATCH_RESET_FN = 'marklessCatchReset';
const REPEATING_TIMER_FN = 'marklessRepeatingTimer';
const MESSAGE_SOURCE_FN = 'marklessMessageSource';
// What the browser pushes without a person asking: what these sources' listeners write refreshes quietly, as a poll does.
const MESSAGE_SOURCE_CONSTRUCTORS = ['EventSource', 'WebSocket'] as const;
// The browser's `setInterval` and message sources, reached bare or through one of these globals.
const GLOBAL_OBJECTS: readonly string[] = ['window', 'globalThis', 'self'];
const QUIET_TURN_ROOTS = ['setInterval', ...MESSAGE_SOURCE_CONSTRUCTORS, ...GLOBAL_OBJECTS];

/** The quiet-turn roots the authored module binds nowhere, so the analyzer resolves each use to the browser's global. */
function quietTurnGlobals(source: SymbolModulesInput['source']): ReadonlySet<string> {
	if (!source) return new Set();
	try {
		const bound = new Set(moduleSemantics(source.source, source.filename).bindings.map((binding) => binding.name));
		return new Set(QUIET_TURN_ROOTS.filter((name) => !bound.has(name)));
	} catch {
		// The semantic pass owns parse diagnostics; an unreadable module wraps nothing.
		return new Set();
	}
}

function reachesBrowserGlobal(callee: AnyNode, rewrite: EventHandlerRewrite, name: string): boolean {
	const global = (node: AnyNode, expected?: string) => {
		const found = getIdentifierName(node);
		return (
			node.type === 'Identifier' &&
			!!found &&
			(expected === undefined || found === expected) &&
			rewrite.quietTurnGlobals.has(found) &&
			!rewrite.boundHandleNames.has(found) &&
			!rewrite.localNames.has(found)
		);
	};
	if (callee.type === 'Identifier') return global(callee, name);
	return (
		callee.type === 'MemberExpression' &&
		callee.computed !== true &&
		isNode(callee.object) &&
		isNode(callee.property) &&
		getIdentifierName(callee.property) === name &&
		callee.object.type === 'Identifier' &&
		GLOBAL_OBJECTS.includes(getIdentifierName(callee.object) ?? '') &&
		global(callee.object)
	);
}

// `setInterval(tick, ms)` keeps its shape; the tick runs as a repeating timer's turn, so the poll it drives refreshes quietly.
function repeatingTimerCallNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode | null {
	if (node.type !== 'CallExpression' || node.optional === true || !isNode(node.callee)) return null;
	if (!reachesBrowserGlobal(node.callee, rewrite, 'setInterval')) return null;
	const [tick, ...rest] = asNodes(node.arguments);
	if (!tick || tick.type === 'SpreadElement') return null;
	const walk = (child: AnyNode) => rewriteEventHandlerNode(child, node, rewrite);
	return {
		...(node as unknown as EmissionNode),
		callee: walk(node.callee),
		arguments: [
			callNode(identifierNode(REPEATING_TIMER_FN), [identifierNode('context'), walk(tick)]),
			...rest.map(walk),
		],
	};
}

// `new EventSource(url)` keeps its shape inside a wrap that runs each listener added to it as a quiet turn.
function messageSourceNewNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode | null {
	if (node.type !== 'NewExpression' || !isNode(node.callee)) return null;
	const callee = node.callee;
	if (!MESSAGE_SOURCE_CONSTRUCTORS.some((name) => reachesBrowserGlobal(callee, rewrite, name))) return null;
	const walk = (child: AnyNode) => rewriteEventHandlerNode(child, node, rewrite);
	return callNode(identifierNode(MESSAGE_SOURCE_FN), [
		identifierNode('context'),
		{
			...(node as unknown as EmissionNode),
			callee: walk(callee),
			arguments: asNodes(node.arguments).map(walk),
		},
	]);
}
const HANDLER_CATCH_FN = 'marklessHandlerCatch';
const HANDLER_CATCH_RETURNED_FN = 'marklessHandlerCatchReturned';
const HANDLER_CATCH_ERROR_NAME = '__marklessHandlerError';

// A value that reads an input beside async values changes in place between settles.
function valuesChangingBetweenSettles(
	semanticGraph: SymbolModulesInput['semanticGraph'],
): ReadonlySet<string> {
	const graphBindings = semanticGraph?.graphBindings ?? [];
	const bindings = new Map(graphBindings.map((binding) => [binding.id, binding]));
	const asyncBacked = (graphNodeId: string) => {
		const binding = bindings.get(graphNodeId);
		return binding?.kind === 'computed' && binding.asyncCapable === true;
	};
	return new Set(
		graphBindings
			.filter((binding) => {
				if (binding.kind !== 'computed') return false;
				const dependencies = binding.dependencies ?? [];
				const readsInput = dependencies.some(
					(dependency) => !asyncBacked(dependency.graphNodeId),
				);
				return binding.async === true
					? readsInput &&
							dependencies.some((dependency) => asyncBacked(dependency.graphNodeId))
					: readsInput;
			})
			.map((binding) => binding.id),
	);
}
const SHOWN_READS_FN = 'marklessShownReads';
const ENTRY_MARK_START_FN = 'marklessEntryMarkStart';
const ENTRY_MARK_END_FN = 'marklessEntryMarkEnd';

function shownReadsStatement(
	reads: ReadonlyArray<{ readonly graphNodeId: string; readonly path: ReadonlyArray<string> }>,
): EmissionNode {
	return {
		type: 'ExpressionStatement',
		expression: {
			type: 'AssignmentExpression',
			operator: '=',
			left: identifierNode('context'),
			right: callNode(identifierNode(SHOWN_READS_FN), [
				identifierNode('context'),
				jsonValueNode(reads.map(({ graphNodeId, path }) => ({ graphNodeId, path }))),
			]),
		},
	};
}

const READS_AFTER_WRITE_FN = 'marklessReadsAfterWrite';
const readAfterWriteDeriveName = (symbolId: string) => `${symbolExportName(symbolId)}_derive`;

function readsAfterWriteStatement(
	derives: ReadonlyArray<ReadAfterWriteDerive>,
	captureSlots: ReadonlyArray<CaptureSlot>,
): EmissionNode {
	return {
		type: 'ExpressionStatement',
		expression: {
			type: 'AssignmentExpression',
			operator: '=',
			left: identifierNode('context'),
			right: callNode(identifierNode(READS_AFTER_WRITE_FN), [
				identifierNode('context'),
				arrayNode(
					derives.map(({ graphNodeId, deriveSymbolId, dependencies }) =>
						arrayNode([
							literalNode(graphNodeId),
							identifierNode(readAfterWriteDeriveName(deriveSymbolId)),
							jsonValueNode(dependencies.map((read) => [read.graphNodeId, read.path])),
							...(captureSlots.some((slot) => slot.deriveSymbolId === deriveSymbolId)
								? [literalNode(`@${deriveSymbolId}`)]
								: []),
						]),
					),
				),
			]),
		},
	};
}

function entryMarkCallStatement(fnName: string, graphNodeIds: ReadonlyArray<string>): EmissionNode {
	return {
		type: 'ExpressionStatement',
		expression: callNode(identifierNode(fnName), [
			identifierNode('context'),
			stringArrayNode(graphNodeIds),
		]),
	};
}

function tryFinallyNode(
	body: ReadonlyArray<EmissionNode>,
	finalizer: ReadonlyArray<EmissionNode>,
): EmissionNode {
	return {
		type: 'TryStatement',
		block: { type: 'BlockStatement', body: [...body] },
		handler: null,
		finalizer: { type: 'BlockStatement', body: [...finalizer] },
	};
}

function catchResetCall(reset: {
	readonly resets: ReadonlyArray<ReadonlyArray<string>>;
}): EmissionNode {
	return callNode(identifierNode(CATCH_RESET_FN), [
		memberChainNode('context.graph'),
		jsonValueNode(reset.resets),
	]);
}

// An async handler's rejection renders in its nearest `@catch` instead of reaching the page uncaught.
function handlerCatchNode(
	body: ReadonlyArray<EmissionNode>,
	runnerGraphNodeId: string,
): EmissionNode {
	return {
		type: 'TryStatement',
		block: { type: 'BlockStatement', body: body.map(awaitReturns) },
		handler: {
			type: 'CatchClause',
			param: identifierNode(HANDLER_CATCH_ERROR_NAME),
			body: {
				type: 'BlockStatement',
				body: [
					{
						type: 'ExpressionStatement',
						expression: callNode(identifierNode(HANDLER_CATCH_FN), [
							identifierNode('context'),
							literalNode(runnerGraphNodeId),
							identifierNode(HANDLER_CATCH_ERROR_NAME),
						]),
					},
				],
			},
		},
		finalizer: null,
	};
}

// A plain handler's returned promise rejects into its nearest `@catch`; one it only starts does not.
function catchReturnedPromises(node: EmissionNode, runnerGraphNodeId: string): EmissionNode {
	if (FUNCTION_NODE_TYPES.has(node.type)) return node;
	if (node.type === 'ReturnStatement' && node.argument)
		return {
			...node,
			argument: callNode(identifierNode(HANDLER_CATCH_RETURNED_FN), [
				identifierNode('context'),
				literalNode(runnerGraphNodeId),
				node.argument as EmissionNode,
			]),
		};
	const next: Record<string, unknown> = { ...node };
	for (const [key, value] of Object.entries(node)) {
		if (Array.isArray(value))
			next[key] = value.map((item) =>
				isEmissionNode(item) ? catchReturnedPromises(item, runnerGraphNodeId) : item,
			);
		else if (isEmissionNode(value)) next[key] = catchReturnedPromises(value, runnerGraphNodeId);
	}
	return next as EmissionNode;
}

// A returned promise rejects after the `try` it sits in has exited unless the return awaits it.
function awaitReturns(node: EmissionNode): EmissionNode {
	if (FUNCTION_NODE_TYPES.has(node.type)) return node;
	if (node.type === 'ReturnStatement')
		return node.argument
			? { ...node, argument: { type: 'AwaitExpression', argument: node.argument } }
			: node;
	const next: Record<string, unknown> = { ...node };
	for (const [key, value] of Object.entries(node)) {
		if (Array.isArray(value))
			next[key] = value.map((item) => (isEmissionNode(item) ? awaitReturns(item) : item));
		else if (isEmissionNode(value)) next[key] = awaitReturns(value);
	}
	return next as EmissionNode;
}

const FUNCTION_NODE_TYPES = new Set([
	'FunctionDeclaration',
	'FunctionExpression',
	'ArrowFunctionExpression',
]);

function isEmissionNode(value: unknown): value is EmissionNode {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as { type?: unknown }).type === 'string'
	);
}

// A `@catch (error, reset)` reset the handler names, unless one of its own bindings shadows it.
function catchResetNamed(node: AnyNode, rewrite: EventHandlerRewrite) {
	if (
		node.type !== 'Identifier' ||
		(rewrite.symbol.kind !== 'event-handler' && rewrite.symbol.kind !== 'callback-prop')
	)
		return undefined;
	const name = getIdentifierName(node);
	if (!name || rewrite.boundHandleNames.has(name)) return undefined;
	return rewrite.symbol.catchResets?.find((reset) => reset.name === name);
}

function catchResetNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode | null {
	if (node.type === 'CallExpression' && isNode(node.callee)) {
		const reset = catchResetNamed(node.callee, rewrite);
		return reset ? catchResetCall(reset) : null;
	}
	const reset = catchResetNamed(node, rewrite);
	return reset ? arrowFunctionNode([], catchResetCall(reset)) : null;
}

// The graph a write through a handler local lands on: where the local's value lives, found at dispatch.
function writeThroughCall(through: LoweredWriteThrough, graphNodeId: string): EmissionNode {
	let basePath = stringArrayNode(through.basePath);
	for (const step of through.enclosing ?? [])
		basePath = callNode(identifierNode(ELEMENT_PATH_FN), [
			identifierNode('context'),
			literalNode(graphNodeId),
			basePath,
			identifierNode(step.local),
			stringArrayNode(step.path),
		]);
	return callNode(identifierNode(WRITE_THROUGH_FN), [
		identifierNode('context'),
		literalNode(graphNodeId),
		basePath,
		identifierNode(through.local),
		literalNode(through.element),
	]);
}

// The row element's path is found at dispatch from the item the row was dispatched with.
function rowItemPathNode(write: LoweredStateWrite): EmissionNode | undefined {
	return write.row ? rowItemPathCall(write, write.row) : undefined;
}

// A nested row's collection path is the enclosing row's own path call.
function rowItemPathCall(write: LoweredStateWrite, row: LoweredRowItem): EmissionNode {
	return callNode(identifierNode(ROW_ITEM_PATH_FN), [
		identifierNode('context'),
		literalNode(write.graphNodeId),
		row.enclosing ? rowItemPathCall(write, row.enclosing) : stringArrayNode(write.path),
		literalNode(row.itemName),
		row.keyPath ? stringArrayNode(row.keyPath) : literalNode(null),
		stringArrayNode(row.itemPath),
		...(row.keyParts ? [jsonValueNode(row.keyParts)] : []),
	]);
}

/** `Number(value) + 1` / `Number(value) - 1`, the updater both step forms emit. */
function numberStepNode(updateOperator: string): EmissionNode {
	return binaryNode(
		updateOperator === '++' ? '+' : '-',
		callNode(identifierNode('Number'), [identifierNode('value')]),
		literalNode(1),
	);
}

/** The band-local twin of `supportedArgumentSources`, node-shaped. */
function eventWriteArgumentNodes(
	node: AnyNode,
	rewrite: EventHandlerRewrite,
): EmissionNode[] | null {
	const args: EmissionNode[] = [];

	for (const argument of Array.isArray(node.arguments) ? node.arguments : []) {
		if (!isNode(argument)) return null;

		if (argument.type === 'SpreadElement') {
			if (!isNode(argument.argument)) return null;

			args.push(spreadNode(eventWriteValueNode(argument.argument, rewrite)));
			continue;
		}

		if (containsWriteExpression(argument)) {
			args.push(rewriteEventHandlerNode(argument, node, rewrite));
			continue;
		}

		args.push(eventWriteValueNode(argument, rewrite));
	}

	return args;
}

/**
 * The band-local twin of `eventWriteValueSource`, from an authored node.
 *
 * A value that carries a function body carries STATEMENTS, and a statement can
 * write graph state: `s.timer = setInterval(() => { s.count = s.count + 1; })`
 * is the ordinary timer shape. The value band below knows only reads, so it
 * matched the tick's assignment TARGET against the recorded read of the same
 * text and emitted `context.graph.read(...) = ...` — a module that parses and
 * throws `Invalid left-hand side in assignment` on every tick.
 *
 * Such a value is handed to the handler band instead, which is the one band that
 * lowers a write. It also fails closed on a write it cannot lower:
 * `unclaimedWriteNode` leaves the authored target standing and the
 * unresolved-reference guard fails the compile naming it. The routing is
 * conditional only to keep the emitted bytes of every function-free value
 * exactly where they were; the value band cannot lower a function anyway, so
 * every value routed here was already falling through to the read rewrite.
 */
function eventWriteValueNode(node: AnyNode, rewrite: EventHandlerRewrite): EmissionNode {
	if (containsFunctionLikeNode(node) || containsWriteExpression(node))
		return rewriteEventHandlerNode(node, undefined, rewrite);

	return (
		valueExpressionNode(node, rewrite.source, rewrite.writeValueInput) ??
		releasingAwaits(rewriteGraphReadsAndLocals(node, rewrite.source, rewrite.writeValueInput))
	);
}

function releasingAwaits(node: EmissionNode): EmissionNode {
	const rewritten = rewriteEventHandlerChildren(node as unknown as AnyNode, (child) =>
		releasingAwaits(child as unknown as EmissionNode),
	);
	return rewritten.type === 'AwaitExpression'
		? { ...rewritten, argument: releasingDispatchNode(rewritten.argument as EmissionNode) }
		: rewritten;
}

function containsWriteExpression(node: AnyNode): boolean {
	if (node.type === 'AssignmentExpression' || node.type === 'UpdateExpression') return true;

	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;

		if (Array.isArray(child)) {
			if (child.some((item) => isNode(item) && containsWriteExpression(item))) return true;
			continue;
		}
		if (isNode(child) && containsWriteExpression(child)) return true;
	}

	return false;
}

function containsFunctionLikeNode(node: AnyNode): boolean {
	if (isFunctionLikeNode(node)) return true;

	for (const [key, child] of Object.entries(node)) {
		if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;

		if (Array.isArray(child)) {
			if (child.some((item) => isNode(item) && containsFunctionLikeNode(item))) return true;
			continue;
		}
		if (isNode(child) && containsFunctionLikeNode(child)) return true;
	}

	return false;
}

/**
 * What this band does with a text that state lowering resolved to a handle.
 *
 * `null` means the text is no handle read, which sends the caller on to the
 * graph-read case. `refused` means it IS one and this band cannot spell it, and
 * that answer must NOT fall through: the graph read matches the same text and
 * would emit `graph.read("element:els", ["0", "id"])`, which answers `undefined`
 * with nothing to say so. Leaving the authored name standing instead is the
 * shape `unresolvedGraphReferences` sees, and the compile fails naming it.
 */
type ElementHandleValueLowering =
	| { readonly kind: 'lowered'; readonly node: EmissionNode }
	| { readonly kind: 'refused' };

function elementHandleReadLowering(
	node: AnyNode,
	text: string,
	rewrite: EventHandlerRewrite,
): ElementHandleValueLowering | null {
	return elementHandleValueLowering(
		node,
		text,
		rewrite.elementHandleReads,
		rewrite.localNames,
		rewrite.boundHandleNames,
	);
}

/**
 * `context.getElementHandle("panel")`, for a handle read as a VALUE.
 *
 * A member chain THROUGH the handle keeps its tail: `box.tagName.length` lowers
 * to `context.getElementHandle("element:box")?.tagName.length`, and `els[0].id`
 * to `context.getElementHandle("element:els")?.[0].id`. The tail is rebuilt from
 * the authored member nodes, so `[...]` and `?.` survive as written.
 *
 * A row-local of the same name wins: inside a keyed row `item` is the row's own
 * item, whatever a module-level handle is called. That is the same precedence
 * `localValueNode` applies in the value band.
 *
 * Both bands call this one function, because a handle is read in both: the
 * handler walk reaches statement-position reads, and the value band reaches the
 * right-hand side of every state write the handler makes.
 */
function elementHandleValueLowering(
	node: AnyNode,
	text: string,
	handleReads: ReadonlyArray<LoweredElementHandleRead>,
	localNames: ReadonlySet<string>,
	shadowedNames: ReadonlySet<string> = new Set(),
): ElementHandleValueLowering | null {
	if (handleReads.length === 0) return null;
	const handle = handleReads.find((candidate) => candidate.source === text);
	if (!handle) return null;

	const hops: AnyNode[] = [];
	let root = unwrapHandleReadWrappers(node);
	for (const segment of [...(handle.path ?? [])].reverse()) {
		if (root?.type !== 'MemberExpression' || !memberHopNames(root, segment)) {
			return { kind: 'refused' };
		}
		hops.unshift(root);
		root = unwrapHandleReadWrappers(root.object as AnyNode | undefined);
	}
	const rootName = root ? chainRootName(root) : undefined;
	if (rootName !== undefined && localNames.has(rootName)) return null;
	// A nested function's own binding of the name is that binding, so the authored text stays.
	if (rootName !== undefined && shadowedNames.has(rootName)) return { kind: 'refused' };
	// What is left once the tail is removed has to be the handle itself: `box`,
	// or `t.panelEl` reached through a shared() instance.
	if (!root || !namesHandle(root, handle.handleName)) return { kind: 'refused' };

	const call = elementHandleLookupNode(handle.handleId, handle.handleName, handle.required);
	return {
		kind: 'lowered',
		node: hops.length === 0 ? call : elementHandleTailNode(call, hops),
	};
}

function unwrapHandleReadWrappers(node: AnyNode | undefined): AnyNode | undefined {
	let current = node;
	while (
		current?.type === 'ChainExpression' ||
		current?.type === 'ParenthesizedExpression' ||
		current?.type === 'TSNonNullExpression'
	) {
		current = current.expression as AnyNode | undefined;
	}
	return current;
}

// `.id` and `[0]` are the hops state lowering records as `id` and `0`.
function memberHopNames(member: AnyNode, segment: string): boolean {
	const property = member.property as AnyNode | undefined;
	if (!property) return false;
	if (member.computed !== true) return property.type === 'Identifier' && property.name === segment;
	return (
		property.type === 'Literal' &&
		(typeof property.value === 'string' || typeof property.value === 'number') &&
		String(property.value) === segment
	);
}

function namesHandle(node: AnyNode, handleName: string): boolean {
	if (node.type === 'Identifier') return node.name === handleName;
	const property = node.property as AnyNode | undefined;
	return (
		node.type === 'MemberExpression' &&
		node.computed !== true &&
		property?.type === 'Identifier' &&
		property.name === handleName
	);
}

function chainRootName(node: AnyNode): string | undefined {
	let current: AnyNode | undefined = node;
	while (current?.type === 'MemberExpression')
		current = unwrapHandleReadWrappers(current.object as AnyNode | undefined);
	return current?.type === 'Identifier' && typeof current.name === 'string'
		? current.name
		: undefined;
}

/**
 * `context.getElementHandle("element:box")?.tagName.length`.
 *
 * The first hop is always optional: the registry answers `undefined` for a
 * handle whose element never mounted. Every later hop keeps the author's own
 * `?.` or not, so a misspelled property is not hidden behind `undefined`.
 */
function elementHandleTailNode(base: EmissionNode, hops: ReadonlyArray<AnyNode>): EmissionNode {
	let expression = base;
	for (const [index, hop] of hops.entries()) {
		expression = {
			...(hop as unknown as EmissionNode),
			object: expression,
			property: hop.property as unknown as EmissionNode,
			computed: hop.computed === true,
			optional: index === 0 || hop.optional === true,
		};
	}

	return { type: 'ChainExpression', expression };
}

/**
 * `context.getElementHandle("clip")`, and for a handle declared without `| undefined`,
 * `?? (dev ? void console.warn(...) : undefined)`: production keeps today's quiet miss.
 */
function elementHandleLookupNode(
	key: string,
	handleName: string,
	required: true | undefined,
): EmissionNode {
	const lookup = callNode(memberChainNode('context.getElementHandle'), [literalNode(key)]);
	if (!required) return lookup;
	return logicalNode(
		'??',
		lookup,
		conditionalNode(
			devEnabledNode(),
			unaryNode(
				'void',
				callNode(memberChainNode('console.warn'), [
					literalNode(
						`markless: "${handleName}" is not on the page, so this read does nothing. Its component was removed before this code ran (a late click, a timer, or code after an await). If it can be missing, declare it element<… | undefined>() and check it.`,
					),
				]),
			),
			identifierNode('undefined'),
		),
	);
}

/** `context.getElementHandle("chart")?.setData(1)`. */
function elementHandleCallNode(
	node: AnyNode,
	text: string,
	rewrite: EventHandlerRewrite,
): EmissionNode | null {
	if (node.type !== 'CallExpression' || !text) return null;

	for (const call of rewrite.elementHandleCalls) {
		if (rewrite.claimedHandleCalls.has(call)) continue;
		if (text !== call.source) continue;

		const args = elementHandleArgumentNodes(node, call, rewrite);
		if (!args) return null;

		rewrite.claimedHandleCalls.add(call);
		return {
			type: 'ChainExpression',
			expression: {
				type: 'CallExpression',
				callee: {
					type: 'MemberExpression',
					object: elementHandleLookupNode(call.handleName, call.handleName, call.required),
					property: identifierNode(call.method),
					computed: false,
					optional: true,
				},
				arguments: args,
				optional: false,
			},
		};
	}

	return null;
}

// Optional calls keep rewritten argument effects inside their short-circuit boundary.
function elementHandleArgumentNodes(
	node: AnyNode,
	call: EventElementHandleCall,
	rewrite: EventHandlerRewrite,
): EmissionNode[] | null {
	const supported = call.argumentSources.every(
		(argument) =>
			EVENT_HANDLE_ARGUMENT_LITERAL.test(argument) ||
			rewrite.eventParameters.includes(argument),
	);
	const callee = isNode(node.callee) ? node.callee : undefined;
	const optionalMember =
		callee?.type === 'MemberExpression' &&
		callee.optional === true &&
		callee.computed !== true &&
		node.optional !== true;
	if (!supported && (!optionalMember || rewrite.boundHandleNames.has(call.handleName)))
		return null;

	const args = Array.isArray(node.arguments) ? node.arguments : [];
	if (args.length !== call.argumentSources.length) return null;
	if (!args.every((argument) => isNode(argument))) return null;

	return supported
		? (args as unknown as EmissionNode[])
		: args.map((argument) => rewriteEventHandlerNode(argument, node, rewrite));
}

/**
 * The scalar-leaf body, when this handler is one: a single path-free write and
 * nothing else but event guards.
 *
 * The string path decides this over text — it deletes the authored write and the
 * guard calls from the body string and asks whether anything but semicolons is
 * left. Decided here from the parsed statements instead, which is why a guard
 * written `e.preventDefault()` without its semicolon, or across two lines, lands
 * on the same answer as the canonical spelling.
 */
function eventHandlerScalarLeafStatements(
	input: EventHandlerEmissionInput,
	projection: EventHandlerProjection | null,
): EmissionNode[] | null {
	const { symbol } = input;
	if (symbol.kind !== 'event-handler') return null;

	const writes = symbol.writes ?? [];
	if (writes.length !== 1) return null;
	if (
		(symbol.moduleImports ?? []).length > 0 ||
		(symbol.elementHandleCalls ?? []).length > 0 ||
		// A handle read needs the resume registry, so this is no scalar leaf.
		(symbol.elementHandleReads ?? []).length > 0
	) {
		return null;
	}

	const write = writes[0];
	if (!write || write.row || write.through || write.path.length !== 0) return null;
	if (!projection) return null;

	const fn = eventHandlerFunctionExpression(projection);
	if (!fn) return null;

	const writeNode = scalarLeafWriteNode(
		eventHandlerBodyNodes(fn),
		write,
		projection.source,
		symbol.parameters ?? [],
	);
	if (!writeNode) return null;

	if (write.operation === 'update' && write.updateOperator) {
		return [
			returnStatementNode(
				graphScalarWriteCall({
					graphNodeId: write.graphNodeId,
					returnValue: 'next',
					updateExpression: numberStepNode(write.updateOperator),
				}),
			),
		];
	}

	if (write.operation !== 'assign' || write.assignmentOperator) return null;

	const right = isNode(writeNode.right) ? writeNode.right : null;
	if (!right) return null;

	const text = valueNodeText(right, projection.source);
	const value = literalValueNode(right, text) ?? localValueNode(text, input.localNames);
	if (!value) return null;

	return [returnStatementNode(graphScalarWriteCall({ graphNodeId: write.graphNodeId, value }))];
}

/**
 * The write's own node, when the body holds nothing else that has to run.
 *
 * `null` for a body that does more, which sends the caller back to the general
 * path — the same fallthrough `scalarWriteLeafSource` returning `null` produces.
 *
 * A body carrying *any* comment is refused, which looks arbitrary until you read
 * what the string path does: `eventHandlerBodyAllowsScalarLeaf` deletes the
 * authored write and the guard calls from the body *text* and asks whether
 * anything but semicolons and whitespace is left, and a comment is left. So the
 * string path already refuses a commented body, and matching it here keeps the
 * two paths choosing the same module shape. Matching also happens to be the only
 * comment-preserving answer available: the leaf shape replaces the whole body
 * with one synthesized call, so taking it would delete the author's comment,
 * which `EMISSION_PRINT_OPTIONS`' `comments: 'all'` exists to prevent.
 */
function scalarLeafWriteNode(
	statements: ReadonlyArray<AnyNode>,
	write: LoweredStateWrite,
	source: string,
	parameters: ReadonlyArray<string>,
): AnyNode | null {
	if (statements.some((statement) => carriesComment(statement))) return null;

	let found: AnyNode | null = null;

	for (const statement of statements) {
		if (statement.type === 'EmptyStatement') continue;

		let expression: AnyNode | null;
		if (statement.type === 'ExpressionStatement' && isNode(statement.expression)) {
			expression = statement.expression;
		} else if (statement.type === 'ReturnStatement') {
			expression = isNode(statement.argument) ? statement.argument : null;
		} else {
			return null;
		}

		if (!expression) continue;
		if (isEventGuardCall(expression, parameters, source)) continue;
		if (!found && eventWriteNodeMatches(expression, write, source)) {
			found = expression;
			continue;
		}

		return null;
	}

	return found;
}

/** Whether any node in this subtree carries an attached comment. */
function carriesComment(root: AnyNode): boolean {
	const seen = new Set<object>();
	const stack: unknown[] = [root];

	while (stack.length > 0) {
		const value = stack.pop();
		if (!value || typeof value !== 'object') continue;
		if (seen.has(value)) continue;
		seen.add(value);

		if (Array.isArray(value)) {
			for (const item of value) stack.push(item);
			continue;
		}

		const node = value as AnyNode;
		if (Array.isArray(node.comments) && node.comments.length > 0) return true;

		for (const [key, child] of Object.entries(node)) {
			if (EVENT_WALK_IGNORED_KEYS.has(key)) continue;
			stack.push(child);
		}
	}

	return false;
}

/** `<parameter>.preventDefault()` / `<parameter>.stopPropagation()`. */
function isEventGuardCall(
	node: AnyNode,
	parameters: ReadonlyArray<string>,
	source: string,
): boolean {
	if (node.type !== 'CallExpression' || !isNode(node.callee)) return false;
	if ((Array.isArray(node.arguments) ? node.arguments : []).length !== 0) return false;

	const callee = node.callee;
	if (callee.type !== 'MemberExpression' || callee.computed === true) return false;
	if (!isNode(callee.object) || !isNode(callee.property)) return false;
	if (callee.property.type !== 'Identifier') return false;
	if (callee.property.name !== 'preventDefault' && callee.property.name !== 'stopPropagation') {
		return false;
	}

	return parameters.includes(valueNodeText(callee.object, source));
}

// ---------------------------------------------------------------------------
// The general symbol-module path through the AST printer.
//
// `emitSymbolModule` is a dispatcher: it reads a planned symbol's kind and hands
// the symbol to the emitter that owns it. Its AST twin is the same dispatch over
// the sibling builders this file already carries, so a caller can ask for one
// symbol's printed module without knowing which band answers.
//
// Two kinds have no AST path to dispatch to yet, and this band says so by name
// rather than by silently emitting nothing: `SYMBOL_MODULE_UNMIGRATED_KINDS`
// records which unit owns each. The branch-update and async-boundary-update
// kinds never reach `emitSymbolModule` at all — `emitSymbolModules` routes them
// before this dispatcher would see them — so they are listed there too.
// ---------------------------------------------------------------------------

export type SymbolModuleEmissionInput = {
	readonly symbol: PlannedSymbol;
	readonly moduleDeclarations: readonly string[];
	readonly moduleImports: readonly SemanticModuleImport[];
	readonly captureSlots: ReadonlyArray<CaptureSlot>;
	readonly semanticGraph: SymbolModulesInput['semanticGraph'];
	readonly renderData: SymbolModulesInput['renderData'];
	readonly omitAuthoredSource: boolean;
	/** The authored file the symbol was extracted from; names the map. */
	readonly sourceFileName: string;
	/** Row-local names in scope; only the event-handler kinds read them. */
	readonly localNames?: ReadonlySet<string>;
	/** Whether some other symbol binds this one as a callback route. */
	readonly usesArgumentVector?: boolean;
	/** `quietTurnGlobals`: names a `setInterval` call or a `new EventSource`/`new WebSocket` reaches the browser's global through. */
	readonly quietTurnGlobals?: ReadonlySet<string>;
};

/** The symbol kinds `buildSymbolModuleEmission` can print from nodes today. */
export const SYMBOL_MODULE_AST_KINDS: ReadonlySet<PlannedSymbol['kind']> = new Set([
	'state-initializer',
	'shared-seed',
	'behavior',
	'async-computed-runner',
	'dom-update',
	'event-handler',
	'callback-prop',
]);

/** The kinds this dispatcher never sees, and where each is emitted instead. */
export const SYMBOL_MODULE_UNMIGRATED_KINDS: ReadonlyMap<PlannedSymbol['kind'], string> = new Map([
	[
		'sync-computed-derive',
		'emitted by emitSyncComputedDeriveModule, which prints through the derive band',
	],
	['branch-update', 'sketch item 3 - routed by emitSymbolModules, never by emitSymbolModule'],
	[
		'async-boundary-update',
		'sketch item 3 - routed by emitSymbolModules, never by emitSymbolModule',
	],
]);

/**
 * Build the print input for one planned symbol, whichever kind it is.
 *
 * `null` means one of two things, and they are distinguished by
 * `SYMBOL_MODULE_AST_KINDS`: either the symbol produces no module at all (a
 * behavior whose function source is not callable, which the string path also
 * drops), or its kind's emitter has not been migrated yet.
 */
export function buildSymbolModuleEmission(
	input: SymbolModuleEmissionInput,
): EmissionPrintInput | null {
	const { symbol } = input;

	if (symbol.kind === 'state-initializer') {
		return buildStateInitializerEmission({
			symbol,
			moduleDeclarations: input.moduleDeclarations,
			moduleImports: input.moduleImports,
			propReads: stateInitializerReads(
				symbol,
				input.semanticGraph,
				input.renderData,
				input.sourceFileName,
			),
			omitAuthoredSource: input.omitAuthoredSource,
			sourceFileName: input.sourceFileName,
		});
	}

	if (symbol.kind === 'shared-seed') {
		return buildSharedSeedEmission({
			symbol,
			propReads: componentPropReads(
				symbol.componentName,
				symbol.source,
				input.semanticGraph,
				input.sourceFileName,
			),
			moduleImports: input.moduleImports,
			sourceFileName: input.sourceFileName,
		});
	}

	if (symbol.kind === 'behavior') {
		if (symbol.graphAccess && symbol.inputSources.length === 0)
			return buildEventHandlerEmission({
				symbol: {
					id: symbol.id,
					kind: 'event-handler',
					hostNodeId: symbol.hostNodeId,
					eventName: 'attach',
					source: symbol.graphAccess.source ?? symbol.functionSource,
					sourceSpan: symbol.graphAccess.sourceSpan,
					parameters: symbol.graphAccess.parameters,
					...(symbol.graphAccess.moduleImports
						? { moduleImports: symbol.graphAccess.moduleImports }
						: {}),
					...(symbol.graphAccess.crossModuleInline
						? { crossModuleInline: symbol.graphAccess.crossModuleInline }
						: {}),
					order: symbol.order,
					reads: browserGraphReads(
						symbol.graphAccess.reads ?? [],
						asyncComputedGraphNodeIds(input.semanticGraph),
					),
					writes: symbol.graphAccess.writes,
					...(symbol.graphAccess.elementHandleReads
						? { elementHandleReads: symbol.graphAccess.elementHandleReads }
						: {}),
					...(symbol.graphAccess.catchResets ? { catchResets: symbol.graphAccess.catchResets } : {}),
				},
				localNames: input.localNames ?? emptyLocalNames,
				captureSlots: [],
				usesArgumentVector: false,
				sourceFileName: input.sourceFileName,
				moduleDeclarations: input.moduleDeclarations,
				moduleImports: input.moduleImports,
				parametersFrom: 'element',
				...(input.quietTurnGlobals ? { quietTurnGlobals: input.quietTurnGlobals } : {}),
				buildResultCalls: callsWithin(symbol.graphAccess.sourceSpan, input.semanticGraph),
			});
		if (!canEmitBehaviorModule(symbol)) return null;

		return buildBehaviorEmission({
			symbol,
			omitAuthoredSource: input.omitAuthoredSource,
			sourceFileName: input.sourceFileName,
			moduleDeclarations: input.moduleDeclarations,
			moduleImports: input.moduleImports,
			buildResultCalls: input.semanticGraph?.buildResultCalls,
		});
	}

	if (symbol.kind === 'async-computed-runner') {
		return buildAsyncComputedRunnerEmission({
			symbol,
			captureSlots: input.captureSlots,
			omitAuthoredSource: input.omitAuthoredSource,
			sourceFileName: input.sourceFileName,
			moduleDeclarations: input.moduleDeclarations,
			moduleImports: input.moduleImports,
		});
	}

	if (symbol.kind === 'dom-update') {
		return buildDomBindingEmission({
			symbol,
			sourceFileName: input.sourceFileName,
			mayBeLoaded: mayComeFromLoadedValue(input.semanticGraph, symbol.graphNodeId),
		});
	}

	if (symbol.kind === 'event-handler' || symbol.kind === 'callback-prop') {
		return buildEventHandlerEmission({
			symbol: withAsyncValueReads(symbol, asyncComputedGraphNodeIds(input.semanticGraph)),
			localNames: input.localNames ?? emptyLocalNames,
			captureSlots: input.captureSlots,
			unfilledCallbackSlotSources: unfilledCallbackSlotSources(input.semanticGraph, symbol),
			usesArgumentVector: input.usesArgumentVector === true,
			sourceFileName: input.sourceFileName,
			moduleDeclarations: input.moduleDeclarations,
			moduleImports: input.moduleImports,
			...(input.quietTurnGlobals ? { quietTurnGlobals: input.quietTurnGlobals } : {}),
			buildResultCalls: callsWithin(symbol.sourceSpan, input.semanticGraph),
		});
	}

	return null;
}

// A symbol with no recorded span is matched against every call the build ran.
function callsWithin(
	span: SourceSpan | undefined,
	semanticGraph: SymbolModuleEmissionInput['semanticGraph'],
): ReadonlyArray<BuildResultCall> {
	const calls = semanticGraph?.buildResultCalls ?? [];
	if (!span) return calls;
	return calls.filter((call) => call.start >= span.start && call.end <= span.end);
}

/** The printed module for one planned symbol, with its source map (invariant 3). */
export function emitSymbolModuleNodes(input: SymbolModuleEmissionInput): EmittedModule | null {
	const emission = buildSymbolModuleEmission(input);
	return emission ? printEmittedModule(emission) : null;
}

// ---------------------------------------------------------------------------
// Test seams.
//
// The string path's value emitters are module-private, and the parity test has
// to run them against the AST path on the same inputs. Exporting them through
// thin wrappers rather than by widening their declarations keeps the swap unit's
// deletion mechanical: these two functions go when the cluster goes, and no
// existing declaration was edited to add them.
// ---------------------------------------------------------------------------

/**
 * The widened module-scope filter, run over emitted modules a caller supplies
 * directly.
 *
 * Every emitter that splices authored text carries the imports that text names,
 * so the import branch is unreachable from an authored file once the carry is
 * right — which is the intent, and which also means an end-to-end fixture can no
 * longer pin it. This seam keeps both branches pinned by handing the real filter
 * and the real diagnostic builder one emitted module that leaves a name free. It
 * runs production's own code: the pass still calls the private
 * `unresolvedGraphReferences` with its full argument set, and nothing here
 * relaxes what that call reports.
 *
 * The declaration branch IS reachable from an authored file: the shared-seed band
 * splices a prop's destructuring default, which may name a same-file `const`, and
 * that band carries imports but not declarations.
 */
export function unresolvedModuleDeclarationDiagnostics(
	modules: ReadonlyArray<GeneratedSymbolModule>,
	moduleDeclaredNames: ReadonlySet<string>,
	moduleImportNames: ReadonlySet<string> = new Set(),
): ReadonlyArray<SymbolModulesDiagnostic> {
	return unresolvedGraphReferences(
		modules,
		[],
		new Set(),
		new Set(),
		new Map(),
		moduleDeclaredNames,
		moduleImportNames,
	).map(unresolvedGraphReferenceDiagnostic);
}

/** The string path's `supportedValueSource`, for parity measurement only. */
/** The string path's `eventWriteValueSource`, for parity measurement only. */
