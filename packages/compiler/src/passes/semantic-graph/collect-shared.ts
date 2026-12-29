import { componentExportedAs } from '../link/component-target.ts';
import { PROTOCOL_SHARED_SCOPES } from '@markless/serializer';
import type {
	CallExpression,
	ClassDeclaration,
	Expression,
	FunctionDeclaration,
	Node,
	ObjectExpression,
	VariableDeclaration,
} from '@markless/yuku/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import { mentionsName } from '../../artifact-helpers/names.ts';
import {
	childNodes,
	forEachChildNode,
	getIdentifierName,
	isFunctionExpressionNode,
	isFunctionNode,
	returnedExpressions,
	propertyKey,
	walkNode,
	type FunctionExpressionNode,
} from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type {
	ModuleGraphInterfaceArtifact,
	ModuleGraphInterfaceSharedDefinition,
	SemanticGraphAlias,
	SemanticGraphBinding,
	SemanticGraphArtifact,
	SemanticGraphDiagnostic,
	SemanticModuleImport,
	SemanticSharedDefinition,
	SemanticSharedDependency,
	SemanticSharedInstance,
	SemanticSharedModuleDeclaration,
	SemanticSharedReturnProperty,
	SemanticSharedScope,
	SemanticStateWrite,
	SourceSpan,
} from '../../artifacts.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
	splitStaticGraphPath,
	type ResolvedGraphPath,
} from '../../artifact-helpers/graph-paths.ts';
import {
	callbackSlotSourceDiagnostic,
	implicitFamilyScopeDiagnostic,
	invalidSharedScopeDiagnostic,
	renamedSharedScopeDiagnostic,
	sharedDefinitionCycleDiagnostic,
	subtreeRootMissingDiagnostic,
	subtreeSplitAcrossFilesDiagnostic,
	sharedNamespaceReferenceDiagnostic,
	sharedReferenceOutsideComponentDiagnostic,
	sharedReferenceShadowedDiagnostic,
	sharedSeedUnresolvedValueDiagnostic,
	sharedSetterDiagnostic,
	sharedImportUnknownDiagnostic,
	sharedThisDiagnostic,
	sharedReturnsTwiceDiagnostic,
	unboundCallbackSlotDiagnostic,
	unboundSharedCallDiagnostic,
	unnamedSharedReturnDiagnostic,
} from './diagnostics.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { collectComputedBinding, declareComputed, enclosingFunctionLocals } from './collect-state.ts';
import {
	factoryLocals,
	hidesNamesOf,
	isConstantValue,
	localsUsedBy,
	methodSource,
	moduleFunctionName,
	readsOwnThis,
	type FactoryLocal,
} from './shared-factory-locals.ts';
import { collectExpressionReads, resolvedSymbolAt } from './collect-expressions.ts';
import { getCallName, getFrameworkApiForCall, isFrameworkApiName } from './imports.ts';
import { ownedProgram, type ModuleBinding, type ModuleSemantics } from './shared-ast.ts';
import { getComponentFunction } from '../../ast/tsrx.ts';
import { isMarklessSourceFile } from '../../source-files.ts';
import type { SemanticGraphWalk, WalkState } from './types.ts';
import { NATIVE_FACTS, nativeCollectors } from './native-facts-flag.ts';
import { importedEdgeComponent } from '../link/component-target.ts';

export function collectSharedDefinition(input: {
	readonly name: string;
	readonly init: CallExpression;
	readonly state: WalkState;
}): void {
	const [factory, options] = input.init.arguments;
	const scope = sharedScopeFromOptions(options, input.state);
	const factorySource = factory ? expressionSource(factory, input.state.source) : '';
	const carried = factoryModuleScopeCarry(input.state, factorySource);
	const definition: SemanticSharedDefinition = {
		id: sharedDefinitionId(input.state.moduleId, input.name),
		name: input.name,
		exportedName: input.name,
		...(scope ? { scope } : {}),
		factorySource,
		...(carried.imports.length > 0 ? { factoryModuleImports: carried.imports } : {}),
		...(carried.declarations.length > 0 ? { factoryModuleScope: carried.declarations } : {}),
		sourceSpan: sourceSpan(input.init, input.state.filename),
	};

	input.state.graph.sharedDefinitions.push(definition);
}

/**
 * The module scope this factory's expressions were written in, narrowed to what
 * the factory text names. A page in another file serves a factory computed by
 * copying its expression, and the copy arrives with the defining file's scope
 * stripped off, so the definition record carries the part of that scope the copy
 * can still need.
 *
 * Narrowing is by identifier text, which over-reaches into member names and
 * strings. That only costs record bytes: the module that emits the copy narrows
 * again, precisely, against the copied expression's own free names.
 */
function factoryModuleScopeCarry(
	state: WalkState,
	factorySource: string,
): {
	readonly imports: ReadonlyArray<SemanticModuleImport>;
	readonly declarations: ReadonlyArray<SemanticSharedModuleDeclaration>;
} {
	if (factorySource === '') return { imports: [], declarations: [] };
	const candidates = carryableModuleScopeDeclarations(state);
	if (candidates.length === 0 && state.graph.moduleImports.length === 0)
		return { imports: [], declarations: [] };

	const declarations = new Set<SemanticSharedModuleDeclaration>();
	const imports = new Set<SemanticModuleImport>();
	let text = factorySource;
	let changed = true;
	while (changed) {
		changed = false;
		for (const declaration of candidates) {
			if (declarations.has(declaration)) continue;
			if (!declaration.names.some((name) => mentionsName(text, name))) continue;
			declarations.add(declaration);
			text += `\n${declaration.source}`;
			changed = true;
		}
		for (const moduleImport of state.graph.moduleImports) {
			if (imports.has(moduleImport)) continue;
			if (!mentionsName(text, moduleImport.localName)) continue;
			imports.add(moduleImport);
			changed = true;
		}
	}
	// Carried in this file's own order: a constant written out of another one has
	// to be emitted after it or the copy reads it before it is initialized.
	return {
		imports: state.graph.moduleImports.filter((moduleImport) => imports.has(moduleImport)),
		declarations: candidates.filter((declaration) => declarations.has(declaration)),
	};
}

/**
 * The module-scope declarations of this file a copied expression could bind to.
 * A declaration whose initializer is a framework API call is graph data rather
 * than module code — it ships as payload nodes — so it is not among them, and a
 * copy that names one stays refused.
 */
function carryableModuleScopeDeclarations(
	state: WalkState,
): ReadonlyArray<SemanticSharedModuleDeclaration> {
	const { body } = ownedProgram(state, state.source, state.filename);
	return body.flatMap((statement) => {
		if (getComponentFunction(statement)) return [];
		const declaration =
			statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
		if (!is.oneOf(declaration, ['VariableDeclaration', 'FunctionDeclaration', 'ClassDeclaration']))
			return [];
		const names = moduleDeclaredNames(declaration);
		if (names.length === 0) return [];
		const stateful = isStatefulModuleDeclaration(declaration);
		if (
			declaration.type === 'VariableDeclaration' &&
			declaration.declarations.some(
				({ init }) => getFrameworkApiForCall(init, state.frameworkApiImports) !== null,
			)
		)
			return [];
		return [
			{
				names,
				source: expressionSource(declaration, state.source),
				...(stateful ? { stateful: true as const } : {}),
			},
		];
	});
}

// A `let`, or a `const` whose value may be an object, can change after the file loads.
function isStatefulModuleDeclaration(declaration: ModuleDeclaration): boolean {
	if (declaration.type !== 'VariableDeclaration') return false;
	if (declaration.kind !== 'const') return true;
	return declaration.declarations.some(({ init }) => !init || !holdsPrimitiveOrFunction(init));
}

// By the expression's shape alone: a name read inside it is a primitive's operand, not its value.
function holdsPrimitiveOrFunction(expression: Expression): boolean {
	const node = unwrap(expression);
	switch (node.type) {
		case 'Literal':
		case 'TemplateLiteral':
		case 'BinaryExpression':
		case 'UnaryExpression':
		case 'ArrowFunctionExpression':
		case 'FunctionExpression':
			return true;
		case 'ConditionalExpression':
			return holdsPrimitiveOrFunction(node.consequent) && holdsPrimitiveOrFunction(node.alternate);
		case 'LogicalExpression':
			return holdsPrimitiveOrFunction(node.left) && holdsPrimitiveOrFunction(node.right);
		default:
			return false;
	}
}

type ModuleDeclaration = VariableDeclaration | FunctionDeclaration | ClassDeclaration;

function moduleDeclaredNames(declaration: ModuleDeclaration): ReadonlyArray<string> {
	const declared =
		declaration.type === 'VariableDeclaration' ? declaration.declarations : [declaration];
	return declared.flatMap(({ id }) => (id?.type === 'Identifier' ? [id.name] : []));
}

const sharedInstancesByDeclarationStart = new WeakMap<
	WalkState,
	Map<number, SemanticSharedInstance>
>();

function recordInstanceDeclaration(
	start: number,
	instance: SemanticSharedInstance,
	state: WalkState,
): void {
	let byStart = sharedInstancesByDeclarationStart.get(state);
	if (!byStart) sharedInstancesByDeclarationStart.set(state, (byStart = new Map()));
	byStart.set(start, instance);
}

// Later passes find an instance by its variable's name, which several components may give to different ones.
export function markSameNamedInstanceUses(state: WalkState): void {
	const { sharedInstances } = state.graph;
	const starts = new Map([...(sharedInstancesByDeclarationStart.get(state) ?? [])].map(([start, instance]) => [instance, start]));
	state.graph.sharedInstances = sharedInstances.map((instance) => {
		const { localName, definitionId } = instance;
		if (!sharedInstances.some((other) => other.localName === localName && other.definitionId !== definitionId))
			return instance;
		const start = starts.get(instance);
		const binding = state.semantic().bindings.find(({ declarations }) => declarations[0]?.start === start);
		return { ...instance, uses: binding?.references.map(({ node }) => node.start) ?? [] };
	});
}

export function collectSharedInstance(input: {
	readonly localName: string;
	readonly declaration: Node;
	readonly init: Node;
	readonly state: WalkState;
}): void {
	const resolved = resolveSharedCall(input.init, input.state);
	const target = resolved?.definition ?? unlinkedImportedSharedTarget(input.init, input.state);
	if (!target) {
		reportUnresolvedSharedCall(input.init, input.state);
		return;
	}

	if (resolved?.published) adoptSharedDefinition(resolved.published, input.state.graph);

	const instance: SemanticSharedInstance = {
		definitionId: target.id,
		definitionName: target.name,
		localName: input.localName,
		...(input.state.currentComponentName
			? { componentName: input.state.currentComponentName }
			: {}),
		...(input.state.currentSharedDefinitionId
			? { composedBy: input.state.currentSharedDefinitionId }
			: {}),
		source: expressionSource(input.init, input.state.source),
		sourceSpan: sourceSpan(input.init, input.state.filename),
	};
	if (instance.composedBy) input.state.graph.composedSharedInstances.push(instance);
	else input.state.graph.sharedInstances.push(instance);
	recordInstanceDeclaration(input.declaration.start, instance, input.state);
}

/**
 * `trophies.won` in a component body, where `trophies` is a shared() definition
 * this module declares or imports by name: the component resolves that instance
 * under the definition's own binding, the record a call would have made.
 */
export function collectDirectSharedReferences(component: Node, state: WalkState): void {
	const componentName = state.currentComponentName;
	if (!componentName) return;
	const recorded = new Set<string>();
	forEachDirectSharedReference(component, state, (reference) => {
		const { name, target } = reference;
		if (recorded.has(name)) return;
		recorded.add(name);

		const shadow = componentShadowOf(name, component, state.semantic());
		if (shadow) {
			state.graph.diagnostics.push(
				sharedReferenceShadowedDiagnostic({
					name,
					componentName,
					span: sourceSpan(shadow, state.filename),
				}),
			);
			return;
		}

		if (target.published) adoptSharedDefinition(target.published, state.graph);
		const instance: SemanticSharedInstance = {
			definitionId: target.definition.id,
			definitionName: target.definition.name,
			localName: name,
			componentName,
			source: name,
			sourceSpan: sourceSpan(reference.node, state.filename),
		};
		state.graph.sharedInstances.push(instance);
		if (reference.declarationStart !== undefined)
			recordInstanceDeclaration(reference.declarationStart, instance, state);
	});
}

/** `const { won } = trophies()` keeps no name for the instance, so it is read as `trophies.won` would be. */
export function collectCalledSharedInstance(call: CallExpression, state: WalkState): string | null {
	const localName = getCallName(call);
	const componentName = state.currentComponentName;
	const resolved = localName ? resolveSharedCall(call, state) : null;
	if (!localName || !componentName || !resolved) return null;
	const recorded = state.graph.sharedInstances.some(
		(instance) => instance.localName === localName && instance.componentName === componentName,
	);
	if (recorded) return localName;
	if (resolved.published) adoptSharedDefinition(resolved.published, state.graph);
	state.graph.sharedInstances.push({
		definitionId: resolved.definition.id,
		definitionName: resolved.definition.name,
		localName,
		componentName,
		source: localName,
		sourceSpan: sourceSpan(call, state.filename),
	});
	return localName;
}

/**
 * A direct read of a shared() value outside every component body: module
 * scope, a plain function, or another definition's callback. Nothing resolves
 * an instance there, so the emitted code would read the uncompiled export.
 */
export function collectDirectSharedReferencesOutsideComponents(
	statements: ReadonlyArray<Node>,
	state: WalkState,
): void {
	for (const statement of statements) {
		if (statement.type === 'ImportDeclaration' || getComponentFunction(statement)) continue;
		if (statement.type === 'ExportNamedDeclaration' && !statement.declaration) continue;
		if (
			statement.type === 'ExportDefaultDeclaration' &&
			statement.declaration.type === 'Identifier'
		)
			continue;
		const factoryOf = sharedFactoryOwner(statement, state);
		forEachDirectSharedReference(statement, state, (reference) => {
			const owner = factoryOf(reference.node);
			state.graph.diagnostics.push(
				sharedReferenceOutsideComponentDiagnostic({
					name: reference.name,
					definitionName: reference.target.definition.name,
					...(owner ? { factoryName: owner } : {}),
					span: sourceSpan(reference.node, state.filename),
				}),
			);
		});
	}
}

// The definition whose callback holds a node of this statement, if any.
function sharedFactoryOwner(
	statement: Node,
	state: WalkState,
): (node: Node) => string | null {
	const declaration = moduleScopeVariableDeclaration(statement);
	const factories = (declaration?.declarations ?? []).flatMap(({ id, init }) =>
		id.type === 'Identifier' &&
		init &&
		getFrameworkApiForCall(init, state.frameworkApiImports) === 'shared'
			? [{ name: id.name, init }]
			: [],
	);
	return (node) => factories.find(({ init }) => startsWithin(node, init))?.name ?? null;
}

const startsWithin = (node: Node, region: Node): boolean =>
	node.start >= region.start && node.start < region.end;

// Own definitions, named imports that resolve to one, and namespace imports of a module publishing one.
const candidateNamesByState = new WeakMap<WalkState, ReadonlySet<string>>();

function directSharedCandidateNames(state: WalkState): ReadonlySet<string> {
	const cached = candidateNamesByState.get(state);
	if (cached) return cached;
	const names = new Set<string>();
	for (const definition of state.graph.sharedDefinitions)
		if (definition.id === sharedDefinitionId(state.moduleId, definition.exportedName))
			names.add(definition.name);
	for (const moduleImport of state.graph.moduleImports) {
		if (moduleImport.typeOnly) continue;
		const moduleInterface = interfaceForSource(moduleImport.source, state);
		const publishes =
			moduleImport.kind === 'namespace'
				? reachableSharedExportPaths({ moduleInterface, state, prefix: [], seen: new Set() })
						.length > 0
				: resolvePublishedSharedDefinition({
						moduleInterface,
						exportPath: importExportPath(moduleImport, []),
						state,
						seen: new Set(),
					}) !== null;
		if (publishes) names.add(moduleImport.localName);
	}
	candidateNamesByState.set(state, names);
	return names;
}

type DirectSharedReference = {
	readonly node: Node;
	readonly name: string;
	readonly declarationStart?: number;
	readonly target: Extract<DirectSharedTarget, { kind: 'binding' }>;
};

const candidateReadsByState = new WeakMap<WalkState, ReadonlyArray<CandidateRead>>();

type CandidateRead = { readonly node: Node; readonly binding: ModuleBinding };

// Reads of the candidate names that resolve to the module's own bindings, in source order, without the calls.
function directSharedCandidateReads(state: WalkState): ReadonlyArray<CandidateRead> {
	const cached = candidateReadsByState.get(state);
	if (cached) return cached;
	const names = directSharedCandidateNames(state);
	const reads: CandidateRead[] = [];
	if (names.size > 0) {
		const semantic = state.semantic();
		for (const { node, binding, inTypePosition } of semantic.references) {
			if (inTypePosition || node.type !== 'Identifier' || binding?.scope.kind !== 'module') continue;
			if (!names.has(binding.name)) continue;
			const parent = semantic.parentOf(node);
			if (parent?.type === 'CallExpression' && parent.callee === node) continue;
			reads.push({ node, binding });
		}
		reads.sort((left, right) => left.node.start - right.node.start);
	}
	candidateReadsByState.set(state, reads);
	return reads;
}

// Every read of a shared() definition's binding under `root` that is not a call
// of it; a read through a namespace import is refused here, once per path.
function forEachDirectSharedReference(
	root: Node,
	state: WalkState,
	visit: (reference: DirectSharedReference) => void,
): void {
	const refused = new Set<string>();
	for (const { node, binding } of directSharedCandidateReads(state)) {
		if (!startsWithin(node, root)) continue;
		const target = directSharedTarget(binding.name, node, state);
		if (!target) continue;
		if (target.kind === 'namespace') {
			if (refused.has(target.path)) continue;
			refused.add(target.path);
			state.graph.diagnostics.push(
				sharedNamespaceReferenceDiagnostic({
					path: target.path,
					definitionName: target.definition.name,
					span: sourceSpan(node, state.filename),
				}),
			);
			continue;
		}
		const [declared] = binding.declarations;
		visit({
			node,
			name: binding.name,
			...(declared ? { declarationStart: declared.start } : {}),
			target,
		});
	}
}

type DirectSharedTarget =
	| {
			readonly kind: 'binding';
			readonly definition: SemanticSharedDefinition;
			readonly published?: ModuleGraphInterfaceSharedDefinition;
	  }
	| {
			readonly kind: 'namespace';
			readonly path: string;
			readonly definition: SemanticSharedDefinition;
	  };

function directSharedTarget(
	name: string,
	node: Node,
	state: WalkState,
): DirectSharedTarget | null {
	const own = state.graph.sharedDefinitions.find(
		(definition) =>
			definition.name === name &&
			definition.id === sharedDefinitionId(state.moduleId, definition.exportedName),
	);
	if (own) return { kind: 'binding', definition: own };

	const moduleImport = state.graph.moduleImports.find(
		(item) => item.localName === name && !item.typeOnly,
	);
	if (!moduleImport) return null;
	const moduleInterface = interfaceForSource(moduleImport.source, state);

	if (moduleImport.kind !== 'namespace') {
		const published = resolvePublishedSharedDefinition({
			moduleInterface,
			exportPath: importExportPath(moduleImport, []),
			state,
			seen: new Set(),
		});
		return published
			? { kind: 'binding', definition: published.definition, published }
			: null;
	}

	// `fam.state.value`: the first member prefix that names a published
	// definition; a prefix that is then called is the call form.
	const semantic = state.semantic();
	const members: string[] = [];
	let current = node;
	let outer = semantic.parentOf(node);
	while (is.StaticMemberExpression(outer) && outer.object === current) {
		members.push(outer.property.name);
		const published = resolvePublishedSharedDefinition({
			moduleInterface,
			exportPath: importExportPath(moduleImport, members),
			state,
			seen: new Set(),
		});
		if (published) {
			const grand = semantic.parentOf(outer);
			if (grand?.type === 'CallExpression' && grand.callee === outer) return null;
			return {
				kind: 'namespace',
				path: [name, ...members].join('.'),
				definition: published.definition,
			};
		}
		current = outer;
		outer = semantic.parentOf(outer);
	}
	return null;
}

// A binding of the same name declared inside the component: name-keyed lowering
// could not tell its reads from the definition's.
function componentShadowOf(name: string, component: Node, semantic: ModuleSemantics): Node | null {
	for (const binding of semantic.bindings) {
		if (binding.name !== name || binding.scope.kind === 'module') continue;
		const [declaration] = binding.declarations;
		if (declaration && startsWithin(declaration, component)) return declaration;
	}
	return null;
}

/**
 * Whether `receiver.method(...)` calls a method the receiver's shared() factory
 * returns. The receiver is matched by the binding it resolves to, so a local
 * that shadows the instance name is not mistaken for it.
 */
export function callsSharedInstanceMethod(
	receiver: Node,
	method: string,
	state: WalkState,
): boolean {
	if (receiver.type !== 'Identifier') return false;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, receiver.start);
	if (symbolId === null) return false;
	const declarationStart = semantic.bindings[symbolId]!.declarations[0]?.start;
	if (typeof declarationStart !== 'number') return false;
	const instance = sharedInstancesByDeclarationStart.get(state)?.get(declarationStart);
	if (!instance) return false;
	return (
		state.graph.sharedDefinitions
			.find((definition) => definition.id === instance.definitionId)
			?.returnProperties?.some(
				(property) => property.kind === 'method' && property.name === method,
			) === true
	);
}

/**
 * Defect 69. `krs();` as a statement — a shared call whose result is thrown
 * away. It is the one shared-call shape no later pass can act on, because
 * everything a shared instance offers is reached through the name the call was
 * bound to, so the build refuses it here instead of letting the client drop it
 * and the server emit it into a prelude that throws.
 */
export function collectUnboundSharedCall(
	{ expression: call }: { readonly expression: Expression },
	state: WalkState,
): void {
	// Inside a shared factory the same spelling is a dependency between
	// definitions, which `collectSharedDependencies` already owns.
	if (state.currentSharedDefinitionId) return;
	if (!state.currentComponentName) return;

	if (call.type !== 'CallExpression') return;

	const target =
		resolveSharedCall(call, state)?.definition ?? unlinkedImportedSharedTarget(call, state);
	if (!target) return;

	state.graph.diagnostics.push(
		unboundSharedCallDiagnostic({
			definitionName: target.name,
			span: sourceSpan(call, state.filename),
		}),
	);
}

/**
 * What a call spelled `family()`, `fam.state()` or `ui.checkbox.state()` names.
 * Reading is separate from adopting on purpose: the helper-return collector asks
 * the same question one step earlier, to stop claiming a `.tsui` import that is
 * really a shared definition, and it must not write anything into the graph.
 */
export type ResolvedSharedCall = {
	readonly definition: SemanticSharedDefinition;
	/** Absent for a definition this module declares itself. */
	readonly published?: ModuleGraphInterfaceSharedDefinition;
};

export function resolveSharedCall(init: Node, state: WalkState): ResolvedSharedCall | null {
	const path = staticCalleePath(init);
	if (!path) return null;

	const [rootName, ...memberPath] = path;
	if (!rootName) return null;

	if (memberPath.length === 0) {
		// Only a definition this module declares: one adopted through another is reached by its import.
		const sameModuleDefinition = state.graph.sharedDefinitions.find(
			(shared) =>
				shared.name === rootName &&
				shared.id === sharedDefinitionId(state.moduleId, shared.exportedName),
		);
		if (sameModuleDefinition) return { definition: sameModuleDefinition };
	}

	const moduleImport = state.graph.moduleImports.find((item) => item.localName === rootName);
	if (!moduleImport) return null;

	const published = resolvePublishedSharedDefinition({
		moduleInterface: interfaceForSource(moduleImport.source, state),
		exportPath: importExportPath(moduleImport, memberPath),
		state,
		seen: new Set(),
	});
	return published ? { definition: published.definition, published } : null;
}

/**
 * The pre-interface reading of `import { session } from './session.tsui'`: a
 * name imported from a `.tsui` and called is that module's shared definition,
 * identified by the specifier because nothing here knows the module's own
 * filename. It stands only while no interface for that module is linked; once
 * one is, `resolveSharedCall` answers first with the definition's real identity.
 */
function unlinkedImportedSharedTarget(
	init: Node,
	state: WalkState,
): { readonly id: string; readonly name: string } | null {
	const callName = getCallName(init);
	if (!callName) return null;

	const moduleImport = state.graph.moduleImports.find(
		(item) =>
			item.kind === 'named' &&
			item.localName === callName &&
			item.importedName !== undefined &&
			isMarklessSourceFile(item.source),
	);
	if (!moduleImport?.importedName) return null;

	return {
		id: sharedDefinitionId(moduleImport.source, moduleImport.importedName),
		name: moduleImport.importedName,
	};
}

/**
 * The export path a call walks from the module it imports: a namespace import
 * spends no segment reaching the surface, a default import spends `default`, and
 * a named import spends the name it imported. Mirrors how an imported component
 * tag walks a barrel, because it is the same barrel.
 */
function importExportPath(
	moduleImport: SemanticModuleImport,
	memberPath: ReadonlyArray<string>,
): ReadonlyArray<string> {
	return [
		...(moduleImport.kind === 'namespace'
			? []
			: moduleImport.kind === 'default'
				? ['default']
				: [moduleImport.importedName ?? moduleImport.localName]),
		...memberPath,
	];
}

/**
 * Follows an export path to the module that declares the definition. One segment
 * is either the definition the module publishes, or a re-export to follow:
 * `export { famState as state } from './fam.tsui'` renames it, and
 * `export * as fam from './fam/index.ts'` spends the segment on the namespace.
 */
function resolvePublishedSharedDefinition(input: {
	readonly moduleInterface: ModuleGraphInterfaceArtifact | undefined;
	readonly exportPath: ReadonlyArray<string>;
	readonly state: WalkState;
	readonly seen: ReadonlySet<string>;
}): ModuleGraphInterfaceSharedDefinition | null {
	const { moduleInterface, exportPath } = input;
	const [segment, ...rest] = exportPath;
	if (!moduleInterface || !segment) return null;
	if (input.seen.has(moduleInterface.filename)) return null;

	if (rest.length === 0) {
		const published = moduleInterface.sharedDefinitions?.find(
			(candidate) => candidate.exportName === segment,
		);
		if (published) return published;
	}

	for (const reexport of moduleInterface.reexports ?? []) {
		if (reexport.exportName === '*') {
			if (segment === 'default') continue;
			const resolved = resolvePublishedSharedDefinition({
				moduleInterface: interfaceForSource(reexport.source, input.state),
				exportPath,
				state: input.state,
				seen: new Set([...input.seen, moduleInterface.filename]),
			});
			if (resolved) return resolved;
			continue;
		}
		if (reexport.exportName !== segment) continue;
		// `export * as ns from` binds a namespace, so the segment is spent on the
		// namespace and the rest of the path walks inside it; a named re-export
		// renames one export, so the whole path continues under the new name.
		const nextPath =
			reexport.importedName === '*'
				? rest
				: rest.length === 0
					? [reexport.importedName]
					: null;
		if (!nextPath) continue;

		const resolved = resolvePublishedSharedDefinition({
			moduleInterface: interfaceForSource(reexport.source, input.state),
			exportPath: nextPath,
			state: input.state,
			seen: new Set([...input.seen, moduleInterface.filename]),
		});
		if (resolved) return resolved;
	}

	return null;
}

/**
 * The interface a specifier names. The exact key is the specifier the importing
 * module wrote; a specifier written inside a barrel is relative to that barrel,
 * and the linker keys the same interface under the path it rebased for this
 * module, so a module file that exactly one supplied interface names is the
 * second reading. Two candidates is an ambiguity nobody may guess through.
 */
function interfaceForSource(
	source: string,
	state: WalkState,
): ModuleGraphInterfaceArtifact | undefined {
	const exact = state.importedModuleInterfaces[source];
	if (exact) return exact;

	const tail = source.replace(/^(?:\.\.?\/)+/, '');
	const candidates = Object.values(state.importedModuleInterfaces).filter(
		(candidate) =>
			candidate !== undefined &&
			(candidate.filename === tail || candidate.filename.endsWith(`/${tail}`)),
	);
	return candidates.length === 1 ? candidates[0] : undefined;
}

const adoptedSharedDefinitions = new WeakMap<
	SemanticGraphArtifact,
	Map<string, ModuleGraphInterfaceSharedDefinition>
>();

// The definition and its factory nodes become this module's own, so every
// consumer of the graph — instance qualification, returned-property lowering,
// seeding — reads a cross-module call exactly the way it reads a same-module one.
function adoptSharedDefinition(
	published: ModuleGraphInterfaceSharedDefinition,
	graph: WalkState['graph'],
): void {
	let adopted = adoptedSharedDefinitions.get(graph);
	if (!adopted) adoptedSharedDefinitions.set(graph, (adopted = new Map()));
	if (adopted.has(published.definition.id)) return;
	adopted.set(published.definition.id, published);

	if (!graph.sharedDefinitions.some((item) => item.id === published.definition.id)) {
		graph.sharedDefinitions.push(
			published.unusedInDeclaringModule
				? { ...published.definition, rootedByImporters: true }
				: published.definition,
		);
	}
	for (const binding of published.graphBindings) {
		// A component's own storage() of the same key shares the id but not the factory's name for it.
		if (
			graph.graphBindings.some(
				(item) =>
					item.id === binding.id && item.sharedDefinitionId === binding.sharedDefinitionId,
			)
		)
			continue;
		graph.graphBindings.push(binding);
	}
	for (const alias of published.methodAliases ?? []) {
		if (!graph.aliases.includes(alias)) graph.aliases.push(alias);
	}
	for (const read of published.methodStateReads ?? []) {
		if (!graph.stateReads.includes(read)) graph.stateReads.push(read);
	}
	for (const write of published.methodStateWrites ?? []) {
		if (!graph.stateWrites.includes(write)) graph.stateWrites.push(write);
	}
	for (const instance of published.composedInstances ?? []) {
		if (!graph.composedSharedInstances.includes(instance)) graph.composedSharedInstances.push(instance);
	}
	for (const composed of published.composedDefinitions ?? []) adoptSharedDefinition(composed, graph);
}

/**
 * Fail closed on a call that means to reach a shared definition and reaches
 * none. Two readings say it means to: the member is spelled with a framework API
 * name, which is the ratified `family.state()` surface, or the module it walks
 * publishes shared definitions and this is not one of them. Both are read only
 * off a zero-argument call, because a shared definition is called with none.
 */
function reportUnresolvedSharedCall(init: Node, state: WalkState): void {
	if (!state.currentComponentName) return;
	if (init.type === 'CallExpression' && init.arguments.length > 0) return;

	const path = staticCalleePath(init);
	const memberName = path?.[path.length - 1];
	if (!path || !memberName || path.length < 2) return;

	const moduleImport = state.graph.moduleImports.find((item) => item.localName === path[0]);
	if (!moduleImport) return;

	const moduleInterface = interfaceForSource(moduleImport.source, state);
	const publishedNames = reachableSharedExportPaths({
		moduleInterface,
		state,
		prefix: [],
		seen: new Set(),
	});
	if (!isFrameworkApiName(memberName) && publishedNames.length === 0) return;
	// The module answered with this name under another kind, so the call is that
	// export being used, not a shared definition that failed to resolve.
	if (
		moduleInterface?.exports.some((candidate) => candidate.exportName === memberName) ||
		(moduleInterface && componentExportedAs(moduleInterface, memberName))
	) {
		return;
	}

	state.graph.diagnostics.push(
		unresolvedSharedCallDiagnostic({
			callSource: expressionSource(init, state.source),
			importSource: moduleImport.source,
			publishedNames,
			known: moduleInterface !== undefined,
			span: sourceSpan(init, state.filename),
		}),
	);
}

/**
 * Every shared definition a module hands out, spelled the way a caller of that
 * module writes it (`state`, `checkbox.state`). Read only to say what a refused
 * call could have named instead, so it walks the same re-export chain the
 * resolver walks.
 */
function reachableSharedExportPaths(input: {
	readonly moduleInterface: ModuleGraphInterfaceArtifact | undefined;
	readonly state: WalkState;
	readonly prefix: ReadonlyArray<string>;
	readonly seen: ReadonlySet<string>;
}): ReadonlyArray<string> {
	const { moduleInterface } = input;
	if (!moduleInterface || input.seen.has(moduleInterface.filename)) return [];

	const seen = new Set([...input.seen, moduleInterface.filename]);
	const own = (moduleInterface.sharedDefinitions ?? []).map((published) =>
		[...input.prefix, published.exportName].join('.'),
	);

	return [
		...own,
		...(moduleInterface.reexports ?? []).flatMap((reexport) => {
			const target = interfaceForSource(reexport.source, input.state);
			if (reexport.importedName === '*') {
				return reachableSharedExportPaths({
					moduleInterface: target,
					state: input.state,
					prefix: reexport.exportName === '*' ? input.prefix : [...input.prefix, reexport.exportName],
					seen,
				}).filter((path) => reexport.exportName !== '*' || path.split('.')[input.prefix.length] !== 'default');
			}
			// A named re-export renames one export, so it contributes that one name
			// under this module's spelling of it.
			return (target?.sharedDefinitions ?? []).some(
				(published) => published.exportName === reexport.importedName,
			)
				? [[...input.prefix, reexport.exportName].join('.')]
				: [];
		}),
	];
}

function unresolvedSharedCallDiagnostic(input: {
	readonly callSource: string;
	readonly importSource: string;
	readonly publishedNames: ReadonlyArray<string>;
	readonly known: boolean;
	readonly span?: ReturnType<typeof sourceSpan>;
}): SemanticGraphDiagnostic {
	const resolves = !input.known
		? `This build has no compiled interface for ${JSON.stringify(input.importSource)}, so nothing behind it resolves.`
		: input.publishedNames.length > 0
			? `${JSON.stringify(input.importSource)} publishes these shared definitions: ${input.publishedNames
					.map((name) => `\`${name}\``)
					.join(', ')}.`
			: `${JSON.stringify(input.importSource)} publishes no shared() definitions.`;

	return {
		code: 'MARKLESS_SHARED_CALL_UNRESOLVED',
		severity: 'error',
		phase: 'semantic-graph',
		title: 'Shared definition call does not resolve',
		message: `\`${input.callSource}\` reaches no shared() definition. ${resolves}`,
		why: 'A call the compiler cannot resolve to a shared() definition creates no graph instance, so every read of it would render a dead value and every write would go nowhere — silently, at runtime.',
		primarySpan: input.span,
		passId: 'tsrx-semantic-graph',
		artifactKeys: ['semanticGraph'],
		suggestions: [
			{
				message:
					"Export the definition from the module this call names, and compile that module in this build. Before: `export const famState = shared(() => ..., { scope: 'subtree' })` in `fam.tsui` with nothing re-exporting it; after: `export { famState as state } from './fam.tsui';` in the family index, so `fam.state()` names it.",
			},
		],
		docsUrl: 'https://markless.dev/errors/MARKLESS_SHARED_CALL_UNRESOLVED',
	};
}

/**
 * `family` and `fam.state` and `ui.checkbox.state` as segment lists; a computed
 * or otherwise dynamic callee is not a path and answers with nothing.
 */
function staticCalleePath(node: Node): ReadonlyArray<string> | null {
	if (node.type !== 'CallExpression') return null;

	const segments: string[] = [];
	let current: Node = node.callee;
	while (is.StaticMemberExpression(current)) {
		segments.unshift(current.property.name);
		current = current.object;
	}
	return current.type === 'Identifier' ? [current.name, ...segments] : null;
}

/**
 * The shared definitions this module hands to modules that import it. Published
 * from the finished graph, because a definition's returned properties and the
 * factory nodes they name only exist once the factory graph has been collected.
 */
export function moduleInterfaceSharedDefinitions(input: {
	readonly statements: ReadonlyArray<Node>;
	readonly moduleId: string;
	readonly graph: SemanticGraphArtifact;
}): ReadonlyArray<ModuleGraphInterfaceSharedDefinition> {
	const { graph } = input;
	// A definition this module adopted from an import is that module's to
	// publish; republishing it here would give one definition two owners.
	const ownDefinitions = graph.sharedDefinitions.filter(
		(definition) => definition.id === sharedDefinitionId(input.moduleId, definition.exportedName),
	);
	const adopted = adoptedSharedDefinitions.get(graph);
	const records = new Map<string, ModuleGraphInterfaceSharedDefinition>();
	const record = (
		definition: SemanticSharedDefinition,
		exportName: string,
	): ModuleGraphInterfaceSharedDefinition => {
		const composedInstances = (graph.composedSharedInstances ?? []).filter(
			(instance) => instance.composedBy === definition.id,
		);
		const composedDefinitions = [
			...new Set(composedInstances.map((instance) => instance.definitionId)),
		].flatMap((id) => {
			const composed = composedRecord(id);
			return composed ? [composed] : [];
		});
		return {
			exportName,
			...publishedSharedDefinition(graph, definition),
			...(composedInstances.length > 0 ? { composedInstances } : {}),
			...(composedDefinitions.length > 0 ? { composedDefinitions } : {}),
			...(definition.scope === 'subtree' &&
			!graph.sharedInstances.some(
				(instance) => instance.definitionId === definition.id && instance.componentName,
			)
				? { unusedInDeclaringModule: true as const }
				: {}),
		};
	};
	// Cycles are refused by the cycle diagnostic; the guard only keeps publishing finite.
	const composedRecord = (id: string): ModuleGraphInterfaceSharedDefinition | undefined => {
		const fromImport = adopted?.get(id);
		if (fromImport) return fromImport;
		if (records.has(id)) return records.get(id);
		const definition = ownDefinitions.find((item) => item.id === id);
		if (!definition) return undefined;
		records.set(id, undefined as never);
		const published = record(definition, definition.exportedName);
		records.set(id, published);
		return published;
	};
	const exportNames = exportedLocalNames(input.statements);

	return ownDefinitions.flatMap((definition) =>
		(exportNames.get(definition.name) ?? []).map((exportName) => record(definition, exportName)),
	);
}

function publishedSharedDefinition(
	graph: SemanticGraphArtifact,
	definition: SemanticSharedDefinition,
): Omit<ModuleGraphInterfaceSharedDefinition, 'exportName'> {
	const inMethod = methodSpanTest(definition);
	const ownState = ownStateTest(graph, definition.id);
	const methodAliases = graph.aliases.filter(
		(alias) => alias.sharedDefinitionId === definition.id && inMethod(alias.sourceSpan),
	);
	const methodStateReads = graph.stateReads.filter(
		(read) =>
			read.sharedDefinitionId === definition.id &&
			inMethod(read.sourceSpan) &&
			ownState(read.source),
	);
	// A write to a method's own local stays plain JavaScript in the copy, so only state writes travel.
	const methodStateWrites = graph.stateWrites.filter(
		(write) =>
			write.sharedDefinitionId === definition.id &&
			inMethod(write.targetSpan) &&
			ownState(writtenStateSource(write)),
	);
	return {
		definition,
		// `writtenAt` counts from the start of this file, which no importer holds.
		graphBindings: graph.graphBindings.flatMap((binding) =>
			binding.sharedDefinitionId === definition.id ? [{ ...binding, writtenAt: undefined }] : [],
		),
		...(methodAliases.length > 0 ? { methodAliases } : {}),
		...(methodStateReads.length > 0 ? { methodStateReads } : {}),
		...(methodStateWrites.length > 0 ? { methodStateWrites } : {}),
	};
}

// The definition's own state, or state of a definition its factory resolves.
function ownStateTest(
	graph: SemanticGraphArtifact,
	definitionId: string,
): (source: string | null) => boolean {
	const bindings = graphBindingMap(graph, definitionId);
	const aliases = semanticAliasMap(graph, definitionId);
	return (source) =>
		source !== null &&
		(resolveGraphPath(source, bindings, aliases)?.binding.sharedDefinitionId === definitionId ||
			resolveSharedInstanceGraphPath(source, graph, undefined, definitionId) !== null);
}

function writtenStateSource(write: SemanticStateWrite): string | null {
	const through = write.through;
	if (!through) return write.target;
	if (through.kind === 'path') return through.target;
	if (through.kind === 'element') return through.collection;
	return null;
}

function methodSpanTest(
	definition: SemanticSharedDefinition,
): (span: SourceSpan | undefined) => boolean {
	const methodSpans = (definition.returnProperties ?? []).flatMap((property) =>
		property.kind === 'method' && property.sourceSpan
			? [property.sourceSpan, ...(property.usedSpans ?? [])]
			: [],
	);
	return (span) =>
		span !== undefined &&
		methodSpans.some(
			(method) =>
				method.filename === span.filename &&
				span.start >= method.start &&
				span.end <= method.end,
		);
}

// `export const pnl = ...` and `export { pnl as state }` — the names this
// module's own bindings answer to from outside.
function exportedLocalNames(
	statements: ReadonlyArray<Node>,
): ReadonlyMap<string, ReadonlyArray<string>> {
	const names = new Map<string, string[]>();
	const add = (localName: string, exportName: string): void => {
		names.set(localName, [...(names.get(localName) ?? []), exportName]);
	};

	for (const statement of statements) {
		if (statement.type !== 'ExportNamedDeclaration') continue;

		const { declaration } = statement;
		if (declaration?.type === 'VariableDeclaration') {
			for (const name of moduleDeclaredNames(declaration)) add(name, name);
			continue;
		}

		// A specifier with a source re-exports another module's binding, which is
		// that module's definition to publish, not this one's.
		if (statement.source) continue;
		for (const { local, exported } of statement.specifiers) {
			const localName = getIdentifierName(local);
			const exportName = getIdentifierName(exported);
			if (localName && exportName) add(localName, exportName);
		}
	}

	return names;
}

export function collectSharedDefinitionDependencies(
	statements: ReadonlyArray<Node>,
	state: WalkState,
): void {
	const definitions = new Map(
		state.graph.sharedDefinitions.map((definition) => [definition.name, definition]),
	);
	if (definitions.size === 0) return;

	for (const declaration of sharedDefinitionDeclarations(statements, state)) {
		const definition = definitions.get(declaration.name);
		if (!definition) continue;

		const dependencies = collectFactoryDependencies({
			factory: declaration.factory,
			definitions,
			state,
		});
		if (dependencies.length === 0) continue;

		const index = state.graph.sharedDefinitions.findIndex(
			(item) => item.name === definition.name,
		);
		if (index === -1) continue;

		state.graph.sharedDefinitions[index] = {
			...definition,
			dependencies,
		};
	}

	reportSharedDefinitionCycles(state.graph.sharedDefinitions, state);
}

export function collectSharedFactoryGraph(
	statements: ReadonlyArray<Node>,
	state: WalkState,
	walk: SemanticGraphWalk,
): void {
	const definitions = new Map(
		state.graph.sharedDefinitions.map((definition) => [definition.name, definition]),
	);
	if (definitions.size === 0) return;

	for (const declaration of sharedDefinitionDeclarations(statements, state)) {
		const definition = definitions.get(declaration.name);
		const body = declaration.factory?.body;
		if (!definition || !body) continue;

		const previousSharedDefinitionId = state.currentSharedDefinitionId;
		state.currentSharedDefinitionId = definition.id;
		state.currentFactoryLocals = factoryLocals(declaration.factory, state);
		walk(body, state);
		// An inline `computed()` in the returned literal declares a factory-scoped
		// node, so the definition stays current through return collection too.
		const returnProperties = collectSharedReturnProperties({
			factory: declaration.factory,
			definitionId: definition.id,
			state,
		});
		state.currentSharedDefinitionId = previousSharedDefinitionId;
		state.currentFactoryLocals = new Map();
		giveWidgetIdentityCell(definition, state);
		reportUnnamedSharedReturn({ factory: declaration.factory, definition, state });
		reportUnresolvedSharedSeeds({ factory: declaration.factory, definition, state });
		if (returnProperties.length === 0) continue;

		const index = state.graph.sharedDefinitions.findIndex((item) => item.id === definition.id);
		if (index === -1) continue;

		const instanceGraphNodeId = wholeStateReturn(returnProperties, state.graph.graphBindings);
		state.graph.sharedDefinitions[index] = {
			...state.graph.sharedDefinitions[index],
			returnProperties,
			...(instanceGraphNodeId ? { instanceGraphNodeId } : {}),
		};
	}
}

// A page tells one rendered widget from the next by the state cells its root holds, so a family that only computes gets one.
function giveWidgetIdentityCell(definition: SemanticSharedDefinition, state: WalkState): void {
	if (definition.scope !== 'subtree') return;
	const kinds = new Set(
		state.graph.graphBindings.flatMap((binding) =>
			binding.sharedDefinitionId === definition.id ? [binding.kind] : [],
		),
	);
	if (kinds.has('state') || !kinds.has('computed')) return;
	state.graph.graphBindings.push({
		id: `${definition.id}/state:marklessWidget`,
		name: 'marklessWidget',
		kind: 'state',
		sharedDefinitionId: definition.id,
		writable: false,
		valueKind: 'scalar',
		initialValue: 0,
		initialValueKnown: true,
	});
}

// `return box` and `return { ...box }`: every field of one state object, each under its own name.
function wholeStateReturn(
	properties: ReadonlyArray<SemanticSharedReturnProperty>,
	bindings: ReadonlyArray<SemanticGraphBinding>,
): string | undefined {
	const first = properties[0];
	if (first?.kind !== 'graph') return undefined;
	const binding = bindings.find((item) => item.id === first.graphNodeId);
	if (binding?.kind !== 'state' || binding.valueKind !== 'object') return undefined;
	if (binding.initialValueKnown !== true) return undefined;
	const initial = binding.initialValue;
	if (typeof initial !== 'object' || initial === null || Array.isArray(initial)) return undefined;

	const names = new Set<string>();
	for (const property of properties) {
		if (property.kind !== 'graph' || property.graphNodeId !== binding.id) return undefined;
		if (property.path.length !== 1 || property.path[0] !== property.name) return undefined;
		names.add(property.name);
	}
	const fields = Object.keys(initial);
	return fields.length === names.size && fields.every((field) => names.has(field))
		? binding.id
		: undefined;
}

/**
 * The graph node a callback slot occupies on its definition, spelled the way
 * `graphBindingId` spells every other node of a shared factory
 * (`<definitionId>/<kind>:<name>`). Its value is the page-space id of the symbol
 * the widget root's own prop answers with, written by the root's seed.
 */
export function sharedCallbackSlotGraphNodeId(definitionId: string, slotName: string): string {
	return `${definitionId}/slot:${slotName}`;
}

export function isSharedCallbackSlotGraphNodeId(graphNodeId: string): boolean {
	return graphNodeId.startsWith('shared:') && /\/slot:[^/]+$/.test(graphNodeId);
}

export function sharedCallbackSlotNames(
	definition: SemanticSharedDefinition,
): ReadonlyArray<string> {
	return (definition.returnProperties ?? []).flatMap((property) =>
		property.kind === 'callback-slot' ? [property.name] : [],
	);
}

/**
 * The call sites a widget part routes to its consumer: `checkbox.onChange?.(next)`
 * inside a factory method. A method is inlined into every handler that calls it,
 * so the callee text collected here is the text that handler's symbol still
 * spells when capture analysis binds the slot.
 */
export function collectSharedCallbackInvocations(
	statements: ReadonlyArray<Node>,
	state: WalkState,
): void {
	for (const declaration of sharedDefinitionDeclarations(statements, state)) {
		const definition = state.graph.sharedDefinitions.find(
			(item) => item.name === declaration.name,
		);
		const body = declaration.factory?.body;
		if (!definition || !body) continue;

		const slotNames = new Set(sharedCallbackSlotNames(definition));
		if (slotNames.size === 0) continue;

		const seen = new Set<string>();
		walkNode(body, (node) => {
			if (node.type !== 'CallExpression') return;

			const { callee } = node;
			if (!is.StaticMemberExpression(callee)) return;

			const slotName = callee.property.name;
			if (!slotNames.has(slotName)) return;

			const calleeSource = expressionSource(callee, state.source);
			if (seen.has(calleeSource)) return;

			seen.add(calleeSource);
			state.graph.sharedCallbackInvocations.push({
				definitionId: definition.id,
				slotName,
				calleeSource,
				sourceSpan: sourceSpan(node, state.filename),
			});
		});
	}
}

/**
 * The compile-time routing fact `checkbox.onChange = onChange` states: this
 * component's own callback prop fills that slot. It emits no runtime seed —
 * the slot is not a graph node, so there is nothing to seed.
 */
export function collectSharedCallbackBindings(state: WalkState): void {
	const definitionsById = new Map(
		state.graph.sharedDefinitions.map((definition) => [definition.id, definition]),
	);

	for (const write of state.graph.stateWrites) {
		if (write.writeScope !== 'component' || !write.componentName) continue;

		const [localName, slotName, ...rest] = splitStaticGraphPath(write.target);
		if (!localName || !slotName || rest.length > 0) continue;

		const resolved = findSharedInstance(localName, state.graph, write.componentName);
		if (!resolved) continue;

		const definition = definitionsById.get(resolved.definition.id);
		if (!definition || !sharedCallbackSlotNames(definition).includes(slotName)) continue;

		const valueSource = write.valueSource ?? '';
		const propBinding = state.graph.componentPropBindings.find(
			(binding) =>
				binding.componentName === write.componentName &&
				binding.localName === valueSource &&
				binding.propPath.length === 1,
		);
		if (!propBinding?.propPath[0]) {
			const refusal = callbackSlotSourceDiagnostic({
				slotName,
				componentName: write.componentName,
				definitionName: definition.name,
				valueSource,
				span: write.targetSpan,
			});
			state.graph.diagnostics.push(write.authoredTarget ? { ...refusal, severity: 'warning' } : refusal);
			continue;
		}

		state.graph.sharedCallbackBindings.push({
			definitionId: definition.id,
			slotName,
			componentName: write.componentName,
			propName: propBinding.propPath[0],
			...(write.targetSpan ? { sourceSpan: write.targetSpan } : {}),
		});
	}

	for (const invocation of state.graph.sharedCallbackInvocations) {
		const bound = state.graph.sharedCallbackBindings.some(
			(binding) =>
				binding.definitionId === invocation.definitionId &&
				binding.slotName === invocation.slotName,
		);
		const definition = definitionsById.get(invocation.definitionId);
		if (bound || !definition) continue;

		state.graph.diagnostics.push(
			unboundCallbackSlotDiagnostic({
				slotName: invocation.slotName,
				definitionName: definition.name,
				span: invocation.sourceSpan,
			}),
		);
	}
}

// B6: a definition this module declares AND several of this module's components
// resolve is a family shape. Only an omitted scope warns; either explicit
// spelling is a decision, and an imported definition is another module's call.
export function collectImplicitFamilyScopeDiagnostics(state: WalkState): void {
	for (const definition of state.graph.sharedDefinitions) {
		if (definition.scope !== undefined) continue;
		if (definition.id !== sharedDefinitionId(state.moduleId, definition.exportedName)) continue;

		const componentNames = [
			...new Set(
				state.graph.sharedInstances.flatMap((instance) =>
					instance.definitionId === definition.id && instance.componentName
						? [instance.componentName]
						: [],
				),
			),
		];
		if (componentNames.length < 2) continue;

		state.graph.diagnostics.push(
			implicitFamilyScopeDiagnostic({
				definitionName: definition.name,
				componentNames,
				span: definition.sourceSpan,
			}),
		);
	}
}

/**
 * A subtree widget needs a component that can be its root: one that sets its
 * starting value, renders the other users, or takes them as `children`. When
 * the users have none and a component that wraps parts never mentions the
 * value, each part would start its own copy, so the build refuses it.
 */
export function collectSubtreeRootDiagnostics(state: WalkState): void {
	for (const definition of state.graph.sharedDefinitions) {
		if (definition.scope !== 'subtree') continue;
		const declared = definition.id === sharedDefinitionId(state.moduleId, definition.exportedName);
		if (!declared && definition.rootedByImporters !== true) continue;
		const users = [
			...new Set(
				state.graph.sharedInstances.flatMap((instance) =>
					instance.definitionId === definition.id && instance.componentName
						? [instance.componentName]
						: [],
				),
			),
		];
		if (users.length < 2) continue;
		if (subtreeAssigningComponents(state.graph, definition.id).length > 0) continue;
		const outermost = users.filter(
			(name) => !rendersWithin(state.graph.componentEdges, users, name),
		);
		if (outermost.length <= 1) continue;
		if (outermost.some((name) => takesChildren(state.graph, name))) continue;
		// Only a wrapper that never mentions the value makes this a widget missing its
		// root; with none, the users may each be a whole widget of their own.
		const wrappers = state.graph.components
			.map((component) => component.name)
			.filter((name) => !users.includes(name) && takesChildren(state.graph, name));
		if (wrappers.length === 0) continue;
		state.graph.diagnostics.push(
			subtreeRootMissingDiagnostic({
				definitionName: definition.name,
				componentNames: outermost,
				...(wrappers.length === 1 ? { wrapperName: wrappers[0]! } : {}),
				span: definition.sourceSpan,
			}),
		);
	}
}

/**
 * The component of this module that roots each subtree definition it declares or
 * roots for its importers' sake, by the order public-render applies: a component
 * that assigns to it, else the first user no other user renders.
 */
export function subtreeRootComponents(
	graph: SharedInstanceGraph &
		Pick<
			SemanticGraphArtifact,
			'moduleId' | 'stateWrites' | 'sharedCallbackBindings' | 'componentEdges'
		>,
): ReadonlyMap<string, string> {
	const roots = new Map<string, string>();
	for (const definition of graph.sharedDefinitions) {
		if (definition.scope !== 'subtree') continue;
		const declared = definition.id === sharedDefinitionId(graph.moduleId, definition.exportedName);
		if (!declared && definition.rootedByImporters !== true) continue;
		const users = [
			...new Set(
				graph.sharedInstances.flatMap((instance) =>
					instance.definitionId === definition.id && instance.componentName
						? [instance.componentName]
						: [],
				),
			),
		];
		const root =
			subtreeAssigningComponents(graph, definition.id)[0] ??
			users.find((name) => !rendersWithin(graph.componentEdges, users, name)) ??
			users[0];
		if (root) roots.set(definition.id, root);
	}
	return roots;
}

/** The definitions among them that each component roots for the files importing them. */
export function importerRootedWidgetRoots(
	graph: Parameters<typeof subtreeRootComponents>[0],
): ReadonlyMap<string, ReadonlyArray<string>> {
	const roots = new Map<string, string[]>();
	for (const [definitionId, root] of subtreeRootComponents(graph)) {
		const definition = graph.sharedDefinitions.find((candidate) => candidate.id === definitionId);
		if (definition?.rootedByImporters === true) roots.set(root, [...(roots.get(root) ?? []), definitionId]);
	}
	return roots;
}

/**
 * A part of a widget that renders, from another file, a component which roots
 * the same subtree value for its own file: the child would start a second
 * copy inside the widget, so the build refuses it.
 */
export function collectSplitSubtreeDiagnostics(state: WalkState): void {
	const subtree = new Map(
		state.graph.sharedDefinitions.flatMap((definition) =>
			definition.scope === 'subtree' ? [[definition.id, definition] as const] : [],
		),
	);
	if (subtree.size === 0) return;
	const reported = new Set<string>();
	for (const edge of state.graph.componentEdges) {
		if (!edge.importSource) continue;
		const child = importedEdgeComponent(edge, interfaceForSource(edge.importSource, state));
		for (const definitionId of child?.importerRootedWidgets ?? []) {
			const definition = subtree.get(definitionId);
			if (!definition) continue;
			const users = [
				...new Set(
					state.graph.sharedInstances.flatMap((instance) =>
						instance.definitionId === definitionId && instance.componentName
							? [instance.componentName]
							: [],
					),
				),
			];
			// The parent is a part when it uses the value or another user renders it.
			const parentUses =
				users.includes(edge.parentComponentName) ||
				rendersWithin(state.graph.componentEdges, users, edge.parentComponentName);
			const key = `${edge.parentComponentName}\0${edge.childComponentName}\0${definitionId}`;
			if (!parentUses || reported.has(key)) continue;
			reported.add(key);
			state.graph.diagnostics.push(
				subtreeSplitAcrossFilesDiagnostic({
					definitionName: definition.name,
					parentName: edge.parentComponentName,
					childName: edge.childComponentName,
					childSource: edge.importSource,
					span: edge.sourceSpan,
				}),
			);
		}
	}
}

// Destructured `{ children }`, or a markup read of `props.children`.
function takesChildren(
	graph: Pick<SemanticGraphArtifact, 'componentPropBindings' | 'markup'>,
	componentName: string,
): boolean {
	return (
		graph.componentPropBindings.some(
			(binding) =>
				binding.componentName === componentName &&
				binding.propPath.length === 1 &&
				binding.propPath[0] === 'children',
		) ||
		graph.markup.chunks.some(
			(chunk) =>
				chunk.componentName === componentName &&
				chunk.slots.some((slot) => {
					const residue = (slot as { readonly residue?: { kind: string; graphNodeId?: string; path?: ReadonlyArray<string> } }).residue;
					return (
						residue?.kind === 'graph-read' &&
						residue.graphNodeId === 'prop:props' &&
						residue.path?.[0] === 'children'
					);
				}),
		)
	);
}

// Components whose body assigns to the definition: a seed of a cell, or a callback slot filled from a prop.
function subtreeAssigningComponents(
	graph: SharedInstanceGraph &
		Pick<SemanticGraphArtifact, 'stateWrites' | 'sharedCallbackBindings'>,
	definitionId: string,
): ReadonlyArray<string> {
	const names = new Set<string>();
	for (const write of graph.stateWrites) {
		const seed = componentSharedSeedWrite(write, graph);
		if (seed?.resolved.binding.sharedDefinitionId === definitionId) names.add(seed.componentName);
	}
	for (const binding of graph.sharedCallbackBindings)
		if (binding.definitionId === definitionId) names.add(binding.componentName);
	return [...names];
}

// Whether another of `users` renders `name` in this module, directly or through components between them.
function rendersWithin(
	edges: ReadonlyArray<{
		readonly parentComponentName: string;
		readonly childComponentName: string;
		readonly importSource?: string;
	}>,
	users: ReadonlyArray<string>,
	name: string,
): boolean {
	const children = new Map<string, string[]>();
	for (const edge of edges)
		if (edge.importSource === undefined)
			children.set(edge.parentComponentName, [
				...(children.get(edge.parentComponentName) ?? []),
				edge.childComponentName,
			]);
	return users.some((other) => {
		if (other === name) return false;
		const seen = new Set([other]);
		const queue = [other];
		while (queue.length > 0)
			for (const child of children.get(queue.pop()!) ?? []) {
				if (child === name) return true;
				if (!seen.has(child)) {
					seen.add(child);
					queue.push(child);
				}
			}
		return false;
	});
}

export function sharedDefinitionId(moduleId: string, exportedName: string): string {
	return `shared:${moduleId}#${exportedName}`;
}

/**
 * The definition one shared graph node belongs to. A node id is its definition
 * id followed by `/` and the node's own name, and an exported name carries no
 * `/`, so the first slash after the `#` ends the definition id.
 */
export function sharedDefinitionIdOf(graphNodeId: string): string {
	const named = graphNodeId.indexOf('#');
	if (named === -1) return graphNodeId;
	const end = graphNodeId.indexOf('/', named);
	return end === -1 ? graphNodeId : graphNodeId.slice(0, end);
}

// What the semantic graph knows about `const s = session()`: the local name, the
// definition it came from, and the graph nodes the factory declared. Every
// consumer that turns `s.status` into a graph node id reads it through here.
export type SharedInstanceGraph = {
	readonly graphBindings: ReadonlyArray<SemanticGraphBinding>;
	readonly sharedDefinitions: ReadonlyArray<SemanticSharedDefinition>;
	readonly sharedInstances: ReadonlyArray<SemanticSharedInstance>;
	readonly composedSharedInstances?: ReadonlyArray<SemanticSharedInstance>;
	readonly aliases?: ReadonlyArray<SemanticGraphAlias>;
};

/**
 * The authored instance path a component-local `const` was declared from, when
 * the name is one. Component-local, so an alias another component declared under
 * the same name never answers here.
 */
function sharedInstancePathAlias(
	name: string,
	graph: SharedInstanceGraph,
	componentName?: string | null,
): string | null {
	const alias = findLast(
		graph.aliases ?? [],
		(item) =>
			item.name === name &&
			item.sharedDefinitionId === undefined &&
			item.componentName !== undefined &&
			(componentName === undefined ||
				componentName === null ||
				item.componentName === componentName) &&
			findSharedInstance(splitStaticGraphPath(item.target)[0] ?? '', graph, componentName) !==
				null,
	);
	return alias?.target ?? null;
}

/**
 * Whether a read inside `componentName` can see this instance local. An instance
 * declared in a component body is that component's local and nothing outside it
 * may resolve through the name; one declared at module scope has no owner, so
 * every component sees it, the way module scope works in plain JavaScript.
 *
 * No `componentName` is a reader outside every component body — a shared factory,
 * module scope, or a call site with no component in hand. It keeps the
 * module-wide reading, so nothing that resolves correctly today changes shape.
 */
export function sharedInstanceVisibleFrom(
	instance: SemanticSharedInstance,
	componentName: string | null | undefined,
): boolean {
	if (componentName === undefined || componentName === null) return true;
	return instance.componentName === undefined || instance.componentName === componentName;
}

/**
 * Defect 46. Without the reading component, a bare root name matched EVERY
 * instance in the module and the last declaration won: a read in one component
 * resolved to a local declared only in another whenever the two names coincided,
 * so a part rendered a different widget's cell with nothing to say so.
 */
export function findSharedInstance(
	localName: string,
	graph: Pick<SharedInstanceGraph, 'sharedDefinitions' | 'sharedInstances' | 'composedSharedInstances'>,
	componentName?: string | null,
	factoryId?: string | null,
): {
	readonly instance: SemanticSharedInstance;
	readonly definition: SemanticSharedDefinition;
} | null {
	// A factory sees its own composed instances, then module scope; never a component's locals.
	const instance = factoryId
		? (findLast(
				graph.composedSharedInstances ?? [],
				(item) => item.localName === localName && item.composedBy === factoryId,
			) ??
			findLast(
				graph.sharedInstances,
				(item) => item.localName === localName && item.componentName === undefined,
			))
		: findLast(
				graph.sharedInstances,
				(item) => item.localName === localName && sharedInstanceVisibleFrom(item, componentName),
			);
	if (!instance) return null;

	const definition = graph.sharedDefinitions.find((item) => item.id === instance.definitionId);
	return definition ? { instance, definition } : null;
}

// `s.status` and `s.status.deep` resolve through the definition's returned
// property to the factory's own graph node; a method property resolves to
// nothing here because a call is not a value path.
export function resolveSharedInstanceGraphPath(
	source: string,
	graph: SharedInstanceGraph,
	componentName?: string | null,
	factoryId?: string | null,
): ResolvedGraphPath | null {
	const segments = splitStaticGraphPath(source);
	if (segments.length === 0) return null;

	// `const days = cal.days` puts the whole instance path behind one name, so the
	// alias is substituted before the head is read as an instance local. Bare
	// `days` is the shape a repeat header and a template read both take.
	const aliased = factoryId ? null : sharedInstancePathAlias(segments[0]!, graph, componentName);
	if (aliased) {
		return resolveSharedInstanceGraphPath(
			[aliased, ...segments.slice(1)].join('.'),
			graph,
			componentName,
		);
	}
	if (segments.length === 1) {
		if (source !== segments[0]) return null;
		const nodeId = findSharedInstance(segments[0]!, graph, componentName, factoryId)?.definition
			.instanceGraphNodeId;
		const binding = nodeId ? graph.graphBindings.find((item) => item.id === nodeId) : undefined;
		return binding ? { binding, path: [] } : null;
	}

	const [localName, propertyName, ...propertyPath] = segments;
	if (!localName || !propertyName) return null;

	const resolved = findSharedInstance(localName, graph, componentName, factoryId);
	if (!resolved) return null;

	const property = findLast(
		resolved.definition.returnProperties ?? [],
		(item) => item.name === propertyName,
	);
	if (property?.kind !== 'graph') return null;

	// A plain storage() of the same key shares the node id; the factory's own binding answers for the instance.
	const binding =
		graph.graphBindings.find(
			(item) =>
				item.id === property.graphNodeId &&
				item.sharedDefinitionId === resolved.definition.id,
		) ?? graph.graphBindings.find((item) => item.id === property.graphNodeId);
	if (!binding) return null;

	return { binding, path: [...property.path, ...propertyPath] };
}

// `s.disabled = props.disabled ?? false` in a component body: a plain assignment
// into the component's shared instance. It is not a runtime write — the shared
// graph does not exist yet — but the per-instance initial value for that node.
export function componentSharedSeedWrite(
	write: {
		readonly target: string;
		readonly writeScope?: string;
		readonly operation: string;
		readonly assignmentOperator?: string;
		readonly componentName?: string;
		readonly valueSource?: string;
	},
	graph: SharedInstanceGraph,
): { readonly resolved: ResolvedGraphPath; readonly componentName: string } | null {
	if (write.writeScope !== 'component') return null;
	if (write.operation !== 'assign' || write.assignmentOperator !== undefined) return null;
	if (!write.componentName || write.valueSource === undefined) return null;

	const resolved = resolveSharedInstanceGraphPath(write.target, graph, write.componentName);
	if (!resolved || resolved.binding.sharedDefinitionId === undefined) return null;

	return { resolved, componentName: write.componentName };
}

export function findLast<T>(
	values: ReadonlyArray<T>,
	predicate: (value: T) => boolean,
): T | undefined {
	for (let index = values.length - 1; index >= 0; index--) {
		const value = values[index];
		if (value !== undefined && predicate(value)) return value;
	}

	return undefined;
}

function collectFactoryDependencies(input: {
	readonly factory: Factory | undefined;
	readonly definitions: ReadonlyMap<string, SemanticSharedDefinition>;
	readonly state: WalkState;
}): SemanticSharedDependency[] {
	const dependencies: SemanticSharedDependency[] = [];
	const seen = new Set<string>();
	if (!input.factory) return [];

	walkFactoryBody(input.factory.body,(node) => {
		if (node.type !== 'CallExpression') return;

		const callName = getCallName(node);
		if (!callName) return;

		const definition = input.definitions.get(callName);
		if (!definition || seen.has(definition.id)) return;

		seen.add(definition.id);
		dependencies.push({
			definitionId: definition.id,
			definitionName: definition.name,
			source: expressionSource(node, input.state.source),
			sourceSpan: sourceSpan(node, input.state.filename),
		});
	});

	return dependencies;
}

function collectSharedReturnProperties(input: {
	readonly factory: Factory | undefined;
	readonly definitionId: string;
	readonly state: WalkState;
}): SemanticSharedReturnProperty[] {
	const returns = input.factory ? returnedExpressions(input.factory) : [];
	if (returns.length === 0) return [];
	if (returns.length > 1) {
		const name = input.state.graph.sharedDefinitions.find(({ id }) => id === input.definitionId)?.name ?? '';
		input.state.graph.diagnostics.push(
			sharedReturnsTwiceDiagnostic(name, sourceSpan(returns[1]!, input.state.filename)),
		);
	}

	const seeds = factorySeedObjects(input.factory, input.state);
	const locals = input.state.currentFactoryLocals;
	const properties: SemanticSharedReturnProperty[] = [];
	for (const argument of returns) {
		const named = locals.get(getIdentifierName(argument) ?? '');
		const returned = named?.kind === 'object' ? named.node : argument;
		if (returned.type === 'ObjectExpression') {
			properties.push(
				...collectReturnedObjectProperties({
					node: returned,
					definitionId: input.definitionId,
					seeds,
					locals,
					state: input.state,
				}),
			);
			continue;
		}

		// A factory's return IS its cell set. `return s` names the same nodes
		// `return { ...s }` does, so it expands through the same keys.
		properties.push(
			...graphPathReturnProperties({
				node: returned,
				source: expressionSource(returned, input.state.source),
				bindings: graphBindingMap(input.state.graph, input.definitionId),
				aliases: semanticAliasMap(input.state.graph, input.definitionId),
				seeds,
				state: input.state,
			}),
		);
	}

	return properties;
}

/**
 * The `state({…})` seed objects a factory declares, by the local each was bound
 * to. The field set a factory publishes is authored text, so it is readable here
 * whether or not the evaluator could fold the seed's VALUES into a constant.
 */
function factorySeedObjects(
	factory: Factory | undefined,
	state: WalkState,
): ReadonlyMap<string, ObjectExpression> {
	const seeds = new Map<string, ObjectExpression>();
	if (!factory) return seeds;

	walkFactoryBody(factory.body, (node) => {
		if (node.type !== 'VariableDeclarator' || node.id.type !== 'Identifier') return;
		const { init } = node;
		if (init?.type !== 'CallExpression') return;
		if (getFrameworkApiForCall(init, state.frameworkApiImports) !== 'state') return;

		const seed = unwrap(init.arguments[0]);
		if (seed?.type === 'ObjectExpression') seeds.set(node.id.name, seed);
	});

	return seeds;
}

/**
 * The one return shape a factory's cell set cannot take. Every other shape —
 * the state object by name, a wrapper spreading it, an inline `computed()` under
 * a property key — reaches a node named by authored text; `return state({…})`
 * reaches none, and used to compile to an attribute residue reading an unbound
 * local that threw at render.
 */
function reportUnnamedSharedReturn(input: {
	readonly factory: Factory | undefined;
	readonly definition: SemanticSharedDefinition;
	readonly state: WalkState;
}): void {
	for (const returned of input.factory ? returnedExpressions(input.factory) : []) {
		const apiName = getFrameworkApiForCall(returned, input.state.frameworkApiImports);
		if (apiName !== 'state' && apiName !== 'computed') continue;

		input.state.graph.diagnostics.push(
			unnamedSharedReturnDiagnostic({
				definitionName: input.definition.name,
				apiName,
				span: sourceSpan(returned, input.state.filename),
			}),
		);
	}
}

/**
 * A seed value the factory's own copy could not bind. The seed is re-evaluated
 * in a module carrying this file's module scope and imports and nothing else, so
 * a free name outside that set throws there. Refused AT the seed, naming the
 * factory, the field and the expression: the cost of leaving it silent was that
 * the shape lost every field and the error surfaced at each consumer instead.
 */
function reportUnresolvedSharedSeeds(input: {
	readonly factory: Factory | undefined;
	readonly definition: SemanticSharedDefinition;
	readonly state: WalkState;
}): void {
	const seeds = factorySeedObjects(input.factory, input.state);
	if (seeds.size === 0) return;

	const bindable = bindableSeedNames(input.factory, input.state);
	for (const seed of seeds.values()) {
		for (const property of seed.properties) {
			if (property.type !== 'Property') continue;

			const { value } = property;
			const fieldName = propertyKey(property);
			if (fieldName === null) continue;

			const freeName = unbindableSeedName(value, bindable);
			if (freeName === null) continue;

			input.state.graph.diagnostics.push(
				sharedSeedUnresolvedValueDiagnostic({
					definitionName: input.definition.name,
					fieldName,
					valueSource: expressionSource(value, input.state.source),
					freeName,
					span: sourceSpan(value, input.state.filename),
				}),
			);
		}
	}
}

/** Every name a seed expression may stand on: factory locals, this file's carried module scope, its imports. */
function bindableSeedNames(factory: Factory | undefined,state: WalkState): ReadonlySet<string> {
	const names = new Set<string>();
	for (const declaration of carryableModuleScopeDeclarations(state)) {
		for (const name of declaration.names) names.add(name);
	}
	for (const moduleImport of state.graph.moduleImports) names.add(moduleImport.localName);

	if (factory)
		walkFactoryBody(factory.body, (node) => {
			if (!is.oneOf(node, ['VariableDeclarator', 'FunctionDeclaration', 'ClassDeclaration'])) return;
			if (node.id?.type === 'Identifier') names.add(node.id.name);
		});

	return names;
}

/** The first name in a seed value that nothing would bind, or null when every name resolves. */
function unbindableSeedName(value: Node, bindable: ReadonlySet<string>): string | null {
	let free: string | null = null;
	const visit = (node: Node) => {
		if (free !== null) return;

		// A type annotation names types, not values: `null as { x: number } | null`
		// spells `x` and binds nothing at runtime.
		if (node.type.startsWith('TSType')) return;
		if (is.Wrapper(node)) {
			visit(node.expression);
			return;
		}
		if (node.type === 'MemberExpression' && !node.computed) {
			// `Number.POSITIVE_INFINITY` binds on `Number`; the property name is not a reference.
			visit(node.object);
			return;
		}
		if (node.type === 'Property' && !node.computed) {
			visit(node.value);
			return;
		}
		if (node.type === 'Identifier') {
			const { name } = node;
			if (name === 'undefined' || bindable.has(name)) return;
			if (Object.hasOwn(globalThis, name)) return;
			free = name;
			return;
		}

		for (const child of childNodes(node)) visit(child);
	};
	visit(value);

	return free;
}

/** The value names read inside `node` that resolve to no binding anywhere in this file, from yuku's reference table. */
function unboundReferenceNames(state: WalkState, node: Node): ReadonlyArray<string> {
	const names = new Set<string>();
	for (const reference of state.semantic().references) {
		if (reference.inTypePosition || reference.binding) continue;
		if (startsWithin(reference.node, node)) names.add(reference.name);
	}
	return [...names].sort();
}

function collectReturnedObjectProperties(input: {
	readonly node: ObjectExpression;
	readonly definitionId: string;
	readonly seeds: ReadonlyMap<string, ObjectExpression>;
	readonly locals: ReadonlyMap<string, FactoryLocal>;
	readonly state: WalkState;
}): SemanticSharedReturnProperty[] {
	const properties: SemanticSharedReturnProperty[] = [];
	const bindings = graphBindingMap(input.state.graph, input.definitionId);
	const aliases = semanticAliasMap(input.state.graph, input.definitionId);

	for (const property of input.node.properties) {
		if (property.type === 'SpreadElement') {
			properties.push(
				...graphPathReturnProperties({
					node: property,
					source: expressionSource(property.argument, input.state.source),
					bindings,
					aliases,
					seeds: input.seeds,
					state: input.state,
				}),
			);
			continue;
		}

		const name = propertyKey(property);
		if (!name) continue;

		const authored = property.value;

		if (property.kind === 'set') {
			input.state.graph.diagnostics.push(sharedSetterDiagnostic(name, property, input.state.filename));
			continue;
		}
		const self = isFunctionExpressionNode(authored) ? readsOwnThis(authored.body) : undefined;
		if (self) {
			input.state.graph.diagnostics.push(
				sharedThisDiagnostic(name, property.kind === 'get', self, input.state.filename),
			);
			continue;
		}
		if (property.kind === 'get' && isFunctionExpressionNode(authored)) {
			if (!authored.body) continue;
			const returned = onlyReturn(authored);
			const path = returned && resolveGraphPath(expressionSource(returned, input.state.source), bindings, aliases);
			properties.push(
				path
					? {
							kind: 'graph',
							name,
							source: expressionSource(returned, input.state.source),
							graphNodeId: path.binding.id,
							path: path.path,
							sourceSpan: sourceSpan(returned, input.state.filename),
						}
					: derivedProperty(name, authored.body, input),
			);
			continue;
		}

		const named = input.locals.get(getIdentifierName(authored) ?? '');
		const value = named?.kind === 'function' || named?.kind === 'value' ? named.node : authored;
		const propertySource = expressionSource(property, input.state.source);
		const outside = named ? undefined : moduleFunctionName(authored, input.state);
		if (outside === 'unknown') {
			input.state.graph.diagnostics.push(
				sharedImportUnknownDiagnostic(name, getIdentifierName(authored) ?? name, property, input.state.filename),
			);
			continue;
		}
		if (outside) {
			properties.push({
				kind: 'method',
				name,
				source: `${name}(...values) { return ${outside.name}(...values); }`,
				sourceSpan: sourceSpan(property, input.state.filename),
			});
			continue;
		}

		if (isFunctionNode(value)) {
			const used = localsUsedBy(value, input.locals, input.state);
			const rewritten = used.length > 0 || named !== undefined || value.body?.type !== 'BlockStatement';
			// A method is inlined into every handler that calls it, so every read
			// in its body must resolve to a graph node. The generic walk only
			// records reads at assignment sites, which leaves a method local
			// (`const next = s.checked !== true`) closing over the factory local.
			const reads = [value, ...used.map((entry) => entry.node)];
			for (const node of reads)
				collectExpressionReads(
					isFunctionNode(node) ? node.body : node,
					input.state,
				);
			const facts = NATIVE_FACTS ? input.state.nativeFacts : null;
			const nativeStatements = facts ? nativeCollectors(facts).handlerStatements(value) : undefined;
			const globalNames = [
				...new Set(reads.flatMap((node) => unboundReferenceNames(input.state, node))),
			].sort();
			const unreachable = enclosingFunctionLocals(reads, input.state, used);
			const usedSpans = used.flatMap((entry) => sourceSpan(entry.node, input.state.filename) ?? []);
			properties.push({
				kind: 'method',
				name,
				source: rewritten ? methodSource(name, value, used, input.state) : propertySource,
				sourceSpan: sourceSpan(named ? value : property, input.state.filename),
				...(usedSpans.length > 0 ? { usedSpans } : {}),
				...(value.async ? { async: true as const } : {}),
				...(globalNames.length > 0 ? { globalNames } : {}),
				...(unreachable.length > 0 ? { factoryLocals: unreachable } : {}),
				...(nativeStatements
					? { nativeStatements, parameters: nativeCollectors(facts!).parameterNames(value) }
					: {}),
			});
			continue;
		}

		if (isCallbackSlotDeclaration(value)) {
			properties.push({
				kind: 'callback-slot',
				name,
				source: propertySource,
				sourceSpan: sourceSpan(property, input.state.filename),
			});
			continue;
		}

		const valueSource = expressionSource(value, input.state.source);

		// `isChecked: computed(() => ...)` names its node by the property key, the
		// same node the named-const form declares.
		if (getFrameworkApiForCall(value, input.state.frameworkApiImports) === 'computed') {
			const binding = collectComputedBinding({
				name,
				init: value,
				declarationKind: 'const',
				state: input.state,
			});
			if (binding) {
				properties.push({
					kind: 'graph',
					name,
					source: valueSource,
					graphNodeId: binding.id,
					path: [],
					sourceSpan: sourceSpan(value, input.state.filename),
				});
			}
			continue;
		}

		const resolved = resolveGraphPath(valueSource, bindings, aliases);
		if (!resolved) {
			if (isConstantValue(value, input.locals, input.state) || collectGraphDependencies(value, input.state).length > 0)
				properties.push(derivedProperty(name, value, input));
			continue;
		}

		properties.push({
			kind: 'graph',
			name,
			source: valueSource,
			graphNodeId: resolved.binding.id,
			path: resolved.path,
			sourceSpan: sourceSpan(value, input.state.filename),
		});
	}

	return properties;
}

// `get total() { return count * 2; }` and `total: count * 2` follow the state they read, as a computed() does.
function derivedProperty(
	name: string,
	value: Node,
	input: {
		readonly locals: ReadonlyMap<string, FactoryLocal>;
		readonly definitionId: string;
		readonly state: WalkState;
	},
): SemanticSharedReturnProperty {
	const { state } = input;
	const module = state.semantic();
	// `get LIMIT() { return LIMIT; }` reads the file's name, not itself.
	const taken =
		state.graph.graphBindings.some(
			(binding) => binding.sharedDefinitionId === input.definitionId && binding.name === name,
		) ||
		module.references.some(
			({ binding, node }) =>
				binding?.scope === module.rootScope &&
				binding.name === name &&
				node.start >= value.start &&
				node.end <= value.end,
		);
	const used = localsUsedBy(value, input.locals, state);
	const text = expressionSource(value, state.source);
	const helpers = used.map(({ source }) => source).join(' ');
	const binding = declareComputed({
		name: taken ? `${name}$returned` : name,
		functionSource:
			value.type === 'BlockStatement'
				? helpers && hidesNamesOf(value, used, state)
					? `() => {${helpers} return (() => ${text})(); }`
					: `() => {${helpers} ${text.slice(1)}`
				: helpers
					? `() => {${helpers} return (${text}); }`
					: `() => (${text})`,
		declarationKind: 'const',
		reads: [value, ...used.map((entry) => entry.node)],
		held: used,
		state,
	});
	return {
		kind: 'graph',
		name,
		source: text,
		graphNodeId: binding.id,
		path: [],
		sourceSpan: sourceSpan(value, state.filename),
	};
}

function onlyReturn({ body }: FunctionExpressionNode): Expression | null | undefined {
	if (body?.type !== 'BlockStatement') return undefined;
	const [statement, more] = body.body;
	return statement?.type === 'ReturnStatement' && !more ? statement.argument : undefined;
}

/**
 * One returned graph object expanded into one property per key. `source` is the
 * path text to resolve, `node` the span the properties are attributed to — they
 * differ for a spread, whose text is `...s` but whose path is `s`.
 */
function graphPathReturnProperties(input: {
	readonly node: Node;
	readonly source: string;
	readonly bindings: ReadonlyMap<string, SemanticGraphBinding>;
	readonly aliases: ReturnType<typeof semanticAliasMap>;
	readonly seeds: ReadonlyMap<string, ObjectExpression>;
	readonly state: WalkState;
}): SemanticSharedReturnProperty[] {
	const resolved = resolveGraphPath(input.source, input.bindings, input.aliases);
	if (!resolved) return [];

	const keys = graphObjectReturnKeys(resolved.binding, input.seeds);
	if (keys.length === 0) return [];

	return keys.map((name) => ({
		kind: 'graph',
		name,
		source: expressionSource(input.node, input.state.source),
		graphNodeId: resolved.binding.id,
		path: [...resolved.path, name],
		sourceSpan: sourceSpan(input.node, input.state.filename),
	}));
}

// The field set is authored text, never the folded value: a seed the evaluator
// could not fold (a module const, `Number.POSITIVE_INFINITY`) used to unregister
// every field of the shape, literal-seeded ones included.
function graphObjectReturnKeys(
	binding: SemanticGraphBinding,
	seeds: ReadonlyMap<string, ObjectExpression>,
): string[] {
	if (binding.valueKind !== 'object') return [];
	if (isPlainRecord(binding.initialValue)) return Object.keys(binding.initialValue);

	const seed = seeds.get(binding.name);
	return seed ? seedObjectKeys(seed) : [];
}

function seedObjectKeys(node: ObjectExpression): string[] {
	const keys: string[] = [];
	for (const property of node.properties) {
		// A spread or a computed key makes the field set a runtime answer; a
		// partial key list would register some fields and drop others silently.
		if (property.type !== 'Property' || property.computed) return [];

		const key = propertyKey(property);
		if (key === null) return [];
		keys.push(key);
	}

	return keys;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	if (typeof value !== 'object' || value === null) return false;
	return !Array.isArray(value);
}

// `undefined as ((next: boolean) => void) | undefined` — the declaration form
// for a callback slot: a placeholder value with a function-bearing type.
function isCallbackSlotDeclaration(value: Expression): boolean {
	return (
		value.type === 'TSAsExpression' &&
		getIdentifierName(value.expression) === 'undefined' &&
		containsFunctionType(value.typeAnnotation)
	);
}

function containsFunctionType(node: Node): boolean {
	return node.type === 'TSFunctionType' || childNodes(node).some(containsFunctionType);
}

function walkFactoryBody(node: Node | null, visit: (node: Node) => void): void {
	if (!node) return;
	visit(node);
	if (!isFunctionNode(node)) forEachChildNode(node, (child) => walkFactoryBody(child, visit));
}

/** The function a `shared()` call is given. */
type Factory = FunctionExpressionNode;

function sharedDefinitionDeclarations(
	statements: ReadonlyArray<Node>,
	state: WalkState,
): Array<{ readonly name: string; readonly factory?: Factory }> {
	return statements.flatMap((statement) =>
		(moduleScopeVariableDeclaration(statement)?.declarations ?? []).flatMap(({ id, init }) => {
			if (id.type !== 'Identifier' || init?.type !== 'CallExpression') return [];
			if (getFrameworkApiForCall(init, state.frameworkApiImports) !== 'shared') return [];
			const [factory] = init.arguments;
			return [{ name: id.name, ...(isFunctionExpressionNode(factory) ? { factory } : {}) }];
		}),
	);
}

function moduleScopeVariableDeclaration(statement: Node): VariableDeclaration | null {
	const declaration =
		statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
	return declaration?.type === 'VariableDeclaration' ? declaration : null;
}

function reportSharedDefinitionCycles(
	definitions: ReadonlyArray<SemanticSharedDefinition>,
	state: WalkState,
): void {
	const definitionsByName = new Map(
		definitions.map((definition) => [definition.name, definition]),
	);
	const reported = new Set<string>();

	for (const definition of definitions) {
		visitSharedDefinitionCycle(definition, {
			definitionsByName,
			reported,
			stack: [],
			state,
		});
	}
}

function visitSharedDefinitionCycle(
	definition: SemanticSharedDefinition,
	context: {
		readonly definitionsByName: ReadonlyMap<string, SemanticSharedDefinition>;
		readonly reported: Set<string>;
		readonly stack: ReadonlyArray<SemanticSharedDefinition>;
		readonly state: WalkState;
	},
): void {
	const existingIndex = context.stack.findIndex((item) => item.name === definition.name);
	if (existingIndex >= 0) {
		const cycleDefinitions = [...context.stack.slice(existingIndex), definition];
		const cycleNames = cycleDefinitions.map((item) => item.name);
		const cycleKey = canonicalCycleKey(cycleNames);
		if (context.reported.has(cycleKey)) return;

		context.reported.add(cycleKey);
		const closingDependency = cycleClosingDependency(cycleDefinitions);
		if (!closingDependency) return;

		context.state.graph.diagnostics.push(
			sharedDefinitionCycleDiagnostic({
				cycle: cycleNames,
				closingDependency,
			}),
		);
		return;
	}

	const nextStack = [...context.stack, definition];
	for (const dependency of definition.dependencies ?? []) {
		const nextDefinition = context.definitionsByName.get(dependency.definitionName);
		if (!nextDefinition) continue;

		visitSharedDefinitionCycle(nextDefinition, {
			...context,
			stack: nextStack,
		});
	}
}

function cycleClosingDependency(
	cycleDefinitions: ReadonlyArray<SemanticSharedDefinition>,
): SemanticSharedDependency | undefined {
	if (cycleDefinitions.length < 2) return undefined;

	const lastDefinition = cycleDefinitions[cycleDefinitions.length - 2];
	const closingDefinition = cycleDefinitions[cycleDefinitions.length - 1];

	return lastDefinition?.dependencies?.find(
		(dependency) => dependency.definitionName === closingDefinition?.name,
	);
}

function canonicalCycleKey(cycleNames: ReadonlyArray<string>): string {
	const uniqueCycle = cycleNames.slice(0, -1);
	if (uniqueCycle.length === 0) return cycleNames.join('->');

	const rotations = uniqueCycle.map((_, index) => [
		...uniqueCycle.slice(index),
		...uniqueCycle.slice(0, index),
	]);
	const canonical = rotations
		.map((rotation) => rotation.join('->'))
		.sort((left, right) => left.localeCompare(right))[0];

	return canonical ?? cycleNames.join('->');
}

const RENAMED_SHARED_SCOPES = {
	page: 'app',
	request: 'app',
	widget: 'subtree',
} as const satisfies Record<string, SemanticSharedScope>;

const isSharedScope = (value: unknown): value is SemanticSharedScope =>
	(PROTOCOL_SHARED_SCOPES as ReadonlyArray<unknown>).includes(value);

function sharedScopeFromOptions(
	node: Node | undefined,
	state: WalkState,
): SemanticSharedScope | undefined {
	if (node?.type !== 'ObjectExpression') return undefined;

	for (const property of node.properties) {
		if (property.type !== 'Property') continue;
		if (getIdentifierName(property.key) !== 'scope') continue;

		const { value } = property;
		if (value.type !== 'Literal') {
			state.graph.diagnostics.push(
				invalidSharedScopeDiagnostic({
					valueSource: expressionSource(value, state.source),
					valueSpan: sourceSpan(value, state.filename),
				}),
			);
			return undefined;
		}
		if (isSharedScope(value.value)) return value.value;
		const renamedTo =
			typeof value.value === 'string' && Object.hasOwn(RENAMED_SHARED_SCOPES, value.value)
				? RENAMED_SHARED_SCOPES[value.value as keyof typeof RENAMED_SHARED_SCOPES]
				: undefined;
		if (renamedTo) {
			state.graph.diagnostics.push(
				renamedSharedScopeDiagnostic({
					from: value.value as string,
					to: renamedTo,
					valueSpan: sourceSpan(value, state.filename),
				}),
			);
			return undefined;
		}
		state.graph.diagnostics.push(
			invalidSharedScopeDiagnostic({
				valueSource: expressionSource(value, state.source),
				valueSpan: sourceSpan(value, state.filename),
			}),
		);
	}

	return undefined;
}
