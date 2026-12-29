import type { Declaration, Node, ProgramStatement } from '@markless/yuku/yuku';
import { isIdentifierName } from '@markless/yuku/yuku/utils';
import { mentionsName } from '../../artifact-helpers/names.ts';
import { parseModule, type Program } from '../../js-ast.ts';
import { MARKLESS_SOURCE_ID } from '../../source-files.ts';
import { createSourceMemo, ownedProgram } from '../semantic-graph/shared-ast.ts';
import { valueModuleImports } from '../semantic-graph/imports.ts';
import {
	deserializeGraphValue,
	jsonSourceWithNonFiniteNumbers,
	type SerializedGraphPayload,
} from '@markless/serializer';
import type { PublicRenderModuleInput, SemanticModuleImport } from '../../artifacts.ts';
import { componentEdgeBoundSymbolEntries } from '../../component-edge-instance.ts';
import { renamedComponent } from '../../ast/component-exports.ts';
import {
	childNodes,
	getIdentifierName,
	isFunctionNode,
	type FunctionNode,
} from '../../ast/nodes.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { expressionSource } from '../../ast/source.ts';
import { strippedExpressionSource } from './authored-strip.ts';
import {
	getComponentFunction,
	getElementTagName,
	isHostTagName,
	isMemberTagName,
	memberTagPropertyPath,
	memberTagRootName,
} from '../../ast/tsrx.ts';
import type { ComponentEdge } from './types.ts';
import {
	adoptedWidgetDefinitionIds,
	widgetFallbackComponents,
	widgetRootComponents,
} from './shared-seed-pass.ts';

export {
	componentEdgeHostSegment,
	componentEdgeInstanceSegment,
} from '../../component-edge-instance.ts';

/**
 * The prop a component edge hands its child the ids of the symbols its callback
 * props were compiled into. `marklessSsrCallbackSymbol` in `@markless/web` reads
 * it back; every emitter that writes or reads it spells it from here.
 */
export const SSR_CALLBACKS_PROP_NAME = '__marklessSsrCallbacks';

export function isComponentRoot(root: Node): boolean {
	const tagName = root.type === 'JSXElement' ? getElementTagName(root) : null;
	return !!tagName && !isHostTagName(tagName);
}

export function callbackSymbolIds(input: PublicRenderModuleInput): ReadonlyMap<string, string> {
	return new Map([
		...input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'callback-prop'
				? [[`${symbol.componentEdgeId}:${symbol.propName}`, symbol.id] as const]
				: symbol.kind === 'dom-update' && symbol.contentOfEdgeId && symbol.target.kind === 'text'
					? [[`${symbol.contentOfEdgeId}:text:${symbol.target.mark}`, symbol.id] as const]
					: [],
		),
		...componentEdgeBoundSymbolEntries(input.captureAnalysis, input.semanticGraph.componentEdges).map(
			(entry) => [`bound:${entry.edgeId}:${entry.key}`, entry.rowId] as const,
		),
	]);
}

export function moduleScopeLines(source: string, filename: string): string[] {
	return moduleScopeDeclarations(source, filename).map((declaration) => declaration.source);
}

export type ModuleScopeDeclaration = {
	readonly names: ReadonlyArray<string>;
	readonly source: string;
	readonly start: number;
};

// Asked once per emitted symbol module and once per residue read, all from the
// same source text; the answer is plain strings, so it is memoized whole.
const moduleScopeDeclarationsMemo = createSourceMemo<ReadonlyArray<ModuleScopeDeclaration>>();

export function moduleScopeDeclarations(
	source: string,
	filename: string,
): ReadonlyArray<ModuleScopeDeclaration> {
	return moduleScopeDeclarationsMemo(filename, source, () =>
		collectModuleScopeDeclarations(source, filename),
	);
}

function collectModuleScopeDeclarations(
	source: string,
	filename: string,
): ReadonlyArray<ModuleScopeDeclaration> {
	const ast = parseModule(source, filename);
	const storageImports = frameworkApiImportNames(ast, 'storage');
	const sharedImports = frameworkApiImportNames(ast, 'shared');
	const components = new Set(sameModuleComponentMap(ast).keys());
	return ast.body.flatMap((statement) => {
		if (statement.type === 'ImportDeclaration' || getComponentFunction(statement)) return [];
		const declaration = declaredBy(statement);
		if (
			declaration?.type !== 'VariableDeclaration' &&
			declaration?.type !== 'FunctionDeclaration' &&
			declaration?.type !== 'ClassDeclaration'
		)
			return [];
		// A component is no value here, so another name for one is not module code either.
		if (declaration.type === 'VariableDeclaration' && renamedComponent(declaration, components))
			return [];
		// A shared() definition is graph data, not module code: its factory ships
		// as payload nodes, so the authored call never reaches emitted source.
		if (isSharedDefinitionDeclaration(declaration, sharedImports)) return [];
		const lowered = lowerModuleStorageDeclaration(declaration, source, storageImports);
		// A carry splices declarations ahead of `(expression)`, which a semicolon-less one would call.
		const sourceText =
			declaration.type === 'VariableDeclaration' &&
			lowered &&
			!lowered.trimEnd().endsWith(';')
				? `${lowered};`
				: lowered;
		return sourceText ? [{ names: declaredNames(declaration), source: sourceText, start: declaration.start }] : [];
	});
}

function declaredBy(statement: ProgramStatement): ProgramStatement | null {
	return statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement;
}

/**
 * Module-level exported functions whose body resolves a shared() definition this
 * file declares.
 *
 * `moduleScopeDeclarations` carries such a function into the emitted symbol
 * modules with its `export` keyword removed, which is right for an ordinary
 * helper and wrong here twice over. The export is what a consumer imports, and
 * dropping it silently changes what this module publishes; and the copy that
 * does survive could not run anyway, because the shared() declaration it calls
 * is excluded from the carry (its factory ships as payload nodes, not as code)
 * and the runtime resolves only graph-kind properties. So the carried function
 * names a resolver that is not there.
 *
 * Reported rather than repaired: which of the two the author meant — a part the
 * family publishes, or a plain helper that takes the instance as an argument —
 * is not something this seam can decide.
 */
export type ExportedSharedResolvingFunction = {
	readonly name: string;
	readonly definitionName: string;
};

const exportedSharedResolvingFunctionsMemo =
	createSourceMemo<ReadonlyArray<ExportedSharedResolvingFunction>>();

export function exportedSharedResolvingFunctions(
	source: string,
	filename: string,
): ReadonlyArray<ExportedSharedResolvingFunction> {
	return exportedSharedResolvingFunctionsMemo(filename, source, () =>
		collectExportedSharedResolvingFunctions(source, filename),
	);
}

function collectExportedSharedResolvingFunctions(
	source: string,
	filename: string,
): ReadonlyArray<ExportedSharedResolvingFunction> {
	const ast = parseModule(source, filename);
	const sharedImports = frameworkApiImportNames(ast, 'shared');
	if (sharedImports.size === 0) return [];

	const definitionNames = new Set<string>();
	for (const statement of ast.body) {
		const declaration = declaredBy(statement);
		if (declaration && isSharedDefinitionDeclaration(declaration, sharedImports)) {
			for (const name of declaredNames(declaration)) definitionNames.add(name);
		}
	}
	if (definitionNames.size === 0) return [];

	return ast.body.flatMap((statement) => {
		// A component is not a plain function: its body is where resolving a
		// shared() definition is the supported, working shape.
		if (statement.type !== 'ExportNamedDeclaration' || getComponentFunction(statement))
			return [];
		const { declaration } = statement;
		if (!declaration) return [];
		const bodies = functionBodiesOf(declaration);
		if (bodies.length === 0) return [];

		const names = declaredNames(declaration);
		return bodies.flatMap((body) => {
			const definitionName = resolvedSharedDefinitionName(body, definitionNames);
			return definitionName && names[0] ? [{ name: names[0], definitionName }] : [];
		});
	});
}

/** The function bodies an exported declaration introduces, if it introduces any. */
function functionBodiesOf(declaration: Declaration): ReadonlyArray<Node> {
	const functions =
		declaration.type === 'VariableDeclaration'
			? declaration.declarations.map((declarator) => declarator.init)
			: [declaration];
	return functions.flatMap((fn) => (isFunctionNode(fn) && fn.body ? [fn.body] : []));
}

/** The first shared() definition this body calls to resolve an instance. */
function resolvedSharedDefinitionName(
	body: Node,
	definitionNames: ReadonlySet<string>,
): string | null {
	let found: string | null = null;
	const visit = (node: Node): void => {
		if (found) return;
		if (node.type === 'CallExpression') {
			const callName = getIdentifierName(node.callee);
			if (callName && definitionNames.has(callName)) {
				found = callName;
				return;
			}
		}
		for (const child of childNodes(node)) visit(child);
	};
	visit(body);
	return found;
}

function declaredNames(declaration: ProgramStatement): ReadonlyArray<string> {
	if (declaration.type === 'VariableDeclaration') {
		return declaration.declarations.flatMap((declarator) =>
			patternIdentifiers(declarator.id).map((name) => name.name),
		);
	}
	const name = 'id' in declaration ? getIdentifierName(declaration.id) : null;
	return name ? [name] : [];
}

function frameworkApiImportNames(ast: Program, apiName: string): ReadonlySet<string> {
	const names = new Set<string>();
	for (const statement of ast.body) {
		if (statement.type !== 'ImportDeclaration' || statement.source.value !== '@markless/core')
			continue;
		for (const specifier of statement.specifiers) {
			if (specifier.type === 'ImportSpecifier' && getIdentifierName(specifier.imported) === apiName)
				names.add(specifier.local.name);
		}
	}
	return names;
}

function isSharedDefinitionDeclaration(
	declaration: ProgramStatement,
	sharedImports: ReadonlySet<string>,
): boolean {
	if (declaration.type !== 'VariableDeclaration' || sharedImports.size === 0) return false;
	return declaration.declarations.every(({ init }) => {
		if (init?.type !== 'CallExpression') return false;
		const callName = getIdentifierName(init.callee);
		return !!callName && sharedImports.has(callName);
	});
}

function lowerModuleStorageDeclaration(
	declaration: Declaration,
	source: string,
	storageImports: ReadonlySet<string>,
): string {
	const declarationSource = expressionSource(declaration, source);
	if (
		declaration.type !== 'VariableDeclaration' ||
		(declaration.kind !== 'const' && declaration.kind !== 'let')
	) {
		return declarationSource;
	}

	const replacements = declaration.declarations.flatMap(({ init }) => {
		if (init?.type !== 'CallExpression') return [];
		const callName = getIdentifierName(init.callee);
		if (!callName || !storageImports.has(callName)) return [];
		// storage(fallback) — derived key, single arg is the fallback.
		// storage(key, fallback) — explicit verbatim key, second arg is the fallback.
		const args = init.arguments;
		const explicit = args.length >= 2;
		const key = explicit ? args[0] : undefined;
		const fallback = explicit ? args[1] : args[0];
		if (
			(explicit && (key?.type !== 'Literal' || typeof key.value !== 'string')) ||
			fallback?.type !== 'Literal' ||
			typeof fallback.value !== 'string'
		) {
			return [];
		}
		return [
			{
				start: init.start - declaration.start,
				end: init.end - declaration.start,
				value: expressionSource(fallback, source),
			},
		];
	});

	return replacements
		.sort((left, right) => right.start - left.start)
		.reduce(
			(text, replacement) =>
				`${text.slice(0, replacement.start)}${replacement.value}${text.slice(replacement.end)}`,
			declarationSource,
		);
}

/** The props a component's tests see: a callback prop is a function there exactly when its caller handed one. */
export function propsWithGivenCallbacks(
	props: string,
	callbackTests: ReadonlyArray<string> | undefined,
): string | undefined {
	if (!callbackTests?.length) return undefined;
	const given = callbackTests.map((name) => {
		const key = JSON.stringify(name);
		return `...(${props}?.${SSR_CALLBACKS_PROP_NAME}?.[${key}] && { ${key}: Function.prototype })`;
	});
	return `{ ...${props}, ${given.join(', ')} }`;
}

export function destructureProps(
	propNames: ReadonlyArray<string>,
	component: FunctionNode,
	source: string,
	filename = 'module.tsui',
	callbackTests: ReadonlyArray<string> = [],
): string | null {
	if (propNames.length === 0) return null;
	const param = component.params[0];
	const props = propsWithGivenCallbacks('marklessSsrProps', callbackTests) ?? 'marklessSsrProps ?? {}';
	if (param?.type === 'Identifier') return `	const ${param.name} = ${props};`;
	if (param?.type !== 'ObjectPattern') {
		return `	const { ${propNames.join(', ')} } = ${props};`;
	}

	const bindings = param.properties.flatMap((property) => {
		if (property.type === 'RestElement') {
			const restName = getIdentifierName(property.argument);
			return restName ? [`...${restName}`] : [];
		}
		const { key, value } = property;
		// The authored default is re-emitted here, so the body local means what
		// JavaScript says it means for an omitted or explicitly undefined prop.
		const pattern = value.type === 'AssignmentPattern' ? value : undefined;
		const local = pattern ? pattern.left : value;
		const fallback = getIdentifierName(local) ?? getIdentifierName(key);
		if (!fallback) return [];
		const quotedKey = !property.computed && key.type === 'Literal' ? key.value : undefined;
		const defaultSource = pattern
			? ` = ${strippedExpressionSource(pattern.right, source, {
					filename,
					what: "a prop's authored default",
				})}`
			: '';
		if (typeof quotedKey === 'string' || typeof quotedKey === 'number') {
			return [`${JSON.stringify(quotedKey)}: ${fallback}${defaultSource}`];
		}
		if (
			!property.computed &&
			key.type === 'Identifier' &&
			local.type === 'Identifier' &&
			key.name !== local.name
		)
			return [`${key.name}: ${local.name}${defaultSource}`];
		return [`${fallback}${defaultSource}`];
	});
	return `	const { ${bindings.join(', ')} } = ${props};`;
}

// Page props live in the runtime graph under one cell, `prop:props`, however the
// parameter is written - destructured or taken whole under any name. Lazy
// symbol modules (async computed runners, event handlers) read captured props
// through that cell, so CSR mounts must seed it from the render props — during
// server render the runners run inline with props in closure scope instead.
export function componentPropCellId(component: FunctionNode): string | null {
	const type = component.params[0]?.type;
	return type === 'Identifier' || type === 'ObjectPattern' ? 'prop:props' : null;
}

export function hasPropDependentComputed(input: PublicRenderModuleInput): boolean {
	return input.protocolState.computed.some((computed) =>
		computed.dependencies?.some((dependency) => dependency.graphNodeId.startsWith('prop:')),
	);
}

export function staticHostLocators(input: PublicRenderModuleInput) {
	const rootChunkId = input.renderData.root?.templateId;
	const rootChunk = input.renderData.chunks.find((chunk) => chunk.id === rootChunkId);
	return (rootChunk?.hosts ?? []).map((host) => ({
		hostNodeId: host.hostNodeId,
		tagName: host.tagName,
		hostPath:
			host.coordinate.path[0] === 0 ? host.coordinate.path.slice(1) : host.coordinate.path,
	}));
}

export type ComponentReference = {
	readonly componentName: string;
	readonly importSource?: string;
	readonly importKind?: ComponentEdge['importKind'];
	readonly importedName?: string;
	readonly localName: string;
};

// A component name can repeat across modules, so an import is keyed by name and source.
export function componentReferenceKey(componentName: string, importSource?: string): string {
	return `${importSource ?? ''}\0${componentName}`;
}

export function edgeReferenceKey(edge: {
	readonly childComponentName: string;
	readonly importSource?: string;
}): string {
	return componentReferenceKey(edge.childComponentName, edge.importSource);
}

export function componentReferences(
	componentEdges: PublicRenderModuleInput['semanticGraph']['componentEdges'],
	localPrefix: string,
): ComponentReference[] {
	const references: ComponentReference[] = [];

	for (const edge of componentEdges) {
		if (
			references.some(
				(item) =>
					componentReferenceKey(item.componentName, item.importSource) ===
					edgeReferenceKey(edge),
			)
		)
			continue;
		references.push({
			componentName: edge.childComponentName,
			...(edge.importSource ? { importSource: edge.importSource } : {}),
			importKind: edge.importKind,
			importedName: edge.importedName,
			localName: `${localPrefix}${references.length}`,
		});
	}

	return references;
}

export function hasComponentImportSource(
	reference: ComponentReference,
): reference is ComponentReference & { readonly importSource: string } {
	return !!reference.importSource;
}

// Where a member tag's part sits relative to the module SURFACE (a compiled
// .tsui module's default export). A namespace or default import already names
// that surface, so only the authored dots remain; a named import spends its
// first segment on the imported name.
function memberTagSurfacePath(
	componentName: string,
	importKind: string | undefined,
	importedName: string | undefined,
): ReadonlyArray<string> {
	const property = memberTagPropertyPath(componentName);
	return importKind === 'named'
		? [importedName ?? memberTagRootName(componentName), ...property]
		: property;
}

export function emitComponentImport(
	imported: ComponentReference & { readonly importSource: string },
): string {
	const source = JSON.stringify(imported.importSource);
	if (isMemberTagName(imported.componentName)) {
		// A compiled .tsui module publishes no ES named exports: its components
		// hang off the default export, so reading the authored path off a
		// namespace or named binding resolves to nothing (MISSING_EXPORT for the
		// named shape). Import the surface and let the edge's declared part name
		// take the last segment through the same lookup the linked case uses.
		if (isTsrxComponentImport(imported.importSource)) {
			const enclosing = memberTagSurfacePath(
				imported.componentName,
				imported.importKind,
				imported.importedName,
			).slice(0, -1);
			if (enclosing.length === 0) return `import ${imported.localName} from ${source};`;
			const holder = `${imported.localName}Holder`;
			return `import ${holder} from ${source};\nconst ${imported.localName} = ${holder}.${enclosing.join('.')};`;
		}
		// A plain module really does publish the object the tag reads off.
		const holder = `${imported.localName}Holder`;
		const property = memberTagPropertyPath(imported.componentName).join('.');
		const binding =
			imported.importKind === 'namespace'
				? `import * as ${holder} from ${source};`
				: imported.importKind === 'named'
					? `import { ${imported.importedName ?? memberTagRootName(imported.componentName)} as ${holder} } from ${source};`
					: `import ${holder} from ${source};`;
		return `${binding}\nconst ${imported.localName} = ${holder}.${property};`;
	}
	if (imported.importKind === 'named' && !isTsrxComponentImport(imported.importSource)) {
		return `import { ${imported.importedName ?? imported.componentName} as ${imported.localName} } from ${source};`;
	}
	return `import ${imported.localName} from ${source};`;
}

export function sameModuleComponentMap(ast: Program): ReadonlyMap<string, FunctionNode> {
	const components = new Map<string, FunctionNode>();
	for (const statement of ast.body) {
		const component = getComponentFunction(statement);
		if (component) components.set(component.name, component.node);
	}
	return components;
}

export function componentEdgesFor(
	input: PublicRenderModuleInput,
	componentName: string,
): PublicRenderModuleInput['semanticGraph']['componentEdges'] {
	return input.semanticGraph.componentEdges
		.filter((edge) => edge.parentComponentName === componentName)
		.map((edge) => componentEdgeWithCaptureRouteHandoff(input, edge));
}

// Capture analysis resolves a child prop through its concrete component edge.
// Hand that route back to public rendering when the legacy semantic edge still
// points at the child's whole-props cell, so CSR and SSR compose the instance
// against the parent's live graph node.
function componentEdgeWithCaptureRouteHandoff(
	input: PublicRenderModuleInput,
	edge: ComponentEdge,
): ComponentEdge {
	return {
		...edge,
		props: edge.props.map((prop) => {
			if (prop.kind !== 'graph-reference') return prop;
			for (const symbol of input.captureAnalysis.extractedSymbols) {
				for (const slot of symbol.captureSlots) {
					if (
						slot.owner.componentName !== edge.childComponentName ||
						slot.propName !== prop.name
					)
						continue;
					const route = slot.routes.find(
						(candidate) =>
							candidate.kind === 'graph-reference' &&
							candidate.componentEdgeId === edge.id &&
							// A node a component further up owns reaches this edge through the parent's own props.
							candidate.ownerEdgeCount === undefined,
					);
					if (!route || route.kind !== 'graph-reference') continue;
					const pathLength = Math.max(0, route.path.length - slot.path.length);
					return {
						...prop,
						graphNodeId: route.graphNodeId,
						path: route.path.slice(0, pathLength),
					};
				}
			}
			return prop;
		}),
	};
}

export function isTsrxComponentImport(importSource: string): boolean {
	return MARKLESS_SOURCE_ID.test(importSource);
}

// WHICH component of an imported .tsui module's surface composes at this edge.
// A named import says it outright. A namespace member tag (<parts.Card />) asks
// the same question with different spelling, and the linker already answered it
// by resolving the dotted tag to a concrete component — without this the edge
// falls back to the module's root, so <parts.Badge /> silently renders <Card />.
// A tag still spelled dotted was never linked, so nothing resolved it for us -
// but the surface it composes is still a compiled .tsui module, whose parts live
// on the default export's component map rather than on ES named exports. Naming
// its last segment here is what turns the deferred tag into the same lookup the
// linked case makes; the import binding takes only the segments enclosing it.
// Undefined means "this module's own root", which is what a default import composes.
export function edgeDeclaredComponentName(edge: {
	readonly childComponentName: string;
	readonly importKind?: string;
	readonly importSource?: string;
	readonly importedName?: string;
}): string | undefined {
	if (!edge.importSource || !isTsrxComponentImport(edge.importSource)) return undefined;
	if (isMemberTagName(edge.childComponentName))
		return (
			memberTagSurfacePath(edge.childComponentName, edge.importKind, edge.importedName).at(
				-1,
			) ?? undefined
		);
	if (edge.importKind !== 'named' && edge.importKind !== 'namespace') return undefined;
	return edge.importedName ?? edge.childComponentName;
}

export function publicRenderValueImports(
	moduleImports: ReadonlyArray<SemanticModuleImport>,
	componentEdges: PublicRenderModuleInput['semanticGraph']['componentEdges'],
	// Surviving module scope may still name a component import (a parts object).
	moduleScopeSource = '',
): ReadonlyArray<SemanticModuleImport> {
	const componentLocalNames = new Set(componentEdges.map((edge) => edge.childComponentName));
	return valueModuleImports(moduleImports).filter(
		(moduleImport) =>
			!componentLocalNames.has(moduleImport.localName) ||
			mentionsName(moduleScopeSource, moduleImport.localName),
	);
}

export function emitValueImport(moduleImport: SemanticModuleImport): string {
	const source = JSON.stringify(moduleImport.source);
	if (moduleImport.kind === 'named') {
		const importedName = moduleImport.importedName ?? moduleImport.localName;
		return importedName === moduleImport.localName
			? `import { ${importedName} } from ${source};`
			: `import { ${importedName} as ${moduleImport.localName} } from ${source};`;
	}
	if (moduleImport.kind === 'namespace') {
		return `import * as ${moduleImport.localName} from ${source};`;
	}
	return `import ${moduleImport.localName} from ${source};`;
}

export function stateEntries(
	input: PublicRenderModuleInput,
	cellIndexes?: ReadonlyArray<number>,
): string[] {
	return input.protocolState.cells.flatMap((cell, index) => {
		if (cell.value === undefined) return [];
		if (cellIndexes && !cellIndexes.includes(index)) return [];
		const value = deserializeGraphValue(cell.value as SerializedGraphPayload);
		return `	[${JSON.stringify(cell.graphNodeId)}, ${jsonSourceWithNonFiniteNumbers(value) ?? 'undefined'}]`;
	});
}

export function objectPropertyName(name: string): string {
	return isIdentifierName(name) ? name : JSON.stringify(name);
}

export function joinSsrExpressions(parts: ReadonlyArray<string>): string {
	const filtered = parts.filter((part) => part !== '""' && part !== JSON.stringify(''));
	if (filtered.length === 0) return '""';
	return filtered.join(' + ');
}

export function componentPropNames(component: FunctionNode | undefined): string[] {
	const param = component?.params[0];
	if (param?.type === 'Identifier') return [param.name];
	if (param?.type !== 'ObjectPattern') return [];

	return param.properties.flatMap((property) => {
		// A rest binding names the remaining props, so it is a render-scope name too.
		if (property.type === 'RestElement') {
			const name = getIdentifierName(property.argument);
			return name ? [name] : [];
		}
		const { key, value } = property;
		const local = value.type === 'AssignmentPattern' ? value.left : value;
		const name = getIdentifierName(local) ?? getIdentifierName(key);
		return name ? [name] : [];
	});
}

// A shared() graph and a persisted storage slot are page-space by design: they
// belong to the page, never to one composed component instance.
export function isPageSpaceGraphNodeId(graphNodeId: string): boolean {
	return graphNodeId.startsWith('shared:') || graphNodeId.startsWith('storage:');
}

/** Whether a node is one for the whole page: shared() or storage(), but not a widget's own. */
export function sharedPageNodes(
	input: PublicRenderModuleInput,
): (graphNodeId: string) => boolean {
	const subtreeDefinitionIds = new Set(
		input.semanticGraph.sharedDefinitions.flatMap((definition) =>
			definition.scope === 'subtree' ? [definition.id] : [],
		),
	);
	return (graphNodeId) =>
		isPageSpaceGraphNodeId(graphNodeId) &&
		!subtreeDefinitionIds.has(graphNodeId.slice(0, graphNodeId.lastIndexOf('/')));
}

/**
 * The collection every `@for` in a set of chunks reads.
 *
 * A repeat slot carries no residue - it names the repeat, and the repeat record
 * names the node - so a component whose only read of a cell is through a `@for`
 * collection is invisible to the slot walk above. It seeds nothing, and the
 * collection derives from an undefined cell on the served page.
 */
export function repeatCollectionGraphNodeIds(
	chunks: PublicRenderModuleInput['renderData']['chunks'],
	repeats: PublicRenderModuleInput['renderData']['repeats'],
): ReadonlyArray<string> {
	return chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => {
			if (slot.kind !== 'repeat') return [];
			const collection = repeats.find(
				(candidate) => candidate.repeatId === slot.repeatId,
			)?.collectionGraphNodeId;
			return collection ? [collection] : [];
		}),
	);
}

function chunkGraphNodeIds(
	chunks: PublicRenderModuleInput['renderData']['chunks'],
): ReadonlyArray<string> {
	return chunks.flatMap((chunk) =>
		chunk.slots.flatMap((slot) => {
			const residueIds =
				'residue' in slot && slot.residue.kind === 'graph-read'
					? [slot.residue.graphNodeId]
					: [];
			return slot.kind === 'dynamic-host'
				? [
						...residueIds,
						...slot.attributeSlots.flatMap((attribute) =>
							attribute.residue.kind === 'graph-read'
								? [attribute.residue.graphNodeId]
								: [],
						),
					]
				: residueIds;
		}),
	);
}

// The initial values one component seeds its render from. An id only one
// binding spells stays available to every component of the module; an id two
// same-module components both spell resolves positionally, so each component
// seeds the initial value it actually declared.
export function componentOwnedInitialValues(
	input: PublicRenderModuleInput,
	componentName: string,
	rootComponentName: string,
): PublicRenderModuleInput['renderData']['initialValues'] {
	const declaringOwners = new Map<string, string[]>();
	for (const binding of input.semanticGraph.graphBindings) {
		if (!binding.componentName) continue;
		const owners = declaringOwners.get(binding.id);
		if (owners) owners.push(binding.componentName);
		else declaringOwners.set(binding.id, [binding.componentName]);
	}
	const spellings = new Map<string, number>();
	for (const initial of input.renderData.initialValues) {
		spellings.set(initial.graphNodeId, (spellings.get(initial.graphNodeId) ?? 0) + 1);
	}
	const position = new Map<string, number>();
	return input.renderData.initialValues.filter((initial) => {
		const index = position.get(initial.graphNodeId) ?? 0;
		position.set(initial.graphNodeId, index + 1);
		if ((spellings.get(initial.graphNodeId) ?? 0) < 2) return true;
		const owners = declaringOwners.get(initial.graphNodeId);
		return (owners?.[index] ?? rootComponentName) === componentName;
	});
}

// Every payload node one component declares: its own state()/computed()
// bindings, the props cell it destructures, and the template expressions its
// own chunks read. The page root additionally keeps page-space nodes and any
// node no same-module component claimed, so nothing is dropped. Positions, not
// ids: two components of one module may each declare the same state name.
export function componentOwnedStateNodes(
	input: PublicRenderModuleInput,
	componentName: string,
	rootComponentName: string,
): {
	readonly cellIndexes: ReadonlyArray<number>;
	readonly computedIndexes: ReadonlyArray<number>;
	readonly seedCellIndexes: ReadonlyArray<number>;
	readonly sharedSeedIndexes?: ReadonlyArray<number>;
} {
	const owner = payloadNodeOwners(input, rootComponentName);
	// Every resolver of an unseeded widget family carries its cells, so a page
	// that renders no designated root still has them; the emitted mark is what
	// keeps the extra carriers from composing as roots of their own.
	const fallbacks = widgetFallbackComponents(input);
	const carriesFallbackCells = (graphNodeId: string) =>
		fallbacks
			.get(graphNodeId.slice(0, graphNodeId.lastIndexOf('/')))
			?.includes(componentName) ?? false;
	// A page-space node the component only reads stays owned by the page, but its
	// value must still seed this component's render — including a node it reaches
	// only through a shared computed it derives.
	const ownChunks = input.renderData.chunks.filter(
		(chunk) => chunk.componentName === componentName,
	);
	const readGraphNodeIds = graphReadClosure(
		[
			...chunkGraphNodeIds(ownChunks),
			...repeatCollectionGraphNodeIds(ownChunks, input.renderData.repeats),
		],
		input.semanticGraph,
	);
	// The module root may not be on the page, so a component reading a node no widget roots carries it too.
	const isSharedPageNode = sharedPageNodes(input);
	const usedGraphNodeIds = graphReadClosure(
		exportedComponentUses(input, componentName),
		input.semanticGraph,
	);
	// The server also works out what the component's own handlers read, whoever carries the record.
	const seededGraphNodeIds = graphReadClosure(
		componentUses(input, new Set([componentName])),
		input.semanticGraph,
	);
	const readsPageNode = (graphNodeId: string) =>
		isSharedPageNode(graphNodeId) &&
		(readGraphNodeIds.has(graphNodeId) || usedGraphNodeIds.has(graphNodeId));
	const cellIndexes = input.protocolState.cells.flatMap((cell, index) =>
		owner.cells[index] === componentName ||
		carriesFallbackCells(cell.graphNodeId) ||
		readsPageNode(cell.graphNodeId)
			? [index]
			: [],
	);
	// An adopted family's nodes are owned by no component here, which is what
	// keeps a part from composing as a second root of it. A computed record
	// carries no such identity, and without one somewhere the chain never
	// re-derives - so the components that RENDER the value carry it, and an
	// outermost adopter, which is the only instance of the family on the page,
	// is one of them.
	const adopted = adoptedWidgetDefinitionIds(input);
	// An importer-rooted family's carriers are parts in this module, so one that renders its computed carries it too.
	const importerRooted = new Set(
		input.semanticGraph.sharedDefinitions.flatMap((definition) =>
			definition.rootedByImporters === true ? [definition.id] : [],
		),
	);
	const rendersAdoptedComputed = (graphNodeId: string, index: number) => {
		const definitionId = graphNodeId.slice(0, graphNodeId.lastIndexOf('/'));
		return (
			owner.computed[index] !== componentName &&
			(adopted.has(definitionId)
				? owner.computed[index] === undefined
				: importerRooted.has(definitionId) && carriesFallbackCells(graphNodeId)) &&
			readGraphNodeIds.has(graphNodeId)
		);
	};
	return {
		cellIndexes,
		computedIndexes: input.protocolState.computed.flatMap((computed, index) =>
			owner.computed[index] === componentName ||
			// Its reader is where an async value's answer is known, a widget's too: a computed record roots nothing.
			(computed.async === true &&
				isPageSpaceGraphNodeId(computed.graphNodeId) &&
				readGraphNodeIds.has(computed.graphNodeId)) ||
			(computed.async === false &&
				isSharedPageNode(computed.graphNodeId) &&
				usedGraphNodeIds.has(computed.graphNodeId)) ||
			rendersAdoptedComputed(computed.graphNodeId, index)
				? [index]
				: [],
		),
		seedCellIndexes: input.protocolState.cells.flatMap((cell, index) =>
			cellIndexes.includes(index) ||
			(isPageSpaceGraphNodeId(cell.graphNodeId) &&
				(readGraphNodeIds.has(cell.graphNodeId) || seededGraphNodeIds.has(cell.graphNodeId)))
				? [index]
				: [],
		),
		...(input.protocolState.sharedSeeds?.length
			? { sharedSeedIndexes: componentSharedSeedIndexes(input, componentName) }
			: {}),
	};
}

// What an exported component and the private ones it renders show, and what their handlers read and write.
function exportedComponentUses(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<string> {
	const { components, componentEdges } = input.semanticGraph;
	const exported = new Set(
		components.flatMap((component) => (component.exportName ? [component.name] : [])),
	);
	if (!exported.has(componentName)) return [];
	const rendered = new Set([componentName]);
	for (const name of rendered)
		for (const edge of componentEdges)
			if (
				edge.parentComponentName === name &&
				!edge.importSource &&
				!exported.has(edge.childComponentName)
			)
				rendered.add(edge.childComponentName);
	return componentUses(input, rendered);
}

function componentUses(
	input: PublicRenderModuleInput,
	componentNames: ReadonlySet<string>,
): ReadonlyArray<string> {
	const { componentEdges } = input.semanticGraph;
	const chunks = input.renderData.chunks.filter((chunk) =>
		componentNames.has(chunk.componentName),
	);
	const hosts = new Set(chunks.flatMap((chunk) => chunk.hosts.map((host) => host.hostNodeId)));
	const edges = new Set(
		componentEdges.flatMap((edge) =>
			componentNames.has(edge.parentComponentName) ? [edge.id] : [],
		),
	);
	const handled = input.symbolResolver.symbols.flatMap((symbol) =>
		(symbol.kind === 'event-handler' && hosts.has(symbol.hostNodeId)) ||
		(symbol.kind === 'callback-prop' && edges.has(symbol.componentEdgeId))
			? [...(symbol.reads ?? []), ...(symbol.writes ?? [])].map(
					(access) => access.graphNodeId,
				)
			: [],
	);
	return [
		...handled,
		...chunkGraphNodeIds(chunks),
		...repeatCollectionGraphNodeIds(chunks, input.renderData.repeats),
	];
}

/** The node positions `marklessSelectStateNodes` keeps for one component, as emitted arguments. */
export function selectedStateNodeArguments(owned: {
	readonly cellIndexes: ReadonlyArray<number>;
	readonly computedIndexes: ReadonlyArray<number>;
	readonly sharedSeedIndexes?: ReadonlyArray<number>;
}): string {
	const seeds = owned.sharedSeedIndexes ? [owned.sharedSeedIndexes] : [];
	return [owned.cellIndexes, owned.computedIndexes, ...seeds]
		.map((indexes) => JSON.stringify(indexes))
		.join(', ');
}

// A seed follows the props of the component whose body writes it, so only that component carries it.
function componentSharedSeedIndexes(
	input: PublicRenderModuleInput,
	componentName: string,
): ReadonlyArray<number> {
	const writers = new Map(
		input.symbolResolver.symbols.flatMap((symbol) =>
			symbol.kind === 'shared-seed' ? [[symbol.id, symbol.componentName] as const] : [],
		),
	);
	return (input.protocolState.sharedSeeds ?? []).flatMap((seed, index) =>
		writers.get(seed.deriveSymbolId) === componentName ? [index] : [],
	);
}

// Every graph node a set of reads reaches, following each computed to what it
// derives from. A component that renders a computed must seed the cells that
// computed reads, even when its own markup never names them.
function graphReadClosure(
	graphNodeIds: ReadonlyArray<string>,
	semanticGraph: PublicRenderModuleInput['semanticGraph'],
): ReadonlySet<string> {
	const reached = new Set<string>();
	const queue = [...graphNodeIds];
	while (queue.length > 0) {
		const graphNodeId = queue.pop();
		if (graphNodeId === undefined || reached.has(graphNodeId)) continue;
		reached.add(graphNodeId);
		const binding = semanticGraph.graphBindings.find(
			(candidate) => candidate.id === graphNodeId,
		);
		for (const dependency of binding?.dependencies ?? []) queue.push(dependency.graphNodeId);
	}
	return reached;
}

// The declaring component of every payload node, aligned with the payload's own
// cell and computed order. A duplicated id is resolved positionally: the Nth
// binding spelling that id owns the Nth node spelling it.
type PayloadNodeOwners = {
	readonly cells: ReadonlyArray<string | undefined>;
	readonly computed: ReadonlyArray<string | undefined>;
};

// `componentOwnedStateNodes` asks this once per component from three emit sites,
// and the answer does not depend on which component asked. Held against the
// input so it cannot outlive the compile it describes.
const payloadNodeOwnersByInput = new WeakMap<
	PublicRenderModuleInput,
	Map<string, PayloadNodeOwners>
>();

function payloadNodeOwners(
	input: PublicRenderModuleInput,
	rootComponentName: string,
): PayloadNodeOwners {
	let byRoot = payloadNodeOwnersByInput.get(input);
	if (!byRoot) {
		byRoot = new Map<string, PayloadNodeOwners>();
		payloadNodeOwnersByInput.set(input, byRoot);
	}
	const memoized = byRoot.get(rootComponentName);
	if (memoized) return memoized;
	const owners = resolvePayloadNodeOwners(input, rootComponentName);
	byRoot.set(rootComponentName, owners);
	return owners;
}

function resolvePayloadNodeOwners(
	input: PublicRenderModuleInput,
	rootComponentName: string,
): PayloadNodeOwners {
	const ast = ownedProgram(input, input.source.source, input.source.filename);
	const componentMap = sameModuleComponentMap(ast);
	const chunkOwner = new Map<string, string>();
	for (const component of input.semanticGraph.components) {
		const propCell = componentMap.get(component.name);
		const propCellId = propCell ? componentPropCellId(propCell) : null;
		if (propCellId && !chunkOwner.has(propCellId)) chunkOwner.set(propCellId, component.name);
		for (const graphNodeId of chunkGraphNodeIds(
			input.renderData.chunks.filter((chunk) => chunk.componentName === component.name),
		)) {
			if (!chunkOwner.has(graphNodeId)) chunkOwner.set(graphNodeId, component.name);
		}
	}
	// Rebuilt per pass: the cells and the computed each resolve duplicate ids from
	// a full queue, so a cell spelling an id a computed also spells cannot drain
	// the declarations the computed pass still needs.
	const declaringComponents = (): Map<string, string[]> => {
		const pending = new Map<string, string[]>();
		for (const binding of input.semanticGraph.graphBindings) {
			if (!binding.componentName) continue;
			const queue = pending.get(binding.id);
			if (queue) queue.push(binding.componentName);
			else pending.set(binding.id, [binding.componentName]);
		}
		return pending;
	};
	// A branch-condition computed is read by the branch record, not by any chunk
	// slot, so chunk ownership cannot see it. The component whose arms the branch
	// decides declares it.
	const branchOwner = new Map<string, string>();
	for (const branch of input.renderData.branches) {
		const graphNodeId = branch.testComputedGraphNodeId;
		if (graphNodeId === undefined || branchOwner.has(graphNodeId)) continue;
		const armChunk = input.renderData.chunks.find((chunk) =>
			branch.armChunkIds.includes(chunk.id),
		);
		if (armChunk) branchOwner.set(graphNodeId, armChunk.componentName);
	}
	// A joined text derive is read by its DOM update, not by a chunk slot, so the component rendering the text declares it.
	const textOwner = new Map<string, string>();
	for (const read of input.semanticGraph.templateReads)
		if (
			read.target.kind === 'text' &&
			read.computedGraphNodeId &&
			read.componentName &&
			!textOwner.has(read.computedGraphNodeId)
		)
			textOwner.set(read.computedGraphNodeId, read.componentName);
	// A computed minted for a component-edge prop is read by the edge, not a chunk slot.
	const edgeOwner = new Map<string, string>();
	for (const edge of input.semanticGraph.componentEdges)
		for (const prop of edge.props)
			if (
				prop.kind === 'graph-reference' &&
				prop.graphBindingKind === 'computed' &&
				!edgeOwner.has(prop.graphNodeId)
			)
				edgeOwner.set(prop.graphNodeId, edge.parentComponentName);
	// A subtree-scoped shared() graph is one instance per rendered widget, so its
	// nodes belong to the widget root, not the module root: that component's
	// composed instance path is the widget root.
	const widgetOwner = widgetRootComponents(input);
	// A widget family this module only imported is rooted where it was declared,
	// so `undefined` is the honest owner: no component here may claim its nodes.
	const adoptedWidgets = adoptedWidgetDefinitionIds(input);
	const resolveOwners = (
		graphNodeIds: ReadonlyArray<string>,
	): ReadonlyArray<string | undefined> => {
		const pending = declaringComponents();
		return graphNodeIds.map((graphNodeId) => {
			if (isPageSpaceGraphNodeId(graphNodeId)) {
				const definitionId = graphNodeId.slice(0, graphNodeId.lastIndexOf('/'));
				return (
					widgetOwner.get(definitionId) ??
					(adoptedWidgets.has(definitionId) ? undefined : rootComponentName)
				);
			}
			const queue = pending.get(graphNodeId);
			const declared = queue && queue.length > 1 ? queue.shift() : queue?.[0];
			return (
				declared ??
				chunkOwner.get(graphNodeId) ??
				branchOwner.get(graphNodeId) ??
				textOwner.get(graphNodeId) ??
				edgeOwner.get(graphNodeId) ??
				rootComponentName
			);
		});
	};
	return {
		cells: resolveOwners(input.protocolState.cells.map((cell) => cell.graphNodeId)),
		computed: resolveOwners(
			input.protocolState.computed.map((computed) => computed.graphNodeId),
		),
	};
}

type RenderDataChunk = PublicRenderModuleInput['renderData']['chunks'][number];

// The renderer maps a spread's camelCase keys only when handed the name table, which only a spreading module imports.
export function spreadsAttributes(chunks: ReadonlyArray<RenderDataChunk>): boolean {
	return chunks.some((chunk) =>
		chunk.slots.some(
			(slot) =>
				slot.kind === 'spread-attributes' ||
				(slot.kind === 'dynamic-host' &&
					slot.attributeSlots.some((attribute) => attribute.kind === 'spread')),
		),
	);
}

/** Whether the component puts its `{children}` in a select, itself or through one it hands them to. */
export function placesInSelect(input: PublicRenderModuleInput, componentName: string): boolean {
	return input.semanticGraph.moduleGraphInterface.render.components.some(
		(component) => component.componentName === componentName && component.childrenInSelect === true,
	);
}

/** Whether a select here is filled by other components, or an option here stands in another one's select. */
export function drawsSelectOptions(chunks: ReadonlyArray<RenderDataChunk>): boolean {
	return chunks.some((chunk) =>
		chunk.slots.some(
			(slot) =>
				('selectValue' in slot && !!slot.selectValue) ||
				(slot.kind === 'attribute' && !!slot.optionValue) ||
				(slot.kind === 'child-component' && slot.drawnInPlace),
		),
	);
}

// The chunks a slot renders inside itself.
function nestedChunkIds(slot: RenderDataChunk['slots'][number]): ReadonlyArray<string> {
	switch (slot.kind) {
		case 'repeat':
			return [
				slot.rowTemplateId,
				...(slot.emptyTemplateId ? [slot.emptyTemplateId] : []),
			];
		case 'branch':
			return slot.armTemplateIds;
		case 'async':
			return Object.values(slot.armTemplateIds).filter((id): id is string => !!id);
		case 'dynamic-host':
			return [slot.childChunkId];
		case 'child-component':
			return slot.projectionChunkId ? [slot.projectionChunkId] : [];
		default:
			return [];
	}
}

// Each keyed row's @try is its own boundary, named by the rows it renders in.
export function rendersTryInRows(chunks: ReadonlyArray<RenderDataChunk>): boolean {
	const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
	const holdsTry = (chunkId: string, seen: Set<string>): boolean => {
		const chunk = byId.get(chunkId);
		if (!chunk || seen.has(chunkId)) return false;
		seen.add(chunkId);
		return chunk.slots.some(
			(slot) => slot.kind === 'async' || nestedChunkIds(slot).some((id) => holdsTry(id, seen)),
		);
	};
	return chunks.some((chunk) =>
		chunk.slots.some((slot) => slot.kind === 'repeat' && holdsTry(slot.rowTemplateId, new Set())),
	);
}

type ChildComponentSlot = Extract<RenderDataChunk['slots'][number], { readonly kind: 'child-component' }>;

// Whether a keyed row, or anything nested in it, holds such a component.
function rowHoldsComponent(
	chunks: ReadonlyArray<RenderDataChunk>,
	matches: (slot: ChildComponentSlot) => boolean,
): boolean {
	const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
	const holds = (chunkId: string, seen: Set<string>): boolean => {
		const chunk = byId.get(chunkId);
		if (!chunk || seen.has(chunkId)) return false;
		seen.add(chunkId);
		return chunk.slots.some(
			(slot) =>
				(slot.kind === 'child-component' && matches(slot)) ||
				nestedChunkIds(slot).some((id) => holds(id, seen)),
		);
	};
	return chunks.some((chunk) =>
		chunk.slots.some((slot) => slot.kind === 'repeat' && holds(slot.rowTemplateId, new Set())),
	);
}

// The owner files its records for the element a row's component spreads the props it was given onto by that component's edge.
export function spreadsInRows(
	chunks: ReadonlyArray<RenderDataChunk>,
	view: { readonly locators: ReadonlyArray<object> },
): boolean {
	const edgeIds = new Set(
		view.locators.flatMap((locator) => ('componentEdgeId' in locator ? [locator.componentEdgeId] : [])),
	);
	return edgeIds.size > 0 && rowHoldsComponent(chunks, (slot) => edgeIds.has(slot.componentEdgeId));
}

// A keyed row renders its projected elements under the row's segment, so the owner's records for them are filed per row; so
// are its records for the element a row's component spreads its props onto.
export function projectsElementsIntoRows(
	chunks: ReadonlyArray<RenderDataChunk>,
	view: { readonly locators: ReadonlyArray<object> },
): boolean {
	const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
	const placesElements = (chunkId: string, seen: Set<string>): boolean => {
		const chunk = byId.get(chunkId);
		if (!chunk || seen.has(chunkId)) return false;
		seen.add(chunkId);
		return (
			chunk.hosts.length > 0 ||
			chunk.slots.some(
				(slot) =>
					slot.kind === 'dynamic-host' ||
					nestedChunkIds(slot).some((id) => placesElements(id, seen)),
			)
		);
	};
	return (
		rowHoldsComponent(
			chunks,
			(slot) => !!slot.projectionChunkId && placesElements(slot.projectionChunkId, new Set()),
		) || spreadsInRows(chunks, view)
	);
}

/** The view a component's SSR composition starts from: per-row copies only where its rows project elements. */
export function ssrComposedPayloadView(
	input: PublicRenderModuleInput,
	componentName: string,
): string {
	return projectsElementsIntoRows(
		input.renderData.chunks.filter((chunk) => chunk.componentName === componentName),
		input.protocolView,
	)
		? 'marklessSsrRowQualifiedView(marklessSsrRendered.structure, payloadView, marklessSsrIdPrefix)'
		: 'payloadView';
}
