import {
	asNodes,
	childNodes,
	getIdentifierName,
	unwrapTypeAssertion,
	walkNode,
	type AnyNode,
} from '../../ast/nodes.ts';
import { SERIALIZABLE_BUILT_IN_CONSTRUCTORS } from '@markless/serializer';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { parseModule } from '../../js-ast.ts';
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
	getFrameworkApiForCall,
	getCallName,
	isFrameworkApiName,
	type FrameworkApiName,
} from './imports.ts';
import {
	collectDestructuredAliases,
	collectWholeBindingAlias,
	patternIdentifiers,
} from './collect-aliases.ts';
import { collectAsyncComputedPostAwaitReads, collectGraphDependencies } from './collect-async.ts';
import {
	collectExpressionReads,
	findTemplateValue,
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
import { ownedModuleAst, type ModuleSemantics } from './shared-ast.ts';
import { rememberComputedBody } from './storage-lookup.ts';
import type { WalkState } from './types.ts';
import { collectSharedInstance, resolveSharedCall } from './collect-shared.ts';
import { collectStorageBinding } from './collect-storage.ts';
import { rememberStateClassBinding, stateClassInstances } from './state-class-instance.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';

export function collectVariableDeclaration(node: AnyNode, state: WalkState): void {
	const declarationKind = variableDeclarationKind(node);

	for (const declaration of asNodes(node.declarations)) {
		const id = declaration.id as AnyNode | undefined;
		const init = declaration.init as AnyNode | undefined;
		if (init) {
			collectDestructuredAliases(id, init, declarationKind, state);
			collectWholeBindingAlias(id, init, declarationKind, state);
			collectUnsupportedDestructuredLocalBindings(id, init, declarationKind, state);
		}

		const name = getIdentifierName(id);
		const callName = getCallName(init);
		const frameworkApi = getFrameworkApiForCall(init, state.frameworkApiImports);

		if (id && init && !name && collectUnsupportedHelperReturnShape(id, init, state)) {
			continue;
		}
		if (id && !name && (id.type === 'ObjectPattern' || id.type === 'ArrayPattern'))
			for (const local of patternIdentifiers(id)) {
				const localName = getIdentifierName(local);
				if (
					!localName ||
					state.graph.aliases.some((alias) => alias.sourceSpan?.start === local.start)
				)
					continue;
				state.graph.localDeclarations.push({
					name: localName,
					scope: localDeclarationScope(state),
					componentName: state.currentComponentName ?? undefined,
				});
			}
		if (!id || !name || !init) continue;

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

		if (isFunctionValue(init)) {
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
			const storedFunction = findFunctionStateValue(initial);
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
			};
			state.graph.graphBindings.push(binding);
			rememberStateClassBinding(id, binding, state);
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
			if (declarationKind === 'let' || declarationKind === 'const') {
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
function pluralElementTypeArgument(init: AnyNode): boolean {
	const declared = asNodes((init.typeArguments as AnyNode | undefined)?.params)[0];
	return declared ? isArrayTypeNode(declared) : false;
}

function elementTypeSource(init: AnyNode, state: WalkState): { readonly elementType?: string } {
	const declared = asNodes((init.typeArguments as AnyNode | undefined)?.params)[0];
	return declared ? { elementType: expressionSource(declared, state.source) } : {};
}

function optionalArrayTypeArgument(init: AnyNode): AnyNode | undefined {
	const declared = asNodes((init.typeArguments as AnyNode | undefined)?.params)[0];
	if (!optionalElementTypeArgument(init) || !declared) return undefined;
	return asNodes(declared.types).find(isArrayTypeNode);
}

// Read from the spelling like `plural`, so an alias of `T | undefined` reads as required.
function optionalElementTypeArgument(init: AnyNode): boolean {
	const declared = asNodes((init.typeArguments as AnyNode | undefined)?.params)[0];
	return (
		declared?.type === 'TSUnionType' &&
		asNodes(declared.types).some((member) => member.type === 'TSUndefinedKeyword')
	);
}

function isArrayTypeNode(node: AnyNode): boolean {
	if (node.type === 'TSArrayType') return true;
	// `readonly T[]` is TSTypeOperator over the array type.
	if (node.type === 'TSTypeOperator' && node.operator === 'readonly') {
		const inner = node.typeAnnotation as AnyNode | undefined;
		return inner ? isArrayTypeNode(inner) : false;
	}
	if (node.type !== 'TSTypeReference') return false;
	const name = getIdentifierName(node.typeName as AnyNode | undefined);
	return name === 'Array' || name === 'ReadonlyArray';
}

// One `computed(...)` call becomes one graph node. `name` is whatever names the
// node in source: a declared local, or the property key when a shared() factory
// returns the call inline. Returns the node it declared, or null when a
// diagnostic was reported instead.
export function collectComputedBinding(input: {
	readonly name: string;
	readonly init: AnyNode;
	readonly declarationKind: SemanticGraphBinding['declarationKind'];
	// The declarator name node, when one exists. A shared() factory property has
	// no declaration, so its self-read has no symbol to resolve against.
	readonly declaredId?: AnyNode;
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
	const isAsync = body?.async === true;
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
		writtenAt: (declaredId ?? init).start as number,
		...(factoryLocals.length > 0 ? { factoryLocals } : {}),
		...(NATIVE_FACTS ? nativeComputed(body, state) : {}),
	};
	state.graph.graphBindings.push(binding);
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
	nodes: ReadonlyArray<AnyNode>,
	state: WalkState,
	held: ReadonlyArray<FactoryLocal>,
): ReadonlyArray<string> {
	const names = new Set<string>();
	for (const { binding, inTypePosition, node: read, name } of state.semantic().references) {
		if (inTypePosition || !binding || binding.scope.kind === 'module') continue;
		const within = nodes.find((node) => read.start >= (node.start as number) && read.start < (node.end as number));
		const declared = binding.declarations[0]?.start;
		if (!within || declared === undefined) continue;
		if (declared >= (within.start as number) && declared < (within.end as number)) continue;
		if (!held.some(({ start, end }) => declared >= start && declared < end)) names.add(name);
	}
	return [...names].sort();
}

/** A computed nothing declares with `computed()`: a getter, or an expression over state. */
export function declareComputed(input: {
	readonly name: string;
	readonly functionSource: string;
	readonly declarationKind: SemanticGraphBinding['declarationKind'];
	readonly reads: ReadonlyArray<AnyNode>;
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

// A body function the recipe calls is spliced in, unless it writes; that one stays a capture to refuse.
function inlineRecipeLocals(body: AnyNode, state: WalkState) {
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
	readonly statements: ReadonlyArray<AnyNode>;
	readonly state: WalkState;
}): ModuleGraphInterfaceArtifact {
	const exportedHelpers: ModuleGraphInterfaceExport[] = [];
	reportImportedModuleScopeGraphBindings(input.state);

	for (const statement of input.statements) {
		if (statement.type !== 'ExportNamedDeclaration') continue;
		const declaration = statement.declaration as AnyNode | undefined;
		if (declaration?.type === 'VariableDeclaration') {
			for (const declarator of asNodes(declaration.declarations)) {
				const localName = getIdentifierName(declarator.id as AnyNode | undefined);
				const init = declarator.init as AnyNode | undefined;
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

		const localName = getIdentifierName(declaration.id as AnyNode | undefined);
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

	const reexports = collectModuleReexports(input.statements);
	return {
		passId: 'module-graph-interface',
		filename: input.state.filename,
		moduleId: input.state.moduleId,
		exports: exportedHelpers,
		...(reexports.length > 0 ? { reexports } : {}),
		render: { version: 1, components: [] },
	};
}

// `export { default as root } from './x.tsrx'`, `export * as ns from './y.ts'` and `export * from './z.ts'`.
// A linker follows these to reach the module that declares the component.
function collectModuleReexports(
	statements: ReadonlyArray<AnyNode>,
): ReadonlyArray<ModuleGraphInterfaceReexport> {
	const reexports: ModuleGraphInterfaceReexport[] = [];
	for (const statement of statements) {
		const source = (statement.source as { readonly value?: unknown } | undefined)?.value;
		if (typeof source !== 'string') continue;
		if (statement.type === 'ExportAllDeclaration') {
			const exported = statement.exported as AnyNode | undefined | null;
			const exportName = exported ? exportSpecifierName(exported) : '*';
			if (exportName) reexports.push({ exportName, source, importedName: '*' });
			continue;
		}
		if (statement.type !== 'ExportNamedDeclaration') continue;
		for (const specifier of asNodes(statement.specifiers)) {
			const exportName = exportSpecifierName(specifier.exported as AnyNode | undefined);
			const importedName = exportSpecifierName(specifier.local as AnyNode | undefined);
			if (exportName && importedName) reexports.push({ exportName, source, importedName });
		}
	}
	return reexports;
}

export function exportSpecifierName(node: AnyNode | undefined): string | null {
	if (!node) return null;
	return typeof node.value === 'string'
		? node.value
		: (getIdentifierName(node) ?? (node.name === 'default' ? 'default' : null));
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
	declaration: AnyNode,
	state: WalkState,
): ModuleGraphInterfaceHelperReturn | null {
	const body = declaration.body as AnyNode | undefined;
	const returnedName = getIdentifierName(findDirectReturnArgument(body));
	if (!returnedName) return null;

	for (const statement of asNodes(body?.body)) {
		if (statement.type !== 'VariableDeclaration') continue;

		const declarationKind = variableDeclarationKind(statement);
		for (const declarator of asNodes(statement.declarations)) {
			if (getIdentifierName(declarator.id as AnyNode | undefined) !== returnedName) continue;

			const init = declarator.init as AnyNode | undefined;
			const frameworkApi = getFrameworkApiForCall(init, state.frameworkApiImports);
			if (frameworkApi !== 'state' && frameworkApi !== 'computed') return null;

			if (frameworkApi === 'state') {
				const initial = firstArgument(init!);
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

			const bodyArgument = firstArgument(init!);
			return {
				kind: 'computed',
				localName: returnedName,
				declarationKind,
				writable: false,
				async: bodyArgument?.async === true,
				asyncCapable: bodyArgument?.async === true,
				functionSource: bodyArgument
					? expressionSource(bodyArgument, state.source)
					: undefined,
			};
		}
	}

	return null;
}

function plainParameterNames(declaration: AnyNode): ReadonlyArray<string> | null {
	const names = asNodes(declaration.params).map((param) => getIdentifierName(param));
	return names.every((name): name is string => !!name) ? names : null;
}

// Every name an expression reads that this file declares; globals are in scope anywhere.
function freeNames(node: AnyNode, state: WalkState): ReadonlyArray<string> {
	const names = new Set<string>();
	const visit = (current: AnyNode, parent: AnyNode | null) => {
		const isKey =
			parent &&
			((parent.type === 'MemberExpression' &&
				parent.property === current &&
				parent.computed !== true) ||
				(parent.type === 'Property' && parent.key === current && parent.computed !== true));
		if (
			current.type === 'Identifier' &&
			!isKey &&
			typeof current.start === 'number' &&
			resolvedSymbolAt(state.semantic(), current.start) !== null
		)
			names.add(String(current.name));
		for (const child of childNodes(current)) visit(child, current);
	};
	visit(node, null);
	return [...names];
}

// `counterFrom(5)` seeds the helper's cell from the argument the call passes.
function initializerForCall(
	initializerSource: string,
	parameters: ReadonlyArray<string>,
	call: AnyNode,
	state: WalkState,
): string {
	if (parameters.length === 0) return initializerSource;
	const args = asNodes(call.arguments).map((argument) =>
		expressionSource(argument, state.source),
	);
	return `((${parameters.join(', ')}) => (${initializerSource}))(${args.join(', ')})`;
}

function findDirectReturnArgument(body: AnyNode | undefined): AnyNode | undefined {
	for (const statement of asNodes(body?.body)) {
		if (statement.type === 'ReturnStatement') return statement.argument as AnyNode | undefined;
	}

	return undefined;
}

// A state() written directly in an arm body with a starting value the compiler can read restarts each time the arm opens.
function armLocalStateScope(
	declaration: AnyNode,
	init: AnyNode,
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
	init: AnyNode,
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

function collectUnsupportedHelperReturnShape(
	id: AnyNode,
	init: AnyNode,
	state: WalkState,
): boolean {
	if (id.type !== 'ObjectPattern' && id.type !== 'ArrayPattern') return false;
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
	id: AnyNode,
	localName: string,
	init: AnyNode,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): boolean {
	if (!state.currentComponentName || state.currentHelperCall) return false;
	const helperName = getCallName(init);
	if (!helperName) return false;
	// An imported `.tsrx` name that IS a shared definition is the shared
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
 * a shared() definition, a function imported from a .tsrx module, or another such function of this module.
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
	walkNode(helper.body as AnyNode | undefined, (node) => {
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
	call: AnyNode,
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
	call: AnyNode,
	state: WalkState,
): string | typeof UNREACHABLE_INITIALIZER | null {
	if (!state.currentComponentName) return null;
	const helper = state.helperFunctions.get(helperName);
	if (!helper) return null;
	const returns = directHelperGraphReturn(helper, state);
	if (returns?.kind === 'state' && returns.initializerSource !== undefined) {
		const helperLocals = new Set([
			...(returns.parameters ? [] : ['a parameter pattern']),
			...declaredNamesIn(helper.body as AnyNode | undefined),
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
	state.walk?.(helper.body as AnyNode | undefined, state);
	const target = helperReturnTarget(helper.body as AnyNode | undefined, state);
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

function declaredNamesIn(body: AnyNode | undefined): ReadonlyArray<string> {
	const names: string[] = [];
	const visit = (node: AnyNode) => {
		if (node.type === 'VariableDeclarator' || node.type === 'FunctionDeclaration') {
			const name = getIdentifierName(node.id as AnyNode | undefined);
			if (name) names.push(name);
		}
		for (const child of childNodes(node)) visit(child);
	};
	if (body) visit(body);
	return names;
}

function helperReturnTarget(body: AnyNode | undefined, state: WalkState): string | null {
	const returned = findReturnArgument(body);
	if (!returned || !state.currentHelperCall) return null;

	const returnedName = getIdentifierName(returned);
	if (returnedName) {
		const target = graphBindingName(returnedName, state);
		return state.graph.graphBindings.some((binding) => binding.name === target) ? target : null;
	}
	return null;
}

function findReturnArgument(node: AnyNode | undefined): AnyNode | undefined {
	if (!node) return undefined;
	if (node.type === 'ReturnStatement') return node.argument as AnyNode | undefined;
	for (const child of childNodes(node)) {
		const returned = findReturnArgument(child);
		if (returned) return returned;
	}
	return undefined;
}

function crossModuleHelperSource(helperName: string, state: WalkState): string | null {
	return moduleImportForHelper(helperName, state)?.source ?? null;
}

function moduleImportForHelper(helperName: string, state: WalkState): SemanticModuleImport | null {
	const imported = state.graph.moduleImports.find(
		(moduleImport) =>
			moduleImport.localName === helperName &&
			moduleImport.source.endsWith('.tsrx') &&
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
	const ast = parseModule(state.source, state.filename) as unknown as AnyNode;
	for (const statement of asNodes(ast.body)) {
		const componentFunction = getComponentFunction(statement);
		if (!componentFunction) continue;
		collectComponentLocalCellDeclarers(
			componentFunction.node.body as AnyNode | undefined,
			componentFunction.name,
			declarers,
			state,
		);
	}

	const colliding = new Set<string>();
	for (const [cell, components] of declarers) {
		if (components.size > 1) colliding.add(cell);
	}
	collidingCellsByWalk.set(state, colliding);
	return colliding;
}

function collectComponentLocalCellDeclarers(
	node: AnyNode | undefined,
	componentName: string,
	declarers: Map<string, Set<string>>,
	state: WalkState,
): void {
	if (!node) return;
	// A cell declared inside a nested function is never component-local: a
	// shared() factory, a computed body and a handler each mint under their own
	// scope, so descending into one would count a name this rule cannot qualify.
	if (
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionExpression' ||
		node.type === 'FunctionDeclaration'
	) {
		return;
	}

	if (node.type === 'VariableDeclaration') {
		for (const declaration of asNodes(node.declarations)) {
			const name = getIdentifierName(declaration.id as AnyNode | undefined);
			const api = getFrameworkApiForCall(
				declaration.init as AnyNode | undefined,
				state.frameworkApiImports,
			);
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

function frameworkApiValueReference(node: AnyNode, state: WalkState): FrameworkApiName | null {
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
function isLocalFrameworkApiShadow(call: AnyNode, state: WalkState): boolean {
	const callee = call.callee as AnyNode | undefined;
	if (typeof callee?.start !== 'number') return false;

	return resolvedSymbolAt(state.semantic(), callee.start) !== null;
}

function findNestedFrameworkApiCall(
	node: AnyNode | undefined,
	state: WalkState,
): FrameworkApiName | null {
	let found: FrameworkApiName | null = null;

	const visit = (candidate: AnyNode | undefined): void => {
		if (!candidate || found) return;
		const frameworkApi = getFrameworkApiForCall(candidate, state.frameworkApiImports);
		if (frameworkApi) {
			found = frameworkApi;
			return;
		}

		for (const child of childNodes(candidate)) visit(child);
	};

	visit(node);
	return found;
}

/**
 * Whether a computed body reads the very binding the computed is defining.
 * Only resolution can tell that use apart from a use of something else spelled
 * the same - a `const` the body declares, a callback parameter, the static
 * property name in `view.repos` - and a false match rejects a legal computed
 * as a dependency cycle.
 */
function readsOwnBinding(body: AnyNode | undefined, id: AnyNode, state: WalkState): boolean {
	if (typeof body?.start !== 'number' || typeof body.end !== 'number') return false;
	if (typeof id.start !== 'number') return false;

	const semantic = state.semantic();
	const symbolId = declaredSymbolAt(semantic, id.start);
	if (symbolId === null) return false;

	for (let reference = 0; reference < semantic.references.length; reference += 1) {
		if ((semantic.references[reference]!.binding?.id ?? null) !== symbolId) continue;
		if (semantic.references[reference]!.inTypePosition) continue;
		const start = semantic.references[reference]!.node.start;
		if (start >= body.start && start < body.end) return true;
	}

	return false;
}

/** The binding a declaration site introduces, found by where its name starts. */
function declaredSymbolAt(semantic: ModuleSemantics, offset: number): number | null {
	for (let symbolId = 0; symbolId < semantic.bindings.length; symbolId += 1) {
		for (
			let declIndex = 0;
			declIndex < semantic.bindings[symbolId]!.declarations.length;
			declIndex += 1
		) {
			if (semantic.bindings[symbolId]!.declarations[declIndex]!.start === offset)
				return symbolId;
		}
	}

	return null;
}

function moduleAliasTarget(init: AnyNode, state: WalkState): string | undefined {
	const source = expressionSource(init, state.source);
	const declaration = state.graph.localDeclarations.find(
		(candidate) => candidate.scope === 'module' && candidate.name === source,
	);
	return declaration?.aliasOf ?? declaration?.name;
}

function collectUnsupportedDestructuredLocalBindings(
	id: AnyNode | undefined,
	init: AnyNode,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	if (id?.type !== 'ObjectPattern' && id?.type !== 'ArrayPattern') return;

	const binding = aliasedLocalBinding(init, state);
	if (binding) {
		for (const local of bindingPatternIdentifiers(id)) {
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
	pattern: AnyNode | undefined,
	value: AnyNode | undefined,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	if (!pattern || !value) return;

	if (typeof pattern.name === 'string') {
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
		const elements = asNodes(value.elements);
		asNodes(pattern.elements).forEach((element, index) => {
			collectUnsupportedInlineDestructuredLocalBindings(
				element,
				elements[index],
				declarationKind,
				state,
			);
		});
		return;
	}

	if (pattern.type === 'AssignmentPattern') {
		const left = pattern.left as AnyNode | undefined;
		const fallback = pattern.right as AnyNode | undefined;
		collectUnsupportedInlineDestructuredLocalBindings(
			left,
			unsupportedLocalBindingKind(value, state) ? value : fallback,
			declarationKind,
			state,
		);
	}
}

function collectUnsupportedObjectPatternValueBindings(
	pattern: AnyNode,
	value: AnyNode,
	declarationKind: SemanticGraphBinding['declarationKind'],
	state: WalkState,
): void {
	for (const property of asNodes(pattern.properties)) {
		if (property.type !== 'Property') continue;

		const key = objectPropertyKey(property.key as AnyNode | undefined);
		if (!key) continue;

		collectUnsupportedInlineDestructuredLocalBindings(
			property.value as AnyNode | undefined,
			objectExpressionPropertyValue(value, key),
			declarationKind,
			state,
		);
	}
}

function objectExpressionPropertyValue(node: AnyNode, key: string): AnyNode | undefined {
	for (const property of asNodes(node.properties)) {
		if (property.type !== 'Property') continue;
		if (objectPropertyKey(property.key as AnyNode | undefined) !== key) continue;

		return property.value as AnyNode | undefined;
	}

	return undefined;
}

function unsupportedLocalBindingKind(
	node: AnyNode,
	state: WalkState,
): SemanticLocalBinding['kind'] | null {
	const binding = aliasedLocalBinding(node, state);
	if (binding) return binding.kind;
	if (isFunctionValue(node)) return 'function';
	if (isClassInstanceValue(node, state.semantic)) return 'class-instance';
	if (isDomNodeValue(node)) return 'dom-node';
	if (isNonSerializableConstantValue(node, state)) return 'non-serializable-constant';

	return null;
}

function bindingPatternIdentifiers(
	node: AnyNode | undefined,
): Array<{ readonly name: string } & AnyNode> {
	if (!node) return [];
	if (typeof node.name === 'string') return [node as { readonly name: string } & AnyNode];

	if (node.type === 'ObjectPattern') {
		return asNodes(node.properties).flatMap((property) => {
			if (property.type === 'RestElement') {
				return bindingPatternIdentifiers(property.argument as AnyNode | undefined);
			}

			if (property.type !== 'Property') return [];

			return bindingPatternIdentifiers(property.value as AnyNode | undefined);
		});
	}

	if (node.type === 'ArrayPattern') {
		return asNodes(node.elements).flatMap((element) => bindingPatternIdentifiers(element));
	}

	if (node.type === 'RestElement') {
		return bindingPatternIdentifiers(node.argument as AnyNode | undefined);
	}

	if (node.type === 'AssignmentPattern') {
		return bindingPatternIdentifiers(node.left as AnyNode | undefined);
	}

	return [];
}

function aliasedLocalBinding(node: AnyNode, state: WalkState): SemanticLocalBinding | null {
	const name = localBindingReferenceName(node);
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

function localBindingReferenceName(node: AnyNode): string | null {
	const name = getIdentifierName(node);
	if (!name) return null;

	return name.startsWith('...') ? name.slice(3) : name;
}

function isFunctionValue(node: AnyNode): boolean {
	return node.type === 'ArrowFunctionExpression' || node.type === 'FunctionExpression';
}

/**
 * True for `new X()` when X is not a built-in the serializer encodes. With the
 * module's semantics, a name that resolves to any declaration or import (a local
 * `class Map`) is not the global built-in; without them only the name is read.
 */
export function isClassInstanceValue(node: AnyNode, semantic?: () => ModuleSemantics): boolean {
	const constructorName = getNewConstructorName(node);
	if (constructorName) {
		if (!isSerializableBuiltInConstructorName(constructorName)) return true;
		return semantic !== undefined && !constructsGlobal(node, semantic);
	}

	return node.type === 'NewExpression';
}

function constructsGlobal(node: AnyNode, semantic: () => ModuleSemantics): boolean {
	const callee = node.callee as AnyNode | undefined;
	if (node.type !== 'NewExpression' || callee?.type !== 'Identifier') return true;
	return typeof callee.start !== 'number' || resolvedSymbolAt(semantic(), callee.start) === null;
}

function getNewConstructorName(node: AnyNode): string | null {
	if (node.type === 'NewExpression') {
		return getIdentifierName(node.callee as AnyNode | undefined);
	}

	if (node.type !== 'CallExpression') return null;

	const calleeName = getIdentifierName(node.callee as AnyNode | undefined);
	if (typeof calleeName !== 'string' || !calleeName.startsWith('new ')) return null;

	return calleeName.slice('new '.length);
}

function isSerializableBuiltInConstructorName(name: string | null): boolean {
	return name !== null && SERIALIZABLE_BUILT_IN_CONSTRUCTORS.includes(name);
}

function isDomNodeValue(node: AnyNode): boolean {
	if (node.type !== 'CallExpression') return false;

	const callee = node.callee as AnyNode | undefined;
	if (callee?.type !== 'MemberExpression') return false;

	const objectName = getIdentifierName(callee.object as AnyNode | undefined);
	const propertyName = getIdentifierName(callee.property as AnyNode | undefined);

	return (
		objectName === 'document' &&
		(propertyName === 'querySelector' ||
			propertyName === 'getElementById' ||
			propertyName === 'createElement')
	);
}

function isNonSerializableConstantValue(node: AnyNode, state: WalkState): boolean {
	const constructorName = getNewConstructorName(node);
	if (isSerializableBuiltInConstructorName(constructorName)) {
		return asNodes(node.arguments).some((argument) =>
			containsNonSerializableConstantValue(argument, state),
		);
	}

	if (node.type === 'ObjectExpression') {
		return asNodes(node.properties).some((property) => {
			if (property.type === 'SpreadElement') {
				return containsNonSerializableConstantValue(
					property.argument as AnyNode | undefined,
					state,
				);
			}

			if (property.type !== 'Property') return false;

			return containsNonSerializableConstantValue(
				property.value as AnyNode | undefined,
				state,
			);
		});
	}

	if (node.type === 'ArrayExpression') {
		return asNodes(node.elements).some((element) =>
			containsNonSerializableConstantValue(element, state),
		);
	}

	return false;
}

function containsNonSerializableConstantValue(
	node: AnyNode | undefined,
	state: WalkState,
): boolean {
	if (!node) return false;
	if (node.type === 'SpreadElement') {
		return containsNonSerializableConstantValue(node.argument as AnyNode | undefined, state);
	}
	if (aliasedLocalBinding(node, state)) return true;
	if (isFunctionValue(node) || isClassInstanceValue(node, state.semantic) || isDomNodeValue(node))
		return true;

	return isNonSerializableConstantValue(node, state);
}

// A literal's own values only: a function that returns data is a value that never reaches state.
function findFunctionStateValue(node: AnyNode | undefined): AnyNode | null {
	if (!node) return null;
	if (
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionExpression' ||
		node.type === 'ClassExpression'
	)
		return node;
	if (
		node.type === 'TSAsExpression' ||
		node.type === 'TSSatisfiesExpression' ||
		node.type === 'ParenthesizedExpression'
	)
		return findFunctionStateValue(node.expression as AnyNode | undefined);
	if (node.type === 'ObjectExpression')
		for (const property of asNodes(node.properties)) {
			if (property.type === 'Property' && property.method === true) return property;
			const found = findFunctionStateValue(
				(property.type === 'SpreadElement' ? property.argument : property.value) as
					| AnyNode
					| undefined,
			);
			if (found) return found;
		}
	if (node.type === 'ArrayExpression')
		for (const element of asNodes(node.elements)) {
			const found = findFunctionStateValue(element);
			if (found) return found;
		}
	return null;
}

function findElementHandleStateValue(
	node: AnyNode | undefined,
	state: WalkState,
): { readonly name: string; readonly source: string; readonly sourceSpan?: SourceSpan } | null {
	if (!node) return null;
	if (node.type === 'SpreadElement') {
		return findElementHandleStateValue(node.argument as AnyNode | undefined, state);
	}

	const handleName = elementHandleName(node, state);
	if (handleName) {
		return {
			name: handleName,
			source: expressionSource(node, state.source),
			sourceSpan: sourceSpan(node, state.filename),
		};
	}

	if (node.type === 'ObjectExpression') {
		for (const property of asNodes(node.properties)) {
			if (property.type === 'SpreadElement') {
				const spread = findElementHandleStateValue(
					property.argument as AnyNode | undefined,
					state,
				);
				if (spread) return spread;
				continue;
			}

			if (property.type !== 'Property') continue;

			const value = findElementHandleStateValue(property.value as AnyNode | undefined, state);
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

function elementHandleName(node: AnyNode, state: WalkState): string | null {
	const name = getIdentifierName(node);
	if (!name) return null;

	const binding = state.graph.graphBindings.find(
		(binding) => binding.name === name && binding.kind === 'element',
	);
	return binding ? name : null;
}

function variableDeclarationKind(node: AnyNode): SemanticGraphBinding['declarationKind'] {
	if (node.kind === 'const' || node.kind === 'let' || node.kind === 'var') {
		return node.kind;
	}

	return undefined;
}

function firstArgument(node: AnyNode): AnyNode | undefined {
	return asNodes(node.arguments)[0];
}

function reportTemplateAsValue(
	state: WalkState,
	node: AnyNode,
	siteSource: string,
	name?: string,
): void {
	state.graph.diagnostics.push(
		templateAsValueDiagnostic({ siteSource, name, node, filename: state.filename }),
	);
}

function findComputedTemplateValue(
	node: AnyNode | undefined,
	handled: WeakSet<object>,
): AnyNode | null {
	if (!node) return null;
	if (node.type === 'ArrowFunctionExpression') {
		const body = node.body as AnyNode | undefined;
		const template = findTemplateValue(body, handled);
		if (template) return template;
		return findReturnTemplateValue(body, handled);
	}
	if (node.type === 'FunctionExpression') {
		return findReturnTemplateValue(node.body as AnyNode | undefined, handled);
	}
	return null;
}

function findReturnTemplateValue(
	node: AnyNode | undefined,
	handled: WeakSet<object>,
): AnyNode | null {
	if (!node) return null;
	if (node.type === 'ReturnStatement') {
		const argument = node.argument as AnyNode | undefined;
		return findTemplateValue(argument, handled);
	}
	for (const child of asNodes(node.body)) {
		const found = findReturnTemplateValue(child, handled);
		if (found) return found;
	}
	return null;
}

function initialValueKind(rawNode: AnyNode | undefined): SemanticGraphBinding['valueKind'] {
	const node = unwrapTypeAssertion(rawNode);
	if (!node) return 'unknown';

	if (node.type === 'ObjectExpression') return 'object';
	if (node.type === 'ArrayExpression') return 'array';
	if (node.type === 'Literal') return 'scalar';
	if (node.type === 'Identifier' && getIdentifierName(node) === 'undefined') return 'scalar';

	return 'unknown';
}

function evaluateInitialStateValue(
	rawNode: AnyNode | undefined,
	state?: WalkState,
	visiting?: ReadonlySet<string>,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	const node = unwrapTypeAssertion(rawNode);
	if (!node) return { ok: false };

	if (node.type === 'Literal') return { ok: true, value: node.value };
	if (node.type === 'Identifier') {
		if (getIdentifierName(node) === 'undefined') return { ok: true, value: undefined };
		return evaluateNamedConstant(node, state, visiting);
	}
	if (node.type === 'MemberExpression') return evaluateGlobalMemberConstant(node, state);
	if (node.type === 'ObjectExpression') return evaluateObjectExpression(node, state, visiting);
	if (node.type === 'ArrayExpression') {
		const values: unknown[] = [];
		for (const element of asNodes(node.elements)) {
			const value = evaluateInitialStateValue(element, state, visiting);
			if (!value.ok) return { ok: false };
			values.push(value.value);
		}
		return { ok: true, value: values };
	}
	if (node.type === 'UnaryExpression') {
		const argument = evaluateInitialStateValue(
			node.argument as AnyNode | undefined,
			state,
			visiting,
		);
		if (!argument.ok) return { ok: false };
		if (node.operator === '-') return { ok: true, value: -Number(argument.value) };
		if (node.operator === '+') return { ok: true, value: Number(argument.value) };
		if (node.operator === '!') return { ok: true, value: !argument.value };
	}

	return { ok: false };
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
	rawNode: AnyNode | undefined,
	state: WalkState | undefined,
): { readonly value: Record<string, unknown> } | null {
	const node = unwrapTypeAssertion(rawNode);
	if (node?.type !== 'ObjectExpression') return null;

	const output: Record<string, unknown> = {};
	let folded = 0;
	for (const property of asNodes(node.properties)) {
		if (property.type !== 'Property' || property.computed === true) return null;

		const key = objectPropertyKey(property.key as AnyNode | undefined);
		if (key === null) return null;

		const value = evaluateInitialStateValue(property.value as AnyNode | undefined, state);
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
	node: AnyNode,
	state: WalkState | undefined,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	if (!state || node.computed === true) return { ok: false };

	const object = node.object as AnyNode | undefined;
	const property = node.property as AnyNode | undefined;
	if (object?.type !== 'Identifier' || !property) return { ok: false };

	const holderName = getIdentifierName(object);
	const propertyName = getIdentifierName(property);
	if (!holderName || !propertyName || !FOLDABLE_GLOBAL_BASES.has(holderName))
		return { ok: false };
	// A module that declares its own `Number` means that one, not the global.
	if (typeof object.start !== 'number') return { ok: false };
	if (resolvedSymbolAt(state.semantic(), object.start) !== null) return { ok: false };

	return frozenGlobalProperty(holderName, propertyName);
}

function evaluateNamedConstant(
	node: AnyNode,
	state: WalkState | undefined,
	visiting: ReadonlySet<string> | undefined,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	const name = getIdentifierName(node);
	if (!state || !name) return { ok: false };

	if (typeof node.start !== 'number') return { ok: false };
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, node.start);
	if (symbolId === null) return frozenGlobalProperty('globalThis', name);
	if (visiting?.has(name)) return { ok: false };

	const init = moduleConstantInitializer(name, symbolId, state);
	if (!init) return { ok: false };

	return evaluateInitialStateValue(init, state, new Set([...(visiting ?? []), name]));
}

/** The initializer of a module-scope `const` this identifier actually resolves to. */
export function moduleConstantInitializer(
	name: string,
	symbolId: number,
	state: WalkState,
): AnyNode | undefined {
	const ast = ownedModuleAst(state, state.source, state.filename);
	for (const statement of asNodes(ast.body)) {
		const declaration =
			statement.type === 'ExportNamedDeclaration'
				? (statement.declaration as AnyNode | undefined)
				: statement;
		if (declaration?.type !== 'VariableDeclaration') continue;
		if (variableDeclarationKind(declaration) !== 'const') continue;

		for (const declarator of asNodes(declaration.declarations)) {
			const id = declarator.id as AnyNode | undefined;
			if (!id || typeof id.start !== 'number' || getIdentifierName(id) !== name) continue;
			if (declaredSymbolAt(state.semantic(), id.start) !== symbolId) continue;
			return declarator.init as AnyNode | undefined;
		}
	}

	return undefined;
}

/** The initializer of a `const` declared inside a function or component body, by its binding. */
export function localConstantInitializer(
	name: string,
	symbolId: number,
	state: WalkState,
): AnyNode | undefined {
	for (const declarator of constDeclaratorsByName(
		ownedModuleAst(state, state.source, state.filename),
	).get(name) ?? []) {
		if (declaredSymbolAt(state.semantic(), declarator.start) === symbolId)
			return declarator.init;
	}
	return undefined;
}

type ConstDeclarator = { readonly start: number; readonly init: AnyNode | undefined };

// One walk per module AST: walking the whole module for every constant prop read was 4.5 s of a 122-page build.
const constDeclaratorsByAst = new WeakMap<
	AnyNode,
	ReadonlyMap<string, ReadonlyArray<ConstDeclarator>>
>();

function constDeclaratorsByName(ast: AnyNode): ReadonlyMap<string, ReadonlyArray<ConstDeclarator>> {
	const cached = constDeclaratorsByAst.get(ast);
	if (cached) return cached;
	const byName = new Map<string, ConstDeclarator[]>();
	walkNode(ast, (node) => {
		if (node.type !== 'VariableDeclaration' || variableDeclarationKind(node) !== 'const')
			return;
		for (const declarator of asNodes(node.declarations)) {
			const id = declarator.id as AnyNode | undefined;
			const name = id ? getIdentifierName(id) : null;
			if (!id || typeof id.start !== 'number' || !name) continue;
			const list = byName.get(name) ?? [];
			list.push({ start: id.start, init: declarator.init as AnyNode | undefined });
			byName.set(name, list);
		}
	});
	constDeclaratorsByAst.set(ast, byName);
	return byName;
}

export function evaluateSyncPolicyConstant(
	node: AnyNode | undefined,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	if (!node) return { ok: false };

	if (node.type === 'Literal') return { ok: true, value: node.value };
	if (node.type === 'ParenthesizedExpression') {
		return evaluateSyncPolicyConstant(node.expression as AnyNode | undefined);
	}
	if (node.type === 'ObjectExpression') return evaluateSyncPolicyConstantObjectExpression(node);
	if (node.type === 'ArrayExpression') return evaluateSyncPolicyConstantArrayExpression(node);
	if (node.type === 'UnaryExpression') {
		const argument = evaluateSyncPolicyConstant(node.argument as AnyNode | undefined);
		if (!argument.ok) return { ok: false };

		if (node.operator === '-') return { ok: true, value: -Number(argument.value) };
		if (node.operator === '+') return { ok: true, value: Number(argument.value) };
		if (node.operator === '!') return { ok: true, value: !argument.value };
	}
	if (node.type === 'LogicalExpression') {
		const left = evaluateSyncPolicyConstant(node.left as AnyNode | undefined);
		if (!left.ok) return { ok: false };

		if (node.operator === '&&') {
			if (!left.value) return { ok: true, value: left.value };
			return evaluateSyncPolicyConstant(node.right as AnyNode | undefined);
		}
		if (node.operator === '||') {
			if (left.value) return { ok: true, value: left.value };
			return evaluateSyncPolicyConstant(node.right as AnyNode | undefined);
		}
		if (node.operator === '??') {
			if (left.value !== null && left.value !== undefined) {
				return { ok: true, value: left.value };
			}
			return evaluateSyncPolicyConstant(node.right as AnyNode | undefined);
		}
	}
	if (node.type === 'BinaryExpression') {
		const left = evaluateSyncPolicyConstant(node.left as AnyNode | undefined);
		const right = evaluateSyncPolicyConstant(node.right as AnyNode | undefined);
		if (!left.ok || !right.ok) return { ok: false };

		return evaluateSyncPolicyBinaryConstant(node.operator, left.value, right.value);
	}
	if (node.type === 'ConditionalExpression') {
		const test = evaluateSyncPolicyConstant(node.test as AnyNode | undefined);
		if (!test.ok) return { ok: false };

		return evaluateSyncPolicyConstant(
			(test.value ? node.consequent : node.alternate) as AnyNode | undefined,
		);
	}

	return { ok: false };
}

function evaluateSyncPolicyConstantObjectExpression(
	node: AnyNode,
): { readonly ok: true; readonly value: Record<string, unknown> } | { readonly ok: false } {
	const output: Record<string, unknown> = {};

	for (const property of asNodes(node.properties)) {
		if (property.type !== 'Property') return { ok: false };

		const key = objectPropertyKey(property.key as AnyNode | undefined);
		if (!key) return { ok: false };

		const value = evaluateSyncPolicyConstant(property.value as AnyNode | undefined);
		if (!value.ok) return { ok: false };

		output[key] = value.value;
	}

	return { ok: true, value: output };
}

function evaluateSyncPolicyConstantArrayExpression(
	node: AnyNode,
): { readonly ok: true; readonly value: unknown[] } | { readonly ok: false } {
	const output: unknown[] = [];

	for (const element of asNodes(node.elements)) {
		const value = evaluateSyncPolicyConstant(element);
		if (!value.ok) return { ok: false };

		output.push(value.value);
	}

	return { ok: true, value: output };
}

function evaluateSyncPolicyBinaryConstant(
	operator: unknown,
	left: unknown,
	right: unknown,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false } {
	if (typeof operator !== 'string') return { ok: false };

	if (operator === '===') return { ok: true, value: left === right };
	if (operator === '!==') return { ok: true, value: left !== right };
	if (operator === '==') return { ok: true, value: left === right };
	if (operator === '!=') return { ok: true, value: left !== right };
	if (operator === '<') return { ok: true, value: Number(left) < Number(right) };
	if (operator === '<=') return { ok: true, value: Number(left) <= Number(right) };
	if (operator === '>') return { ok: true, value: Number(left) > Number(right) };
	if (operator === '>=') return { ok: true, value: Number(left) >= Number(right) };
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

function evaluateObjectExpression(
	node: AnyNode,
	state?: WalkState,
	visiting?: ReadonlySet<string>,
): { readonly ok: true; readonly value: Record<string, unknown> } | { readonly ok: false } {
	const output: Record<string, unknown> = {};

	for (const property of asNodes(node.properties)) {
		if (property.type !== 'Property') return { ok: false };

		const key = objectPropertyKey(property.key as AnyNode | undefined);
		if (!key) return { ok: false };

		const value = evaluateInitialStateValue(
			property.value as AnyNode | undefined,
			state,
			visiting,
		);
		if (!value.ok) return { ok: false };
		output[key] = value.value;
	}

	return { ok: true, value: output };
}

function objectPropertyKey(node: AnyNode | undefined): string | null {
	if (!node) return null;
	if (typeof node.name === 'string') return node.name;
	if (typeof node.value === 'string' || typeof node.value === 'number') return String(node.value);
	return null;
}

function nativeInitializer(initial: AnyNode, state: WalkState): Pick<SemanticGraphBinding, 'nativeExpression'> {
	const nativeExpression = state.nativeFacts && nativeCollectors(state.nativeFacts).expression(initial as never);
	return nativeExpression ? { nativeExpression } : {};
}

function nativeComputed(
	fn: AnyNode | undefined,
	state: WalkState,
): Pick<SemanticGraphBinding, 'nativeExpression' | 'nativeFunctionSpan' | 'nativeReturns'> {
	if (!fn || !state.nativeFacts) return {};
	const collectors = nativeCollectors(state.nativeFacts);
	const nativeExpression = collectors.computedValue(fn as never);
	const nativeReturns = collectors.returns(fn as never);
	return {
		...(nativeExpression ? { nativeExpression } : {}),
		nativeFunctionSpan: sourceSpan(fn, state.filename),
		...(nativeReturns.kind === 'unknown' ? {} : { nativeReturns }),
	};
}
