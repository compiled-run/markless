import {
	type ArrayExpression,
	type BinaryExpression,
	type BindingPattern,
	type BlockStatement,
	type ExportNamedDeclaration,
	type Expression,
	type FunctionDeclaration,
	type Identifier,
	type MemberExpression,
	type Node,
	type ObjectExpression,
	type ObjectPattern,
	type ProgramStatement,
	type TSType,
	type UnaryExpression,
	type VariableDeclaration,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	asNodes,
	childNodes,
	getIdentifierName,
	isFunctionExpressionNode,
	isFunctionNode,
	memberKey,
	ownReturns,
	propertyKey,
	unwrapTypeAssertion,
	walkNode,
} from '../../ast/nodes.ts';
import { moduleExportName } from '../../ast/component-exports.ts';
import { SERIALIZABLE_BUILT_IN_CONSTRUCTORS } from '@markless/serializer';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { placeAuthored, rememberAuthored } from '../../authored-positions.ts';
import { parseModule } from '../../js-ast.ts';
import { isMarklessSourceFile } from '../../source-files.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import type {
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceExport,
	ModuleGraphInterfaceHelperReturn,
	ModuleGraphInterfaceReexport,
	SemanticGraphBinding,
	SemanticLocalBinding,
	SemanticModuleImport,
	SourceSpan,
	SemanticBranchArm,
} from '../../artifacts.ts';
import {
	drawnImport,
	getFrameworkApiForCall,
	getCallName,
	isFrameworkApiName,
	type FrameworkApiName,
} from './imports.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { collectDestructuredAliases, collectWholeBindingAlias } from './collect-aliases.ts';
import { collectAsyncComputedPostAwaitReads, collectGraphDependencies } from './collect-async.ts';
import {
	collectExpressionReads,
	findTemplateValue,
	importedExport,
	importedExportFacts,
	markTemplateValueHandled,
	resolvedSymbolAt,
} from './collect-expressions.ts';
import {
	computedDependencyCycleDiagnostic,
	elementHandleArrayOptionalDiagnostic,
	computedReadsRenderLocalDiagnostic,
	crossModuleHelperStateReturnUnsupportedDiagnostic,
	crossModuleStateImportDiagnostic,
	frameworkApiAliasUnsupportedDiagnostic,
	frameworkImportRequiredDiagnostic,
	helperStateReturnUnsupportedDiagnostic,
	nestedStateCreationDiagnostic,
	stateElementHandleUnsupportedDiagnostic,
	stateFunctionValueUnsupportedDiagnostic,
	unsupportedHelperStateReturnDiagnostic,
	templateAsValueDiagnostic,
	unstableStateCreationSiteDiagnostic,
} from './diagnostics.ts';
import { computedSource, localsUsedBy, type FactoryLocal } from './shared-factory-locals.ts';
import { inlineRenderLocals, writesOutside } from './render-local-inline.ts';
import {
	bindingDeclaredAt,
	constInitializer,
	declaredClass,
	soleDefinition,
	type ModuleSemantics,
} from './shared-ast.ts';
import { rememberComputedBody } from './storage-lookup.ts';
import type { WalkState } from './types.ts';
import { collectSharedInstance, resolveSharedCall } from './collect-shared.ts';
import { collectStorageBinding } from './collect-storage.ts';
import { HeldFunctionValues } from './parameter-writes.ts';
import {
	rememberAssignedClassInstances,
	rememberStateClassBinding,
	stateClassInstances,
} from './state-class-instance.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';

export function collectVariableDeclaration(node: VariableDeclaration, state: WalkState): void {
	const { graphBindings, sharedInstances, aliases } = state.graph;
	const from = [graphBindings.length, sharedInstances.length, aliases.length] as const;
	collectDeclarators(node, state);
	const made = new Set([
		...graphBindings.slice(from[0]).map(({ name }) => name),
		...sharedInstances.slice(from[1]).map(({ localName }) => localName),
		...aliases.slice(from[2]).map(({ name }) => name),
	]);
	if (made.size === 0) return;
	for (const { id } of node.declarations)
		for (const { name, start } of patternIdentifiers(id)) if (made.has(name)) state.graphDeclarations.add(start);
}

function collectDeclarators(node: VariableDeclaration, state: WalkState): void {
	const declarationKind = variableDeclarationKind(node);

	for (const { id, init } of node.declarations) {
		if (init) {
			collectDestructuredAliases(id, init, declarationKind, state);
			collectWholeBindingAlias(id, init, declarationKind, state);
			collectUnsupportedDestructuredLocalBindings(id, init, declarationKind, state);
		}

		const callName = getCallName(init);
		const frameworkApi = getFrameworkApiForCall(init, state.frameworkApiImports);

		if (id.type !== 'Identifier') {
			if (init && collectUnsupportedHelperReturnShape(init, state)) continue;
			for (const local of patternIdentifiers(id)) {
				if (state.graph.aliases.some((alias) => alias.sourceSpan?.start === local.start)) continue;
				state.graph.localDeclarations.push({
					name: local.name,
					scope: localDeclarationScope(state),
					componentName: state.currentComponentName ?? undefined,
				});
			}
			continue;
		}
		if (!init) continue;
		const { name } = id;

		state.graph.localDeclarations.push({
			name,
			scope: localDeclarationScope(state),
			componentName: state.currentComponentName ?? undefined,
			aliasOf: moduleAliasTarget(init, state),
		});

		if (callName && isFrameworkApiName(callName) && !frameworkApi) {
			state.graph.diagnostics.push(
				frameworkImportRequiredDiagnostic(
					callName,
					init,
					state.filename,
					isLocalFrameworkApiShadow(init, state),
					state.source,
				),
			);
			continue;
		}

		const aliasedFrameworkApi = frameworkApiValueReference(init, state);
		if (aliasedFrameworkApi) {
			state.graph.diagnostics.push(
				frameworkApiAliasUnsupportedDiagnostic({
					localName: name,
					apiName: aliasedFrameworkApi,
					declarationKind: declarationKind ?? 'const',
					init,
					filename: state.filename,
				}),
			);
			continue;
		}

		if (collectHelperReturnAlias(id, name, init, declarationKind, state)) {
			continue;
		}

		if (!frameworkApi) {
			collectSharedInstance({
				localName: name,
				declaration: id,
				init,
				state,
			});
		}

		const localBindingAlias = aliasedLocalBinding(init, state);
		if (localBindingAlias) {
			state.graph.localBindings.push({
				name,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				kind: localBindingAlias.kind,
				declarationKind,
				sourceSpan: sourceSpan(id, state.filename),
			});
		}

		if (isFunctionExpressionNode(init)) {
			state.graph.localBindings.push({
				name,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				kind: 'function',
				declarationKind,
				sourceSpan: sourceSpan(id, state.filename),
			});
		}

		if (isClassInstanceValue(init, state.semantic)) {
			state.graph.localBindings.push({
				name,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				kind: 'class-instance',
				declarationKind,
				sourceSpan: sourceSpan(id, state.filename),
			});
		}

		if (isDomNodeValue(init)) {
			state.graph.localBindings.push({
				name,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				kind: 'dom-node',
				declarationKind,
				sourceSpan: sourceSpan(id, state.filename),
			});
		}

		if (isNonSerializableConstantValue(init, state)) {
			state.graph.localBindings.push({
				name,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				kind: 'non-serializable-constant',
				declarationKind,
				sourceSpan: sourceSpan(id, state.filename),
			});
		}

		const syncPolicyConstant = evaluateSyncPolicyConstant(init);
		if (declarationKind === 'const' && syncPolicyConstant.ok) {
			state.graph.syncPolicyConstants.push({
				name,
				value: syncPolicyConstant.value,
			});
		}

		if (!frameworkApi) {
			const templateValue = findTemplateValue(init, state.handledTemplateValues);
			if (templateValue) {
				reportTemplateAsValue(
					state,
					templateValue,
					`${declarationKind ?? 'const'} ${name} = ${expressionSource(init, state.source)}`,
					name,
				);
				markTemplateValueHandled(templateValue, state);
			}
		}

		if (frameworkApi === 'state') {
			const armScope = armLocalStateScope(node, init, state);
			if (state.currentCreationSite && !armScope) {
				reportUnstableCreationSite(name, 'state', init, state.currentCreationSite, state);
				continue;
			}
			const initial = firstArgument(init);
			const nestedApi = findNestedFrameworkApiCall(initial, state);
			if (nestedApi) {
				state.graph.diagnostics.push(
					nestedStateCreationDiagnostic({
						outerApi: 'state',
						nestedApi,
						name,
						init,
						filename: state.filename,
						source: state.source,
					}),
				);
				continue;
			}
			const templateValue = findTemplateValue(initial, state.handledTemplateValues);
			if (templateValue) {
				reportTemplateAsValue(
					state,
					templateValue,
					expressionSource(init, state.source),
					name,
				);
				markTemplateValueHandled(templateValue, state);
				continue;
			}
			const evaluatedInitial = evaluateInitialStateValue(initial, state);
			const partialInitial = evaluatedInitial.ok
				? null
				: partialInitialStateValue(initial, state);
			const storedFunction = findFunctionStateValue(initial, state);
			if (storedFunction)
				state.graph.diagnostics.push(
					stateFunctionValueUnsupportedDiagnostic({
						stateName: name,
						source: expressionSource(storedFunction, state.source),
						sourceSpan: sourceSpan(storedFunction, state.filename),
					}),
				);
			const elementHandle = findElementHandleStateValue(initial, state);
			if (elementHandle) {
				state.graph.diagnostics.push(
					stateElementHandleUnsupportedDiagnostic({
						stateName: name,
						handleName: elementHandle.name,
						source: elementHandle.source,
						sourceSpan: elementHandle.sourceSpan,
					}),
				);
			}
			const classInstances = stateClassInstances(initial, state);
			const factoryLocals =
				initial && !evaluatedInitial.ok && state.currentSharedDefinitionId
					? enclosingFunctionLocals([initial], state, [])
					: [];
			const binding: SemanticGraphBinding & {
				readonly initialValueKnown?: boolean;
				readonly initializerSource?: string;
			} = {
				id: graphBindingId('state', name, state),
				name: graphBindingName(name, state),
				kind: 'state',
				...declaringComponent(state),
				...sharedScope(state),
				declarationKind: state.currentHelperCall ? 'let' : declarationKind,
				writable: true,
				valueKind: initialValueKind(initial),
				...(armScope ? { armScope } : {}),
				...(armScope && state.currentBranchArms.length > 1
					? { enclosingArms: state.currentBranchArms.slice(0, -1) }
					: {}),
				...(evaluatedInitial.ok
					? { initialValue: evaluatedInitial.value, initialValueKnown: true }
					: initial
						? {
								...(partialInitial ? { initialValue: partialInitial.value } : {}),
								initializerSource: expressionSource(initial, state.source),
								...(NATIVE_FACTS ? nativeInitializer(initial, state) : {}),
							}
						: {}),
				...(classInstances.length > 0 ? { classInstances } : {}),
				...(factoryLocals.length > 0 ? { factoryLocals } : {}),
			};
			state.graph.graphBindings.push(binding);
			rememberStateClassBinding(id, binding, state);
			rememberAssignedClassInstances(id, binding, state);
			if (initial && binding.initializerSource !== undefined)
				state.stateInitializerReads.push({
					graphNodeId: binding.id,
					initial,
					reads: collectGraphDependencies(initial, state),
				});
		}

		// The render lowering already treats an in-body storage() declaration as a state initializer.
		if (frameworkApi === 'storage') {
			if (state.currentCreationSite) {
				reportUnstableCreationSite(name, 'storage', init, state.currentCreationSite, state);
				continue;
			}
			if (
				init.type === 'CallExpression' &&
				(declarationKind === 'let' || declarationKind === 'const')
			) {
				collectStorageBinding({
					name,
					id,
					init,
					declarationKind,
					state,
					scope: { ...declaringComponent(state), ...sharedScope(state) },
				});
			}
			continue;
		}

		if (frameworkApi === 'computed') {
			collectComputedBinding({ name, init, declarationKind, declaredId: id, state });
		}

		if (frameworkApi === 'element') {
			const arrayOrUndefined = optionalArrayTypeArgument(init);
			if (arrayOrUndefined)
				state.graph.diagnostics.push(
					elementHandleArrayOptionalDiagnostic({
						handleName: name,
						arrayType: expressionSource(arrayOrUndefined, state.source),
						span: sourceSpan(init, state.filename),
					}),
				);
			state.graph.graphBindings.push({
				id: graphBindingId('element', name, state),
				name,
				kind: 'element',
				...declaringComponent(state),
				...sharedScope(state),
				declarationKind,
				writable: false,
				...(pluralElementTypeArgument(init) ? { plural: true } : {}),
				...(optionalElementTypeArgument(init) ? { optional: true } : {}),
				...elementTypeSource(init, state),
				sourceSpan: sourceSpan(id, state.filename),
			});
		}
	}
}

/**
 * Whether `element<...>()` declared an ordered SET of elements.
 *
 * Plurality is the declared type argument and nothing else: `element<T[]>()`,
 * `element<Array<T>>()` and `element<readonly T[]>()` name many elements, every
 * other spelling names one. The test is deliberately SYNTACTIC. The semantic
 * graph has no type checker, so an alias (`type Els = T[]; element<Els>()`)
 * cannot be resolved here — and guessing would silently classify a collection as
 * a single handle, which is the mis-binding this rule exists to make impossible.
 * Fail closed: an unreadable spelling stays singular and the duplicate-binding
 * refusal names the literal forms that widen it.
 */
function pluralElementTypeArgument(init: Expression): boolean {
	const declared = elementTypeArgument(init);
	return declared !== undefined && isArrayTypeNode(declared);
}

const elementTypeArgument = (init: Expression): TSType | undefined =>
	init.type === 'CallExpression' ? init.typeArguments?.params[0] : undefined;

function elementTypeSource(init: Expression, state: WalkState): { readonly elementType?: string } {
	const declared = elementTypeArgument(init);
	return declared ? { elementType: expressionSource(declared, state.source) } : {};
}

function optionalArrayTypeArgument(init: Expression): TSType | undefined {
	const declared = elementTypeArgument(init);
	return declared?.type === 'TSUnionType' && optionalElementTypeArgument(init)
		? declared.types.find(isArrayTypeNode)
		: undefined;
}

// Read from the spelling like `plural`, so an alias of `T | undefined` reads as required.
function optionalElementTypeArgument(init: Expression): boolean {
	const declared = elementTypeArgument(init);
	return (
		declared?.type === 'TSUnionType' &&
		declared.types.some((member) => member.type === 'TSUndefinedKeyword')
	);
}

function isArrayTypeNode(node: TSType): boolean {
	if (node.type === 'TSArrayType') return true;
	// `readonly T[]` is TSTypeOperator over the array type.
	if (node.type === 'TSTypeOperator')
		return node.operator === 'readonly' && isArrayTypeNode(node.typeAnnotation);
	if (node.type !== 'TSTypeReference') return false;
	const name = getIdentifierName(node.typeName);
	return name === 'Array' || name === 'ReadonlyArray';
}

// One `computed(...)` call becomes one graph node. `name` is whatever names the
// node in source: a declared local, or the property key when a shared() factory
// returns the call inline. Returns the node it declared, or null when a
// diagnostic was reported instead.
export function collectComputedBinding(input: {
	readonly name: string;
	readonly init: Expression;
	readonly declarationKind: SemanticGraphBinding['declarationKind'];
	// The declarator name node, when one exists. A shared() factory property has
	// no declaration, so its self-read has no symbol to resolve against.
	readonly declaredId?: Identifier;
	readonly state: WalkState;
}): SemanticGraphBinding | null {
	const { name, init, declarationKind, declaredId, state } = input;
	if (state.currentCreationSite) {
		reportUnstableCreationSite(name, 'computed', init, state.currentCreationSite, state);
		return null;
	}
	const body = firstArgument(init);
	const nestedApi = findNestedFrameworkApiCall(body, state);
	if (nestedApi) {
		state.graph.diagnostics.push(
			nestedStateCreationDiagnostic({
				outerApi: 'computed',
				nestedApi,
				name,
				init,
				filename: state.filename,
				source: state.source,
			}),
		);
		return null;
	}
	if (declaredId && readsOwnBinding(body, declaredId, state)) {
		state.graph.diagnostics.push(
			computedDependencyCycleDiagnostic({
				name,
				init,
				filename: state.filename,
				source: state.source,
			}),
		);
		return null;
	}
	const templateValue = findComputedTemplateValue(body, state.handledTemplateValues);
	if (templateValue) {
		reportTemplateAsValue(state, templateValue, expressionSource(init, state.source), name);
		markTemplateValueHandled(templateValue, state);
		return null;
	}
	const inlined =
		body && !state.currentSharedDefinitionId ? inlineRecipeLocals(body, state) : null;
	if (inlined && inlined.kind !== 'inlined') {
		state.graph.diagnostics.push(
			computedReadsRenderLocalDiagnostic({
				name,
				localName: inlined.name,
				init,
				filename: state.filename,
			}),
		);
		return null;
	}
	const held = body && state.currentSharedDefinitionId ? localsUsedBy(body, state.currentFactoryLocals, state) : [];
	const definitions = inlined?.definitions ?? held.map((entry) => entry.node);
	const isAsync = isAsyncFunction(body);
	const dependencies = [body, ...definitions].flatMap((node) =>
		collectGraphDependencies(node, state),
	);
	const factoryLocals = body && state.currentSharedDefinitionId ? enclosingFunctionLocals([body, ...definitions], state, held) : [];
	const binding: SemanticGraphBinding = {
		id: graphBindingId('computed', name, state),
		name: graphBindingName(name, state),
		kind: 'computed',
		...declaringComponent(state),
		...sharedScope(state),
		declarationKind,
		writable: false,
		async: isAsync,
		asyncCapable: isAsync,
		dependencies,
		functionSource:
			inlined?.source ??
			(body && held.length > 0
				? computedSource(body, held, state)
				: body
					? expressionSource(body, state.source)
					: undefined),
		writtenAt: (declaredId ?? init).start,
		...(factoryLocals.length > 0 ? { factoryLocals } : {}),
		...(NATIVE_FACTS ? nativeComputed(body, state) : {}),
	};
	state.graph.graphBindings.push(binding);
	const { authoredTexts } = state.graph;
	if (authoredTexts && body && binding.functionSource)
		rememberAuthored(
			authoredTexts,
			binding.functionSource,
			binding.writtenAt!,
			placeAuthored(authoredTexts, binding.functionSource, body.start, state.source),
		);
	if (body && definitions.length === 0 && !isAsync) rememberComputedBody(state, binding, body);
	for (const read of [body, ...definitions])
		state.pendingComputedDependencies.push({
			graphNodeId: binding.id,
			body: read,
			sharedDefinitionId: state.currentSharedDefinitionId,
		});
	collectExpressionReads(body, state);
	if (isAsync) collectAsyncComputedPostAwaitReads(name, body, state);
	return binding;
}

/** Value names `nodes` read whose binding is declared outside them, in the function around them, and which no copy `held` beside them gives. */
export function enclosingFunctionLocals(
	nodes: ReadonlyArray<Node>,
	state: WalkState,
	held: ReadonlyArray<FactoryLocal>,
): ReadonlyArray<string> {
	const names = new Set<string>();
	for (const { binding, inTypePosition, node: read, name } of state.semantic().references) {
		if (inTypePosition || !binding || binding.scope.kind === 'module') continue;
		const within = nodes.find((node) => read.start >= node.start && read.start < node.end);
		const declared = binding.declarations[0]?.start;
		if (!within || declared === undefined) continue;
		if (declared >= within.start && declared < within.end) continue;
		if (!held.some(({ start, end }) => declared >= start && declared < end)) names.add(name);
	}
	return [...names].sort();
}

/** A computed nothing declares with `computed()`: a getter, or an expression over state. */
export function declareComputed(input: {
	readonly name: string;
	readonly functionSource: string;
	readonly declarationKind: SemanticGraphBinding['declarationKind'];
	readonly reads: ReadonlyArray<Node>;
	readonly held: ReadonlyArray<FactoryLocal>;
	readonly state: WalkState;
}): SemanticGraphBinding {
	const { name, state, reads } = input;
	const unreachable = enclosingFunctionLocals(reads, state, input.held);
	const binding: SemanticGraphBinding = {
		id: graphBindingId('computed', name, state),
		name: graphBindingName(name, state),
		kind: 'computed',
		...declaringComponent(state),
		...sharedScope(state),
		declarationKind: input.declarationKind,
		writable: false,
		async: false,
		asyncCapable: false,
		dependencies: reads.flatMap((node) => collectGraphDependencies(node, state)),
		functionSource: input.functionSource,
		...(unreachable.length > 0 ? { factoryLocals: unreachable } : {}),
	};
	state.graph.graphBindings.push(binding);
	for (const read of reads) {
		state.pendingComputedDependencies.push({
			graphNodeId: binding.id,
			body: read,
			sharedDefinitionId: state.currentSharedDefinitionId,
		});
		collectExpressionReads(read, state);
	}
	return binding;
}

const isAsyncFunction = (node: Node | undefined): boolean =>
	isFunctionExpressionNode(node) && node.async;

// A body function the recipe calls is spliced in, unless it writes; that one stays a capture to refuse.
function inlineRecipeLocals(body: Node, state: WalkState) {
	const spliced = inlineRenderLocals(body, state, {
		leaveCaptureOwned: true,
		inlineFunctions: true,
	});
	return spliced.kind === 'inlined' &&
		!spliced.definitions.some((definition) => writesOutside(definition, state))
		? spliced
		: inlineRenderLocals(body, state, { leaveCaptureOwned: true });
}

export function collectModuleGraphInterface(input: {
	readonly statements: ReadonlyArray<ProgramStatement>;
	readonly state: WalkState;
}): ModuleGraphInterfaceArtifact {
	const exportedHelpers: ModuleGraphInterfaceExport[] = [];
	reportImportedModuleScopeGraphBindings(input.state);

	for (const statement of input.statements) {
		if (statement.type !== 'ExportNamedDeclaration') continue;
		const { declaration } = statement;
		if (declaration?.type === 'VariableDeclaration') {
			for (const { id, init } of declaration.declarations) {
				const localName = getIdentifierName(id);
				const frameworkApi = getFrameworkApiForCall(init, input.state.frameworkApiImports);
				if (
					!localName ||
					(frameworkApi !== 'state' &&
						frameworkApi !== 'computed' &&
						frameworkApi !== 'storage')
				)
					continue;
				exportedHelpers.push({
					exportName: localName,
					localName,
					kind: 'graph-binding',
					bindingKind: frameworkApi === 'storage' ? 'state' : frameworkApi,
				});
			}
			continue;
		}
		if (declaration?.type !== 'FunctionDeclaration') continue;

		const localName = declaration.id?.name;
		if (!localName) continue;

		const returns = directHelperGraphReturn(declaration, input.state);
		if (!returns) continue;

		exportedHelpers.push({
			exportName: localName,
			localName,
			kind: 'function',
			returns,
		});
	}

	const reexports = collectModuleReexports(input.statements, input.state.graph.moduleImports);
	return {
		passId: 'module-graph-interface',
		filename: input.state.filename,
		moduleId: input.state.moduleId,
		exports: exportedHelpers,
		...(reexports.length > 0 ? { reexports } : {}),
		render: { version: 1, components: [] },
	};
}

function exportedLocalNames(
	statement: ExportNamedDeclaration,
): ReadonlyArray<readonly [exportName: string | null, localName: string | null]> {
	const { declaration, specifiers } = statement;
	return [
		...specifiers.map(({ exported, local }) => [moduleExportName(exported), getIdentifierName(local)] as const),
		...(declaration?.type === 'VariableDeclaration' && declaration.kind === 'const'
			? declaration.declarations
			: []
		).map(({ id, init }) => [getIdentifierName(id), getIdentifierName(init)] as const),
	];
}

/** The local names a module exports, under any name. */
export const exportedImportNames = (statements: ReadonlyArray<ProgramStatement>): ReadonlySet<string> =>
	new Set(
		statements.flatMap((statement) =>
			statement.type === 'ExportNamedDeclaration' && !statement.source
				? exportedLocalNames(statement).flatMap(([, local]) => local ?? [])
				: [],
		),
	);

// `export { default as root } from './x.tsui'`, `import { Card } from './x.tsui'; export { Card }`, `export * as ns from './y.ts'` and `export * from './z.ts'`.
// A linker follows these to reach the module that declares the component.
function collectModuleReexports(
	statements: ReadonlyArray<ProgramStatement>,
	moduleImports: WalkState['graph']['moduleImports'],
): ReadonlyArray<ModuleGraphInterfaceReexport> {
	const reexports: ModuleGraphInterfaceReexport[] = [];
	const valued = moduleImports.filter((entry) => !entry.typeOnly);
	for (const statement of statements) {
		if (statement.type === 'ExportNamedDeclaration' && !statement.source)
			for (const [exportName, localName] of exportedLocalNames(statement)) {
				const imported = drawnImport(valued, localName);
				if (exportName && imported)
					reexports.push({
						exportName,
						source: imported.source,
						importedName:
							imported.kind === 'namespace' ? '*' : (imported.importedName ?? 'default'),
					});
			}
		if (statement.type === 'ExportAllDeclaration') {
			const { exported, source } = statement;
			const exportName = exported ? moduleExportName(exported) : '*';
			reexports.push({ exportName, source: source.value, importedName: '*' });
		} else if (statement.type === 'ExportNamedDeclaration' && statement.source) {
			for (const { exported, local } of statement.specifiers)
				reexports.push({
					exportName: moduleExportName(exported),
					source: statement.source.value,
					importedName: moduleExportName(local),
				});
		}
	}
	return reexports;
}

function reportImportedModuleScopeGraphBindings(state: WalkState): void {
	for (const moduleImport of state.graph.moduleImports) {
		if (moduleImport.kind !== 'named') continue;
		const moduleInterface = state.importedModuleInterfaces[moduleImport.source];
		if (!moduleInterface) continue;
		const exportName = moduleImport.importedName ?? moduleImport.localName;
		const graphExport = moduleInterface.exports.find(
			(candidate) =>
				candidate.kind === 'graph-binding' && candidate.exportName === exportName,
		);
		if (!graphExport) continue;

		state.graph.diagnostics.push(
			crossModuleStateImportDiagnostic({
				importedName: exportName,
				sourceModule: moduleImport.source,
				filename: state.filename,
			}),
		);
	}
}

function directHelperGraphReturn(
	declaration: FunctionDeclaration,
	state: WalkState,
): ModuleGraphInterfaceHelperReturn | null {
	const statements = declaration.body?.body ?? [];
	const direct = statements.find((statement) => statement.type === 'ReturnStatement');
	const returnedName = getIdentifierName(direct?.argument);
	if (!returnedName) return null;

	for (const statement of statements) {
		if (statement.type !== 'VariableDeclaration') continue;

		const declarationKind = variableDeclarationKind(statement);
		for (const { id, init } of statement.declarations) {
			if (getIdentifierName(id) !== returnedName) continue;

			const frameworkApi = getFrameworkApiForCall(init, state.frameworkApiImports);
			if (frameworkApi !== 'state' && frameworkApi !== 'computed') return null;

			if (frameworkApi === 'state') {
				const initial = firstArgument(init);
				const evaluatedInitial = evaluateInitialStateValue(initial, state);
				const parameters = plainParameterNames(declaration);
				return {
					kind: 'state',
					localName: returnedName,
					declarationKind,
					writable: true,
					valueKind: initialValueKind(initial),
					...(evaluatedInitial.ok
						? { initialValue: evaluatedInitial.value }
						: initial
							? {
									initializerSource: expressionSource(initial, state.source),
									initializerNames: freeNames(initial, state),
									...(parameters ? { parameters } : {}),
								}
							: {}),
				};
			}

			const bodyArgument = firstArgument(init);
			return {
				kind: 'computed',
				localName: returnedName,
				declarationKind,
				writable: false,
				async: isAsyncFunction(bodyArgument),
				asyncCapable: isAsyncFunction(bodyArgument),
				functionSource: bodyArgument
					? expressionSource(bodyArgument, state.source)
					: undefined,
			};
		}
	}

	return null;
}

function plainParameterNames({ params }: FunctionDeclaration): ReadonlyArray<string> | null {
	const names = params.map((param) => getIdentifierName(param));
	return names.every((name): name is string => !!name) ? names : null;
}

// Every name an expression takes from this file around it; globals are in scope anywhere, and its own functions bring theirs.
function freeNames(node: Node, state: WalkState): ReadonlyArray<string> {
	const names = new Set<string>();
	for (const { binding, inTypePosition, name, node: read } of state.semantic().references)
		if (
			binding &&
			!inTypePosition &&
			startsIn(read, node) &&
			!startsIn(binding.scope.node, node)
		)
			names.add(name);
	return [...names];
}

const startsIn = (inner: Node, outer: Node): boolean =>
	inner.start >= outer.start && inner.start < outer.end;

// `counterFrom(5)` seeds the helper's cell from the argument the call passes.
function initializerForCall(
	initializerSource: string,
	parameters: ReadonlyArray<string>,
	call: Expression,
	state: WalkState,
): string {
	if (parameters.length === 0) return initializerSource;
	const given = call.type === 'CallExpression' ? call.arguments : [];
	const args = given.map((argument) => expressionSource(argument, state.source));
	return `((${parameters.join(', ')}) => (${initializerSource}))(${args.join(', ')})`;
}

// A state() written directly in an arm body with a starting value the compiler can read restarts each time the arm opens.
function armLocalStateScope(
	declaration: VariableDeclaration,
	init: Expression,
	state: WalkState,
): SemanticBranchArm | null {
	if (state.currentCreationSite !== 'arm' || !state.armBodyStatements.has(declaration))
		return null;
	const arm = state.currentBranchArms[state.currentBranchArms.length - 1];
	if (!arm || !evaluateInitialStateValue(firstArgument(init), state).ok) return null;
	return arm;
}

function reportUnstableCreationSite(
	name: string,
	apiName: 'state' | 'computed' | 'storage',
	init: Node,
	site: NonNullable<WalkState['currentCreationSite']>,
	state: WalkState,
): void {
	if (site === 'helper') {
		state.graph.diagnostics.push(
			helperStateReturnUnsupportedDiagnostic({
				name,
				apiName,
				init,
				filename: state.filename,
			}),
		);
		return;
	}
	state.graph.diagnostics.push(
		unstableStateCreationSiteDiagnostic({
			name,
			apiName,
			site,
			init,
			filename: state.filename,
		}),
	);
}

function collectUnsupportedHelperReturnShape(init: Expression, state: WalkState): boolean {
	const helperName = getCallName(init);
	if (!helperName || resolveSharedCall(init, state)) return false;
	if (!crossModuleHelperSource(helperName, state) && !sameModuleStateHelper(helperName, state)) {
		return false;
	}
	state.graph.diagnostics.push(
		unsupportedHelperStateReturnDiagnostic({
			helperName,
			source: expressionSource(init, state.source),
			init,
			filename: state.filename,
		}),
	);
	return true;
}

function collectHelperReturnAlias(
	id: Identifier,
	localName: string,
	init: Expression,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): boolean {
	if (!state.currentComponentName || state.currentHelperCall) return false;
	const helperName = getCallName(init);
	if (!helperName) return false;
	// An imported `.tsui` name that IS a shared definition is the shared
	// resolver's call, not a helper this collector can claim and refuse.
	if (resolveSharedCall(init, state)) return false;

	const crossModuleSource = crossModuleHelperSource(helperName, state);
	if (crossModuleSource) {
		const imported = moduleImportForHelper(helperName, state);
		const target = imported
			? collectImportedHelperBindingForCall(imported, localName, init, state)
			: null;
		if (target === UNREACHABLE_INITIALIZER) return true;
		if (target) {
			state.graph.aliases.push({
				name: localName,
				target,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				...sharedScope(state),
				declarationKind: 'let',
				sourceSpan: sourceSpan(id, state.filename),
			});
			return true;
		}
		state.graph.diagnostics.push(
			crossModuleHelperStateReturnUnsupportedDiagnostic({
				helperName,
				sourceModule: crossModuleSource,
				init,
				filename: state.filename,
			}),
		);
		return true;
	}

	if (!sameModuleStateHelper(helperName, state)) return false;
	const diagnosticsBefore = state.graph.diagnostics.length;
	const target = collectHelperBindingForCall(helperName, localName, init, state);
	if (target === UNREACHABLE_INITIALIZER) return true;
	if (!target) {
		if (state.graph.diagnostics.length > diagnosticsBefore) return true;
		state.graph.diagnostics.push(
			unsupportedHelperStateReturnDiagnostic({
				helperName,
				source: expressionSource(init, state.source),
				init,
				filename: state.filename,
			}),
		);
		return true;
	}

	state.graph.aliases.push({
		name: localName,
		target,
		...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
		...sharedScope(state),
		declarationKind: 'let',
		sourceSpan: sourceSpan(id, state.filename),
	});
	return true;
}

/**
 * Whether a function this module declares can hand graph state back to its caller: its body calls a framework API,
 * a shared() definition, a function imported from a .tsui module, or another such function of this module.
 * A function that does none of these returns a plain value, and its caller keeps an ordinary local.
 */
function sameModuleStateHelper(
	helperName: string,
	state: WalkState,
	visiting: ReadonlySet<string> = new Set(),
): boolean {
	const helper = state.helperFunctions.get(helperName);
	if (!helper || visiting.has(helperName)) return false;
	const inner = new Set([...visiting, helperName]);
	let creates = false;
	walkNode(helper.body, (node) => {
		if (creates || node.type !== 'CallExpression') return;
		const callee = getCallName(node);
		creates =
			getFrameworkApiForCall(node, state.frameworkApiImports) !== null ||
			resolveSharedCall(node, state) !== null ||
			(callee !== null &&
				(crossModuleHelperSource(callee, state) !== null ||
					sameModuleStateHelper(callee, state, inner)));
	});
	return creates;
}

const UNREACHABLE_INITIALIZER = Symbol('unreachable initializer');

function collectImportedHelperBindingForCall(
	moduleImport: SemanticModuleImport,
	localName: string,
	call: Expression,
	state: WalkState,
): string | typeof UNREACHABLE_INITIALIZER | null {
	if (!state.currentComponentName) return null;

	const moduleInterface = state.importedModuleInterfaces[moduleImport.source];
	if (!moduleInterface) return null;

	const exportName = moduleImport.importedName ?? moduleImport.localName;
	const helperExport = moduleInterface.exports.find(
		(candidate): candidate is Extract<ModuleGraphInterfaceExport, { kind: 'function' }> =>
			candidate.exportName === exportName && candidate.kind === 'function',
	);
	if (!helperExport) return null;

	const returns = helperExport.returns;
	const parameters = returns.parameters ?? [];
	const unreachable = (returns.initializerNames ?? []).filter(
		(name) => !parameters.includes(name),
	);
	if (
		returns.initializerSource !== undefined &&
		(unreachable.length > 0 || !returns.parameters)
	) {
		state.graph.diagnostics.push(
			unsupportedHelperStateReturnDiagnostic({
				helperName: moduleImport.localName,
				source: expressionSource(call, state.source),
				init: call,
				filename: state.filename,
				reason: `its initial value \`${returns.initializerSource}\` reads ${unreachable.length > 0 ? unreachable.map((name) => `\`${name}\``).join(', ') : 'a parameter pattern'}, which only the helper's own file can see`,
			}),
		);
		return UNREACHABLE_INITIALIZER;
	}

	const previousCall = state.currentHelperCall;
	state.currentHelperCall = {
		componentName: state.currentComponentName,
		localName,
		helperName: moduleImport.localName,
	};
	const target = graphBindingName(returns.localName, state);
	state.graph.graphBindings.push({
		...graphBindingFromInterfaceReturn(returns, state),
		...declaringComponent(state),
		...(returns.initializerSource !== undefined
			? {
					initializerSource: initializerForCall(
						returns.initializerSource,
						parameters,
						call,
						state,
					),
				}
			: {}),
	});
	state.currentHelperCall = previousCall;
	return target;
}

function graphBindingFromInterfaceReturn(
	helperReturn: ModuleGraphInterfaceHelperReturn,
	state: WalkState,
): SemanticGraphBinding & {
	readonly initialValueKnown?: boolean;
	readonly initializerSource?: string;
} {
	return {
		id: graphBindingId(helperReturn.kind, helperReturn.localName, state),
		name: graphBindingName(helperReturn.localName, state),
		kind: helperReturn.kind,
		...sharedScope(state),
		declarationKind: 'let',
		writable: helperReturn.kind === 'state',
		valueKind: helperReturn.valueKind,
		...('initialValue' in helperReturn
			? { initialValue: helperReturn.initialValue, initialValueKnown: true }
			: {}),
		...(helperReturn.initializerSource
			? { initializerSource: helperReturn.initializerSource }
			: {}),
		...(helperReturn.async !== undefined ? { async: helperReturn.async } : {}),
		...(helperReturn.asyncCapable !== undefined
			? { asyncCapable: helperReturn.asyncCapable }
			: {}),
		...(helperReturn.functionSource ? { functionSource: helperReturn.functionSource } : {}),
	};
}

function collectHelperBindingForCall(
	helperName: string,
	localName: string,
	call: Expression,
	state: WalkState,
): string | typeof UNREACHABLE_INITIALIZER | null {
	if (!state.currentComponentName) return null;
	const helper = state.helperFunctions.get(helperName);
	if (!helper) return null;
	const returns = directHelperGraphReturn(helper, state);
	if (returns?.kind === 'state' && returns.initializerSource !== undefined) {
		const helperLocals = new Set([
			...(returns.parameters ? [] : ['a parameter pattern']),
			...declaredNamesIn(helper.body),
		]);
		const unreachable = (returns.initializerNames ?? []).filter((name) =>
			helperLocals.has(name),
		);
		if (!returns.parameters || unreachable.length > 0) {
			state.graph.diagnostics.push(
				unsupportedHelperStateReturnDiagnostic({
					helperName,
					source: expressionSource(call, state.source),
					init: call,
					filename: state.filename,
					reason: `its initial value \`${returns.initializerSource}\` reads ${unreachable.length > 0 ? unreachable.map((name) => `\`${name}\``).join(', ') : 'a parameter pattern'}, which exists only inside the helper`,
				}),
			);
			return UNREACHABLE_INITIALIZER;
		}
	}

	const previousCall = state.currentHelperCall;
	const previousFunctionSite = state.currentFunctionSite;
	state.currentHelperCall = {
		componentName: state.currentComponentName,
		localName,
		helperName,
	};
	state.currentFunctionSite = 'helper';
	state.walk?.(helper.body ?? undefined, state);
	const target = helperReturnTarget(helper.body, state);
	state.currentFunctionSite = previousFunctionSite;
	state.currentHelperCall = previousCall;
	const index = state.graph.graphBindings.findIndex((binding) => binding.name === target);
	const binding = state.graph.graphBindings[index] as
		| (SemanticGraphBinding & { readonly initializerSource?: string })
		| undefined;
	if (binding?.initializerSource !== undefined && returns?.kind === 'state' && returns.parameters)
		state.graph.graphBindings[index] = {
			...binding,
			initializerSource: initializerForCall(
				binding.initializerSource,
				returns.parameters,
				call,
				state,
			),
		} as SemanticGraphBinding;
	return target;
}

function declaredNamesIn(body: BlockStatement | null): ReadonlyArray<string> {
	const names: string[] = [];
	walkNode(body, (node) => {
		if (node.type !== 'VariableDeclarator' && node.type !== 'FunctionDeclaration') return;
		const name = getIdentifierName(node.id);
		if (name) names.push(name);
	});
	return names;
}

function helperReturnTarget(body: BlockStatement | null, state: WalkState): string | null {
	const returned = body && ownReturns(body).find(({ argument }) => argument)?.argument;
	if (returned?.type !== 'Identifier' || !state.currentHelperCall) return null;

	const target = graphBindingName(returned.name, state);
	return state.graph.graphBindings.some((binding) => binding.name === target) ? target : null;
}

function crossModuleHelperSource(helperName: string, state: WalkState): string | null {
	return moduleImportForHelper(helperName, state)?.source ?? null;
}

function moduleImportForHelper(helperName: string, state: WalkState): SemanticModuleImport | null {
	const imported = state.graph.moduleImports.find(
		(moduleImport) =>
			moduleImport.localName === helperName &&
			isMarklessSourceFile(moduleImport.source) &&
			(!moduleImport.importedName || moduleImport.importedName === moduleImport.localName),
	);
	return imported ?? null;
}

function graphBindingId(
	kind: 'state' | 'computed' | 'element',
	name: string,
	state: WalkState,
): string {
	if (state.currentHelperCall && (kind === 'state' || kind === 'computed')) {
		const call = state.currentHelperCall;
		return `${kind}:${call.componentName}.${call.localName}.${call.helperName}.${name}`;
	}
	if (state.currentSharedDefinitionId) {
		return `${state.currentSharedDefinitionId}/${kind}:${name}`;
	}
	const componentName = state.currentComponentName;
	return componentName && collidingComponentLocalCells(state).has(`${kind}:${name}`)
		? `${kind}:${componentName}.${name}`
		: `${kind}:${name}`;
}

// The id is a serialized wire key: emitted verbatim and read back across the
// SSR/resume boundary. Two components in one module declaring the same local
// cell name minted the same key, so one runtime cell answered both formulas and
// the loser's binding was silently wrong. Qualifying costs emitted bytes, so it
// happens only for a name a SECOND component in the module also declares -
// every other module keeps the key it has always emitted.
const collidingCellsByWalk = new WeakMap<WalkState, ReadonlySet<string>>();

function collidingComponentLocalCells(state: WalkState): ReadonlySet<string> {
	const cached = collidingCellsByWalk.get(state);
	if (cached) return cached;

	const declarers = new Map<string, Set<string>>();
	for (const statement of parseModule(state.source, state.filename).body) {
		const component = getComponentFunction(statement);
		if (component?.node.body)
			collectComponentLocalCellDeclarers(component.node.body, component.name, declarers, state);
	}

	const colliding = new Set<string>();
	for (const [cell, components] of declarers) {
		if (components.size > 1) colliding.add(cell);
	}
	collidingCellsByWalk.set(state, colliding);
	return colliding;
}

function collectComponentLocalCellDeclarers(
	node: Node,
	componentName: string,
	declarers: Map<string, Set<string>>,
	state: WalkState,
): void {
	// A cell declared inside a nested function is never component-local: a
	// shared() factory, a computed body and a handler each mint under their own
	// scope, so descending into one would count a name this rule cannot qualify.
	if (isFunctionNode(node)) return;

	if (node.type === 'VariableDeclaration') {
		for (const { id, init } of node.declarations) {
			const name = getIdentifierName(id);
			const api = getFrameworkApiForCall(init, state.frameworkApiImports);
			if (!name || (api !== 'state' && api !== 'computed' && api !== 'element')) continue;
			const cell = `${api}:${name}`;
			const components = declarers.get(cell) ?? new Set<string>();
			components.add(componentName);
			declarers.set(cell, components);
		}
	}

	for (const child of childNodes(node)) {
		collectComponentLocalCellDeclarers(child, componentName, declarers, state);
	}
}

function graphBindingName(name: string, state: WalkState): string {
	if (!state.currentHelperCall) return name;
	const call = state.currentHelperCall;
	return `${call.componentName}_${call.localName}_${call.helperName}_${name}`;
}

// Which component declared this node. A same-module child's cells are seeded
// and instance-qualified by that component alone, so the payload partition and
// the SSR seeding lines both read this.
function declaringComponent(state: WalkState): {
	readonly componentId?: string;
	readonly componentName?: string;
} {
	return state.currentComponentName
		? {
				...(state.currentComponentId ? { componentId: state.currentComponentId } : {}),
				componentName: state.currentComponentName,
			}
		: {};
}

function sharedScope(state: WalkState): { readonly sharedDefinitionId?: string } {
	return state.currentSharedDefinitionId
		? { sharedDefinitionId: state.currentSharedDefinitionId }
		: {};
}

function localDeclarationScope(state: WalkState): 'component' | 'function' {
	return state.currentFunctionSite ? 'function' : 'component';
}

function frameworkApiValueReference(node: Node, state: WalkState): FrameworkApiName | null {
	const name = getIdentifierName(node);
	return name ? (state.frameworkApiImports.get(name) ?? null) : null;
}

/**
 * Whether a bare `state()`/`computed()`/... call really calls a binding this
 * file declares, rather than a framework API nobody imported. A callee that
 * resolves to a binding is that binding; one that resolves to nothing is the
 * missing import. Comparing names cannot separate the two, because it also
 * matches a same-named binding declared in some other scope of the file.
 */
function isLocalFrameworkApiShadow(call: Expression, state: WalkState): boolean {
	return (
		call.type === 'CallExpression' &&
		resolvedSymbolAt(state.semantic(), call.callee.start) !== null
	);
}

function findNestedFrameworkApiCall(
	node: Node | undefined,
	state: WalkState,
): FrameworkApiName | null {
	let found: FrameworkApiName | null = null;
	walkNode(node, (candidate) => {
		found ??= getFrameworkApiForCall(candidate, state.frameworkApiImports);
	});
	return found;
}

/**
 * Whether a computed body reads the very binding the computed is defining.
 * Only resolution can tell that use apart from a use of something else spelled
 * the same - a `const` the body declares, a callback parameter, the static
 * property name in `view.repos` - and a false match rejects a legal computed
 * as a dependency cycle.
 */
function readsOwnBinding(body: Node | undefined, id: Identifier, state: WalkState): boolean {
	const own = body && bindingDeclaredAt(state.semantic(), id.start);
	return !!own?.references.some(
		({ inTypePosition, node }) => !inTypePosition && startsIn(node, body!),
	);
}

function moduleAliasTarget(init: Node, state: WalkState): string | undefined {
	const source = expressionSource(init, state.source);
	const declaration = state.graph.localDeclarations.find(
		(candidate) => candidate.scope === 'module' && candidate.name === source,
	);
	return declaration?.aliasOf ?? declaration?.name;
}

function collectUnsupportedDestructuredLocalBindings(
	id: BindingPattern,
	init: Expression,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	if (id.type !== 'ObjectPattern' && id.type !== 'ArrayPattern') return;

	const binding = aliasedLocalBinding(init, state);
	if (binding) {
		for (const local of patternIdentifiers(id)) {
			state.graph.localBindings.push({
				name: local.name,
				...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
				kind: binding.kind,
				declarationKind,
				sourceSpan: sourceSpan(local, state.filename),
			});
		}

		return;
	}

	collectUnsupportedInlineDestructuredLocalBindings(id, init, declarationKind, state);
}

function collectUnsupportedInlineDestructuredLocalBindings(
	pattern: Node | null,
	value: Node | null | undefined,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	if (!pattern || !value) return;

	if (pattern.type === 'Identifier') {
		const kind = unsupportedLocalBindingKind(value, state);
		if (!kind) return;

		state.graph.localBindings.push({
			name: pattern.name,
			...(state.currentComponentName ? { componentName: state.currentComponentName } : {}),
			kind,
			declarationKind,
			sourceSpan: sourceSpan(pattern, state.filename),
		});
		return;
	}

	if (pattern.type === 'ObjectPattern' && value.type === 'ObjectExpression') {
		collectUnsupportedObjectPatternValueBindings(pattern, value, declarationKind, state);
		return;
	}

	if (pattern.type === 'ArrayPattern' && value.type === 'ArrayExpression') {
		pattern.elements.forEach((element, index) => {
			collectUnsupportedInlineDestructuredLocalBindings(
				element,
				value.elements[index],
				declarationKind,
				state,
			);
		});
		return;
	}

	if (pattern.type === 'AssignmentPattern') {
		collectUnsupportedInlineDestructuredLocalBindings(
			pattern.left,
			unsupportedLocalBindingKind(value, state) ? value : pattern.right,
			declarationKind,
			state,
		);
	}
}

function collectUnsupportedObjectPatternValueBindings(
	pattern: ObjectPattern,
	value: ObjectExpression,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	for (const property of pattern.properties) {
		if (property.type !== 'Property') continue;

		const key = propertyKey(property);
		if (!key) continue;

		collectUnsupportedInlineDestructuredLocalBindings(
			property.value,
			objectExpressionPropertyValue(value, key),
			declarationKind,
			state,
		);
	}
}

function objectExpressionPropertyValue(
	{ properties }: ObjectExpression,
	key: string,
): Expression | undefined {
	for (const property of properties)
		if (property.type === 'Property' && propertyKey(property) === key) return property.value;
	return undefined;
}

function unsupportedLocalBindingKind(
	node: Node,
	state: WalkState,
): SemanticLocalBinding['kind'] | null {
	const binding = aliasedLocalBinding(node, state);
	if (binding) return binding.kind;
	if (isFunctionExpressionNode(node)) return 'function';
	if (isClassInstanceValue(node, state.semantic)) return 'class-instance';
	if (isDomNodeValue(node)) return 'dom-node';
	if (isNonSerializableConstantValue(node, state)) return 'non-serializable-constant';

	return null;
}

function aliasedLocalBinding(node: Node, state: WalkState): SemanticLocalBinding | null {
	const name = getIdentifierName(node);
	if (!name) return null;

	for (let index = state.graph.localBindings.length - 1; index >= 0; index--) {
		const binding = state.graph.localBindings[index];
		if (
			binding?.name === name &&
			(!binding.componentName || binding.componentName === state.currentComponentName)
		)
			return binding;
	}

	return null;
}

/**
 * True for `new X()` when X is not a built-in the serializer encodes. With the
 * module's semantics, a name that resolves to any declaration or import (a local
 * `class Map`) is not the global built-in; without them only the name is read.
 */
export function isClassInstanceValue(node: Node, semantic?: () => ModuleSemantics): boolean {
	if (node.type !== 'NewExpression') return false;
	const { callee } = node;
	if (callee.type !== 'Identifier' || !SERIALIZABLE_BUILT_IN_CONSTRUCTORS.includes(callee.name))
		return true;
	return semantic !== undefined && resolvedSymbolAt(semantic(), callee.start) !== null;
}

function isDomNodeValue(node: Node): boolean {
	if (node.type !== 'CallExpression' || node.callee.type !== 'MemberExpression') return false;

	const objectName = getIdentifierName(node.callee.object);
	const propertyName = memberKey(node.callee);

	return (
		objectName === 'document' &&
		(propertyName === 'querySelector' ||
			propertyName === 'getElementById' ||
			propertyName === 'createElement')
	);
}

function isNonSerializableConstantValue(node: Node, state: WalkState): boolean {
	const parts =
		node.type === 'NewExpression' && !isClassInstanceValue(node)
			? node.arguments
			: node.type === 'ObjectExpression'
				? node.properties.map((property) =>
						property.type === 'SpreadElement' ? property : property.value,
					)
				: node.type === 'ArrayExpression'
					? node.elements
					: [];
	return parts.some((part) => part && containsNonSerializableConstantValue(part, state));
}

function containsNonSerializableConstantValue(node: Node, state: WalkState): boolean {
	if (node.type === 'SpreadElement')
		return containsNonSerializableConstantValue(node.argument, state);
	if (aliasedLocalBinding(node, state)) return true;
	if (isFunctionExpressionNode(node) || isClassInstanceValue(node, state.semantic) || isDomNodeValue(node))
		return true;

	return isNonSerializableConstantValue(node, state);
}

// The values a literal spells and what its names stand for: a function that returns data is a value that never reaches state.
function findFunctionStateValue(
	node: Node | undefined,
	state: WalkState,
	named: ReadonlySet<Node> = new Set(),
): Node | null {
	if (!node) return null;
	const inside = (value: Node) => findFunctionStateValue(value, state, named);
	if (isFunctionExpressionNode(node) || node.type === 'ClassExpression') return node;
	if (is.Wrapper(node)) return inside(node.expression);
	const imported = importedExport(node, state);
	if (imported) return importedExportFacts(imported, state) ? node : null;
	if (node.type === 'MemberExpression') {
		const held = new HeldFunctionValues(state.semantic()).of(node);
		return held && !('from' in held) ? node : null;
	}
	if (node.type === 'Identifier') {
		const semantic = state.semantic();
		const symbolId = resolvedSymbolAt(semantic, node.start);
		if (symbolId === null) return null;
		const binding = semantic.bindings[symbolId]!;
		const definition = soleDefinition(binding, semantic) ?? declaredClass(binding, semantic);
		if (!definition || named.has(definition)) return null;
		const holds =
			isFunctionNode(definition) ||
			definition.type === 'ClassDeclaration' ||
			findFunctionStateValue(definition, state, new Set([...named, definition]));
		return holds ? node : null;
	}
	if (node.type === 'ObjectExpression')
		for (const property of node.properties) {
			if (property.type === 'Property' && property.method) return property;
			const found = inside(property.type === 'SpreadElement' ? property.argument : property.value);
			if (found) return found;
		}
	if (node.type === 'ArrayExpression')
		for (const element of asNodes(node.elements)) {
			const found = inside(element.type === 'SpreadElement' ? element.argument : element);
			if (found) return found;
		}
	return null;
}

function findElementHandleStateValue(
	node: Node | undefined,
	state: WalkState,
): { readonly name: string; readonly source: string; readonly sourceSpan?: SourceSpan } | null {
	if (!node) return null;
	if (node.type === 'SpreadElement') return findElementHandleStateValue(node.argument, state);

	const handleName = elementHandleName(node, state);
	if (handleName) {
		return {
			name: handleName,
			source: expressionSource(node, state.source),
			sourceSpan: sourceSpan(node, state.filename),
		};
	}

	if (node.type === 'ObjectExpression') {
		for (const property of node.properties) {
			const value = findElementHandleStateValue(
				property.type === 'SpreadElement' ? property : property.value,
				state,
			);
			if (value) return value;
		}
	}

	if (node.type === 'ArrayExpression') {
		for (const element of asNodes(node.elements)) {
			const value = findElementHandleStateValue(element, state);
			if (value) return value;
		}
	}

	return null;
}

function elementHandleName(node: Node, state: WalkState): string | null {
	const name = getIdentifierName(node);
	if (!name) return null;

	const binding = state.graph.graphBindings.find(
		(binding) => binding.name === name && binding.kind === 'element',
	);
	return binding ? name : null;
}

function variableDeclarationKind({
	kind,
}: VariableDeclaration): SemanticGraphBinding['declarationKind'] {
	return kind === 'const' || kind === 'let' || kind === 'var' ? kind : undefined;
}

const firstArgument = (node: Node | null): Node | undefined =>
	node?.type === 'CallExpression' ? node.arguments[0] : undefined;

function reportTemplateAsValue(
	state: WalkState,
	node: Node,
	siteSource: string,
	name?: string,
): void {
	state.graph.diagnostics.push(
		templateAsValueDiagnostic({ siteSource, name, node, filename: state.filename }),
	);
}

function findComputedTemplateValue(
	node: Node | undefined,
	handled: WeakSet<object>,
): Node | null {
	if (!isFunctionExpressionNode(node) || !node.body) return null;
	return findTemplateValue(node.body, handled) ?? findReturnTemplateValue(node.body, handled);
}

function findReturnTemplateValue(node: Node, handled: WeakSet<object>): Node | null {
	if (node.type === 'ReturnStatement') return findTemplateValue(node.argument, handled);
	if (node.type !== 'BlockStatement') return null;
	for (const child of node.body) {
		const found = findReturnTemplateValue(child, handled);
		if (found) return found;
	}
	return null;
}

function initialValueKind(rawNode: Node | undefined): SemanticGraphBinding['valueKind'] {
	const node = unwrapTypeAssertion(rawNode);
	if (!node) return 'unknown';

	if (node.type === 'ObjectExpression') return 'object';
	if (node.type === 'ArrayExpression') return 'array';
	if (node.type === 'Literal') return 'scalar';
	if (node.type === 'Identifier' && node.name === 'undefined') return 'scalar';

	return 'unknown';
}

type Evaluated<T = unknown> = { readonly ok: true; readonly value: T } | { readonly ok: false };
type Evaluate = (node: Node | null) => Evaluated;

function evaluateInitialStateValue(
	rawNode: Node | null | undefined,
	state?: WalkState,
	visiting?: ReadonlySet<string>,
): Evaluated {
	const node = unwrapTypeAssertion(rawNode);
	if (!node) return { ok: false };

	const evaluate: Evaluate = (part) => evaluateInitialStateValue(part, state, visiting);
	if (node.type === 'Literal') return { ok: true, value: node.value };
	if (node.type === 'Identifier') {
		if (node.name === 'undefined') return { ok: true, value: undefined };
		return evaluateNamedConstant(node, state, visiting);
	}
	if (node.type === 'MemberExpression') return evaluateGlobalMemberConstant(node, state);
	if (node.type === 'ObjectExpression') return evaluateObject(node, evaluate);
	if (node.type === 'ArrayExpression') return evaluateArray(node, evaluate);
	if (node.type === 'UnaryExpression') return evaluateUnary(node, evaluate);

	return { ok: false };
}

function evaluateUnary({ operator, argument }: UnaryExpression, evaluate: Evaluate): Evaluated {
	const given = evaluate(argument);
	if (!given.ok) return { ok: false };
	if (operator === '-') return { ok: true, value: -Number(given.value) };
	if (operator === '+') return { ok: true, value: Number(given.value) };
	return operator === '!' ? { ok: true, value: !given.value } : { ok: false };
}

/** An array's values; one with an empty index is left to the page. */
function evaluateArray({ elements }: ArrayExpression, evaluate: Evaluate): Evaluated<unknown[]> {
	const values: unknown[] = [];
	for (const element of elements) {
		const value = evaluate(element);
		if (!value.ok) return { ok: false };
		values.push(value.value);
	}
	return { ok: true, value: values };
}

function evaluateObject(
	{ properties }: ObjectExpression,
	evaluate: Evaluate,
): Evaluated<Record<string, unknown>> {
	const output: Record<string, unknown> = {};
	for (const property of properties) {
		const key = property.type === 'Property' && propertyKey(property);
		if (!key) return { ok: false };
		const value = evaluate(property.value);
		if (!value.ok) return { ok: false };
		output[key] = value.value;
	}
	return { ok: true, value: output };
}

/**
 * The properties of a seed that DO fold, when at least one of its siblings does
 * not. The authored expression is carried beside this subset rather than instead
 * of it, so a folded property still reaches the page as a constant.
 *
 * An unfoldable property is kept with an `undefined` value: the field set of the
 * shape is read off these keys, and dropping one unregisters a field the factory
 * plainly declares. A spread or a computed key makes the key set a runtime
 * answer, so neither admits a partial fold at all.
 */
function partialInitialStateValue(
	rawNode: Node | undefined,
	state: WalkState | undefined,
): { readonly value: Record<string, unknown> } | null {
	const node = unwrapTypeAssertion(rawNode);
	if (node?.type !== 'ObjectExpression') return null;

	const output: Record<string, unknown> = {};
	let folded = 0;
	for (const property of node.properties) {
		if (property.type !== 'Property') return null;
		const key = propertyKey(property);
		if (key === null) return null;

		const value = evaluateInitialStateValue(property.value, state);
		if (value.ok) folded++;
		output[key] = value.ok ? value.value : undefined;
	}

	return folded > 0 ? { value: output } : null;
}

/** A frozen data property on a global object — `Number.MAX_SAFE_INTEGER`, `Math.PI`. */
function frozenGlobalProperty(
	holderName: string,
	propertyName: string,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	const holder =
		holderName === 'globalThis'
			? (globalThis as object)
			: (globalThis as unknown as Record<string, unknown>)[holderName];
	if (holder === null || (typeof holder !== 'object' && typeof holder !== 'function'))
		return { ok: false };

	const descriptor = Object.getOwnPropertyDescriptor(holder, propertyName);
	if (!descriptor || descriptor.writable !== false || descriptor.configurable !== false)
		return { ok: false };
	if (typeof descriptor.value !== 'number' && typeof descriptor.value !== 'string')
		return { ok: false };

	return { ok: true, value: descriptor.value };
}

// Only these bases: a seed naming anything else wants the value it holds at
// render time, not the one this build read.
const FOLDABLE_GLOBAL_BASES = new Set(['Number', 'Math']);

function evaluateGlobalMemberConstant(
	node: MemberExpression,
	state: WalkState | undefined,
): Evaluated {
	if (!state || !is.StaticMemberExpression(node)) return { ok: false };

	const { object, property } = node;
	if (object.type !== 'Identifier' || !FOLDABLE_GLOBAL_BASES.has(object.name))
		return { ok: false };
	// A module that declares its own `Number` means that one, not the global.
	if (resolvedSymbolAt(state.semantic(), object.start) !== null) return { ok: false };

	return frozenGlobalProperty(object.name, property.name);
}

function evaluateNamedConstant(
	{ name, start }: Identifier,
	state: WalkState | undefined,
	visiting: ReadonlySet<string> | undefined,
): Evaluated {
	if (!state) return { ok: false };
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, start);
	if (symbolId === null) return frozenGlobalProperty('globalThis', name);
	if (visiting?.has(name)) return { ok: false };

	const binding = semantic.bindings[symbolId]!;
	const init = binding.scope.kind === 'module' ? constInitializer(binding, semantic) : null;
	if (!init) return { ok: false };

	return evaluateInitialStateValue(init, state, new Set([...(visiting ?? []), name]));
}

export function evaluateSyncPolicyConstant(
	node: Node | null | undefined,
): Evaluated {
	if (!node) return { ok: false };

	if (node.type === 'Literal') return { ok: true, value: node.value };
	if (node.type === 'ParenthesizedExpression') return evaluateSyncPolicyConstant(node.expression);
	if (node.type === 'ObjectExpression') return evaluateObject(node, evaluateSyncPolicyConstant);
	if (node.type === 'ArrayExpression') return evaluateArray(node, evaluateSyncPolicyConstant);
	if (node.type === 'UnaryExpression') return evaluateUnary(node, evaluateSyncPolicyConstant);
	if (node.type === 'LogicalExpression') {
		const left = evaluateSyncPolicyConstant(node.left);
		if (!left.ok) return { ok: false };
		const settled =
			node.operator === '&&'
				? !left.value
				: node.operator === '||'
					? !!left.value
					: left.value !== null && left.value !== undefined;
		return settled ? left : evaluateSyncPolicyConstant(node.right);
	}
	if (node.type === 'BinaryExpression') {
		const left = evaluateSyncPolicyConstant(node.left);
		const right = evaluateSyncPolicyConstant(node.right);
		if (!left.ok || !right.ok) return { ok: false };

		return evaluateSyncPolicyBinaryConstant(node.operator, left.value, right.value);
	}
	if (node.type === 'ConditionalExpression') {
		const test = evaluateSyncPolicyConstant(node.test);
		return test.ok
			? evaluateSyncPolicyConstant(test.value ? node.consequent : node.alternate)
			: { ok: false };
	}

	return { ok: false };
}

function evaluateSyncPolicyBinaryConstant(
	operator: BinaryExpression['operator'],
	left: unknown,
	right: unknown,
): Evaluated {
	if (operator === '===') return { ok: true, value: left === right };
	if (operator === '!==') return { ok: true, value: left !== right };
	if (operator === '==') return { ok: true, value: left == right };
	if (operator === '!=') return { ok: true, value: left != right };
	// The casts keep JavaScript's own comparison, which orders two strings as text.
	if (operator === '<') return { ok: true, value: (left as number) < (right as number) };
	if (operator === '<=') return { ok: true, value: (left as number) <= (right as number) };
	if (operator === '>') return { ok: true, value: (left as number) > (right as number) };
	if (operator === '>=') return { ok: true, value: (left as number) >= (right as number) };
	if (operator === '+') return evaluateSyncPolicyAddConstant(left, right);
	if (operator === '-') return { ok: true, value: Number(left) - Number(right) };
	if (operator === '*') return { ok: true, value: Number(left) * Number(right) };
	if (operator === '/') return { ok: true, value: Number(left) / Number(right) };
	if (operator === '%') return { ok: true, value: Number(left) % Number(right) };

	return { ok: false };
}

function evaluateSyncPolicyAddConstant(
	left: unknown,
	right: unknown,
): { readonly ok: true; readonly value: unknown } {
	if (typeof left === 'string' || typeof right === 'string') {
		return { ok: true, value: `${left}${right}` };
	}

	return { ok: true, value: Number(left) + Number(right) };
}

function nativeInitializer(initial: Node, state: WalkState): Pick<SemanticGraphBinding, 'nativeExpression'> {
	const nativeExpression = state.nativeFacts && nativeCollectors(state.nativeFacts).expression(initial);
	return nativeExpression ? { nativeExpression } : {};
}

function nativeComputed(
	fn: Node | undefined,
	state: WalkState,
): Pick<SemanticGraphBinding, 'nativeExpression' | 'nativeFunctionSpan' | 'nativeReturns'> {
	if (!fn || !state.nativeFacts) return {};
	const collectors = nativeCollectors(state.nativeFacts);
	const nativeExpression = collectors.computedValue(fn);
	const nativeReturns = collectors.returns(isFunctionNode(fn) ? fn : undefined);
	return {
		...(nativeExpression ? { nativeExpression } : {}),
		nativeFunctionSpan: sourceSpan(fn, state.filename),
		...(nativeReturns.kind === 'unknown' ? {} : { nativeReturns }),
	};
}
