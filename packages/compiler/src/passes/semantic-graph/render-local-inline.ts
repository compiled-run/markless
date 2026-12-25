import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
} from '@markless/serializer';
import {
	childNodes,
	getIdentifierName,
	unwrapTypeAssertion,
	walkNode,
	type AnyNode,
} from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type { SemanticGraphDependency } from '../../artifacts.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import {
	graphBindingMap,
	graphMemberSource,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { patternIdentifiers } from './collect-aliases.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { isClassInstanceValue } from './collect-state.ts';
import { collectExpressionReads, readRoot, resolvedSymbolAt } from './collect-expressions.ts';
import {
	isCompositeTemplateExpression,
	memberReadPath,
	mintTemplateExpressionComputed,
	joinReadSources,
	pureCompositeReadSources,
	staticMemberName,
	type CompositeReadOptions,
	type GraphReadSource,
} from './composite-reads.ts';
import {
	handlerReadsRenderLocalDiagnostic,
	handlerWritesRenderLocalDiagnostic,
} from './diagnostics.ts';
import { rebuiltLocalWrite } from './rebuilt-local-writes.ts';
import { findSharedInstance, resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { repeatRowBindsName } from './collect-repeat.ts';
import { patternPaths } from './repeat-item-binding.ts';
import { getCallName, getFrameworkApiForCall, isFrameworkApiName } from './imports.ts';
import { ownedModuleAst } from './shared-ast.ts';
import type { WalkState } from './types.ts';

/**
 * An expression that reads component-body locals, rewritten so it reads none: each
 * `const` local recomputable from module values, props, and graph reads is replaced by
 * its own defining expression. A browser symbol has no component body to find the
 * local in, so this is the only form of the expression it can run.
 */
export type RenderLocalInline =
	| {
			readonly kind: 'inlined';
			readonly source: string;
			// The defining expressions spliced in; their graph reads are the expression's too.
			readonly definitions: ReadonlyArray<AnyNode>;
			readonly names: ReadonlySet<string>;
			// `@catch (error, reset)` reset bindings left free, with the boundary each resets.
			readonly catchResets: ReadonlyMap<string, string>;
			// `@catch (error)` error bindings left free, with the boundary whose error each names.
			readonly catchErrors: ReadonlyMap<string, string>;
			// `error instanceof X` tests on such a binding.
			readonly catchErrorInstanceofs: ReadonlyArray<AnyNode>;
			readonly catchErrorFields: CatchErrorFields;
	  }
	| { readonly kind: 'row-item'; readonly name: string }
	| { readonly kind: 'render-local'; readonly name: string }
	| {
			readonly kind: 'writes-render-local';
			readonly name: string;
			readonly write: string;
			readonly call: boolean;
	  }
	| {
			readonly kind: 'stateful-factory';
			readonly name: string;
			readonly why: string;
			readonly rewrite: string;
	  };

/** The field each read of a `@catch (error)` binding takes, `null` where the whole error is used. */
export type CatchErrorFields = ReadonlyMap<string, ReadonlyArray<string | null>>;

type Replacement = { readonly start: number; readonly end: number; readonly text: string };

export function inlineRenderLocals(
	node: AnyNode,
	state: WalkState,
	// A function, class instance, or DOM node local is the capture pass's to refuse, by name.
	options: {
		readonly leaveCaptureOwned?: boolean;
		readonly leaveRowItems?: boolean;
		// A body function is spliced in as its own definition, as a `const` value is.
		readonly inlineFunctions?: boolean;
		// Only locals declared where this answers true are spliced; any other is left as written.
		readonly inlineOnly?: (declarationStart: number) => boolean;
		// A row or arm local that only renames a graph read is spliced too, as its name is in scope of no render body.
		readonly inlineAliases?: boolean;
		// A slot of a row or arm: a function declared there is spliced, as nothing else could supply it.
		readonly inlineNestedFunctions?: boolean;
		// A `@catch (error)` binding is left free, for the caller to read from the boundary's error cell.
		readonly catchErrors?: boolean;
	} = {},
): RenderLocalInline {
	const definitions: AnyNode[] = [];
	const names = new Set<string>();
	const catchResets = new Map<string, string>();
	const catchErrors = new Map<string, string>();
	const catchErrorInstanceofs: AnyNode[] = [];
	const catchErrorFields = new Map<string, Array<string | null>>();
	const catches = { catchResets, catchErrors, catchErrorInstanceofs, catchErrorFields };
	const result = inlineWithin(node, state, definitions, names, catches, new Set(), {
		leaveCaptureOwned: options.leaveCaptureOwned === true,
		leaveRowItems: options.leaveRowItems === true,
		inlineFunctions: options.inlineFunctions === true,
		inlineOnly: options.inlineOnly,
		inlineAliases: options.inlineAliases ?? !options.leaveCaptureOwned,
		inlineNestedFunctions: options.inlineNestedFunctions === true,
		catchErrors: options.catchErrors === true,
	});
	return 'source' in result
		? { kind: 'inlined', source: result.source, definitions, names, ...catches }
		: result;
}

function inlineWithin(
	node: AnyNode,
	state: WalkState,
	definitions: AnyNode[],
	names: Set<string>,
	catches: {
		readonly catchResets: Map<string, string>;
		readonly catchErrors: Map<string, string>;
		readonly catchErrorInstanceofs: AnyNode[];
		readonly catchErrorFields: Map<string, Array<string | null>>;
	},
	inlining: Set<number>,
	options: {
		readonly leaveCaptureOwned: boolean;
		readonly leaveRowItems: boolean;
		readonly inlineFunctions: boolean;
		readonly inlineOnly: ((declarationStart: number) => boolean) | undefined;
		readonly inlineAliases: boolean;
		readonly inlineNestedFunctions: boolean;
		readonly catchErrors: boolean;
	},
):
	| { readonly source: string; readonly freeNames: ReadonlySet<string> }
	| Exclude<RenderLocalInline, { readonly kind: 'inlined' }> {
	const source = expressionSource(node, state.source);
	if (typeof node.start !== 'number' || typeof node.end !== 'number' || source === null)
		return { kind: 'render-local', name: source ?? '' };
	const region = { start: node.start, end: node.end };
	const semantic = state.semantic();
	const replacements: Replacement[] = [];
	const freeNames = new Set<string>();
	const splicedNames = new Set<string>();
	const boundInside = new Set<string>();
	let refusal: Exclude<RenderLocalInline, { readonly kind: 'inlined' }> | null = null;
	let stateful: { readonly why: string; readonly rewrite: string } | null = null;

	const ancestors: AnyNode[] = [];
	const visit = (candidate: AnyNode, parent: AnyNode | null): void => {
		if (refusal) return;
		if (candidate.type === 'Identifier' && typeof candidate.start === 'number') {
			const name = getIdentifierName(candidate);
			const symbolId = name ? resolvedSymbolAt(semantic, candidate.start) : null;
			if (name && symbolId !== null) {
				const scopeId = semantic.bindings[symbolId]!.scope.id;
				const renamesRead = semantic.scopes[scopeId]!.kind !== 'module' && readsGraph(name, state);
				if (
					semantic.scopes[scopeId]!.node.start >= region.start &&
					semantic.scopes[scopeId]!.node.end <= region.end
				) {
					boundInside.add(name);
				} else if (
					options.inlineFunctions &&
					state.catchResetBoundaries.has(declarationStartOf(semantic, symbolId))
				) {
					const boundaryId = state.catchResetBoundaries.get(declarationStartOf(semantic, symbolId))!;
					const known = catches.catchResets.get(name);
					if (known !== undefined && known !== boundaryId) refusal = { kind: 'render-local', name };
					else {
						catches.catchResets.set(name, boundaryId);
						freeNames.add(name);
					}
				} else if (
					options.catchErrors &&
					state.catchErrorBoundaries.has(declarationStartOf(semantic, symbolId))
				) {
					const boundaryId = state.catchErrorBoundaries.get(declarationStartOf(semantic, symbolId))!;
					const known = catches.catchErrors.get(name);
					if (known !== undefined && known !== boundaryId) refusal = { kind: 'render-local', name };
					else {
						catches.catchErrors.set(name, boundaryId);
						freeNames.add(name);
						catches.catchErrorFields.set(name, [
							...(catches.catchErrorFields.get(name) ?? []),
							fieldReadOn(candidate, ancestors),
						]);
						if (parent?.type === 'BinaryExpression' && parent.operator === 'instanceof' && parent.left === candidate)
							catches.catchErrorInstanceofs.push(parent);
					}
				} else if (repeatRowBindsName(name, state)) {
					if (options.leaveRowItems) freeNames.add(name);
					else refusal = { kind: 'row-item', name };
				} else if (
					semantic.scopes[scopeId]!.kind === 'module' ||
					(renamesRead &&
						!(options.inlineAliases && inNestedTemplate(declarationStartOf(semantic, symbolId), state))) ||
					(options.inlineOnly &&
						!options.inlineOnly(
							semantic.bindings[symbolId]!.declarations[0]?.start ?? -1,
						))
				) {
					freeNames.add(name);
				} else {
					const local = classifyLocal(
						symbolId,
						name,
						state,
						options.inlineFunctions || options.inlineNestedFunctions,
					);
					if (renamesRead && local.kind !== 'definition') {
						freeNames.add(name);
					} else if (local.kind === 'definition' && local.named && inlining.has(symbolId)) {
						// A function declaration is spliced as a named function expression, which binds its own name.
					} else if (
						local.kind === 'graph' ||
						(local.kind === 'capture-owned' && options.leaveCaptureOwned) ||
						(local.kind === 'row-binding' && options.leaveRowItems)
					) {
						freeNames.add(name);
					} else if (local.kind === 'row-binding') {
						refusal = { kind: 'row-item', name };
					} else if (
						local.kind === 'definition' &&
						state.deviceTarget?.deviceObjectOf(local.init as never, state as never)
					) {
						// A device object belongs to its component; a handler uses that one, never a rebuilt copy.
						freeNames.add(name);
					} else if (local.kind !== 'definition' || inlining.has(symbolId)) {
						refusal = { kind: 'render-local', name };
					} else if (
						options.inlineFunctions &&
						(stateful = statefulFactoryCall(name, local.init, candidate, parent, state))
					) {
						refusal = { kind: 'stateful-factory', name, ...stateful };
					} else if (
						options.inlineFunctions &&
						!isFunctionNode(local.init) &&
						rebuiltLocalWrite(candidate, ancestors, local.init, state.source)
					) {
						const write = rebuiltLocalWrite(
							candidate,
							ancestors,
							local.init,
							state.source,
						)!;
						refusal = {
							kind: 'writes-render-local',
							name,
							write: write.source,
							call: write.call,
						};
					} else {
						const definition = local.init;
						definitions.push(definition);
						names.add(name);
						const inner = inlineWithin(
							definition,
							state,
							definitions,
							names,
							catches,
							new Set([...inlining, symbolId]),
							options,
						);
						const value =
							'source' in inner && local.pattern
								? patternValue(name, inner.source, local.pattern, state)
								: null;
						if (!('source' in inner)) {
							refusal = inner;
						} else if (local.pattern && value === null) {
							refusal = { kind: 'render-local', name };
						} else {
							const spliced = value ?? inner.source;
							for (const free of inner.freeNames) {
								freeNames.add(free);
								splicedNames.add(free);
							}
							const shorthand =
								parent?.type === 'Property' &&
								parent.shorthand === true &&
								parent.value === candidate;
							replacements.push({
								start: candidate.start,
								end:
									typeof candidate.end === 'number'
										? candidate.end
										: candidate.start + name.length,
								text: shorthand
									? `${name}: (${spliced})`
									: `(${spliced})`,
							});
						}
					}
				}
			}
		}
		// A shorthand property's key and value are one identifier; only the value reads it.
		ancestors.push(candidate);
		if (candidate.type === 'Property' && candidate.shorthand === true)
			visit(candidate.value as AnyNode, candidate);
		else for (const child of childNodes(candidate)) visit(child, candidate);
		ancestors.pop();
	};
	visit(node, null);
	if (refusal) return refusal;
	// A spliced definition must not have its names captured by a binding inside this expression.
	for (const name of splicedNames)
		if (boundInside.has(name)) return { kind: 'render-local', name };

	let text = source;
	for (const replacement of [...replacements].sort((left, right) => right.start - left.start))
		text =
			text.slice(0, replacement.start - region.start) +
			replacement.text +
			text.slice(replacement.end - region.start);
	return { source: text, freeNames };
}

// What a destructuring `const` gives one of its names, from the source of the value it takes apart.
function patternValue(name: string, value: string, pattern: AnyNode, state: WalkState): string | null {
	const path = patternPaths(pattern)?.find((alias) => alias.name === name)?.path;
	if (path) return path.reduce((source, key) => graphMemberSource(source, key), `(${value})`);
	let readsLocal = false;
	const names = new Set(patternIdentifiers(pattern).map((identifier) => identifier.start));
	const semantic = state.semantic();
	walkNode(pattern, (candidate) => {
		if (candidate.type !== 'Identifier' || typeof candidate.start !== 'number') return;
		if (names.has(candidate.start)) return;
		const symbolId = resolvedSymbolAt(semantic, candidate.start);
		if (symbolId !== null && semantic.bindings[symbolId]!.scope.kind !== 'module') readsLocal = true;
	});
	// A default that names another local has no scope to read it from here.
	return readsLocal ? null : `((${expressionSource(pattern, state.source)}) => ${name})(${value})`;
}

// `message` for the `error` of `(error as Error)?.message`.
function fieldReadOn(name: AnyNode, ancestors: ReadonlyArray<AnyNode>): string | null {
	let value = name;
	for (const ancestor of [...ancestors].reverse()) {
		if (ancestor.type === 'MemberExpression')
			return ancestor.object === value ? staticMemberName(ancestor) : null;
		if (
			ancestor.type !== 'ParenthesizedExpression' &&
			ancestor.type !== 'ChainExpression' &&
			unwrapTypeAssertion(ancestor) === ancestor
		)
			return null;
		value = ancestor;
	}
	return null;
}

function declarationStartOf(semantic: ReturnType<WalkState['semantic']>, symbolId: number): number {
	return semantic.bindings[symbolId]!.declarations[0]?.start ?? -1;
}

// The `@catch (error, reset)` reset a bare prop value such as `onRetry={reset}` names, if any.
export function resetRelay(
	expression: AnyNode,
	state: WalkState,
): { readonly name: string; readonly boundaryId: string } | undefined {
	if (expression.type !== 'Identifier' || typeof expression.start !== 'number') return undefined;
	const name = getIdentifierName(expression);
	if (!name) return undefined;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, expression.start);
	if (symbolId === null) return undefined;
	const boundaryId = state.catchResetBoundaries.get(declarationStartOf(semantic, symbolId));
	return boundaryId !== undefined ? { name, boundaryId } : undefined;
}

// The `@catch (error, reset)` reset bindings a function names, from the analyzer's resolved references.
export function catchResetUses(
	node: AnyNode,
	state: WalkState,
): ReadonlyArray<{ readonly name: string; readonly boundaryId: string }> {
	if (state.catchResetBoundaries.size === 0) return [];
	const uses = new Map<string, { readonly name: string; readonly boundaryId: string }>();
	walkNode(node, (candidate) => {
		const use = resetRelay(candidate, state);
		if (use) uses.set(use.name, use);
	});
	return [...uses.values()];
}

// A row, an arm and a nested `@{ ... }` have no body of their own in the render, so a slot
// reading a `const` declared in one carries that const's definition instead.
export function inlineNestedTemplateLocals(
	node: AnyNode,
	state: WalkState,
	inlineAliases = false,
): string | null {
	if (nestedTemplateScopes(state).length === 0) return null;
	const inlined = inlineRenderLocals(node, state, {
		leaveCaptureOwned: true,
		leaveRowItems: true,
		inlineAliases,
		inlineNestedFunctions: true,
		inlineOnly: (start) => inNestedTemplate(start, state),
	});
	return inlined.kind === 'inlined' && inlined.source !== expressionSource(node, state.source)
		? inlined.source
		: null;
}

/** An expression as the component's own body can evaluate it. */
export const bodyScopedSource = (node: AnyNode, state: WalkState): string =>
	inlineNestedTemplateLocals(node, state, true) ?? expressionSource(node, state.source);

/** An expression naming row or arm locals that rename graph reads, spelled as those reads; null when it names none. */
export function spliceNestedRenames(
	node: AnyNode,
	state: WalkState,
): { readonly source: string; readonly reads: ReadonlyArray<GraphReadSource> } | null {
	if (nestedTemplateScopes(state).length === 0) return null;
	const inlined = inlineRenderLocals(node, state, {
		leaveCaptureOwned: true,
		leaveRowItems: true,
		inlineAliases: true,
		inlineOnly: (start) => inNestedTemplate(start, state),
	});
	if (inlined.kind !== 'inlined' || inlined.definitions.length === 0) return null;
	return {
		source: inlined.source,
		reads: inlined.definitions.flatMap((definition) => collectGraphDependencies(definition, state)),
	};
}

const inNestedTemplate = (start: number, state: WalkState) =>
	nestedTemplateScopes(state).some((scope) => start >= scope.start && start < scope.end);

/** The computed a branch follows when its tests name a const of an arm; a row decides its own branches as it renders. */
export function nestedLocalTest(
	reads: ReadonlyArray<AnyNode>,
	indexOf: (sourceOf: (test: AnyNode, state: WalkState) => string | null) => string,
	state: WalkState,
): { readonly testComputedGraphNodeId?: string } {
	if (state.currentKeyedRepeatScopeIds.length > 0 || state.currentSharedDefinitionId) return {};
	const inlined = new Map(reads.map((read) => [read, inlineRenderLocals(read, state, { inlineNestedFunctions: true })]));
	const definitions: AnyNode[] = [];
	for (const read of inlined.values()) {
		if (read.kind !== 'inlined') return {};
		definitions.push(...read.definitions);
	}
	const sources = joinReadSources(
		[...reads, ...definitions].map((node) =>
			collectGraphDependencies(node, state).filter((read) => readsGraphRoot(read.source, state)),
		),
	)!;
	const indexSource = indexOf((test) => {
		const read = inlined.get(test);
		return read?.kind === 'inlined' ? read.source : null;
	});
	const minted = mintTemplateExpressionComputed(indexSource, sources, state);
	if (!minted) return {};
	for (const definition of new Set(definitions)) collectDefinitionReads(definition, state);
	return { testComputedGraphNodeId: minted.graphNodeId };
}

type Span = { readonly start: number; readonly end: number };
const nestedTemplateScopeCache = new WeakMap<WalkState, ReadonlyArray<Span>>();

// Every control-flow body, and every `@{ ... }` written among template children rather than as a function body.
function nestedTemplateScopes(state: WalkState): ReadonlyArray<Span> {
	const cached = nestedTemplateScopeCache.get(state);
	if (cached) return cached;
	const spans: Span[] = [];
	const add = (node: AnyNode | undefined) => {
		if (typeof node?.start === 'number' && typeof node.end === 'number')
			spans.push({ start: node.start, end: node.end });
	};
	walkNode(ownedModuleAst(state, state.source, state.filename), (candidate) => {
		if (candidate.type === 'JSXForExpression') {
			add(candidate.body as AnyNode | undefined);
			add(candidate.empty as AnyNode | undefined);
		}
		if (candidate.type === 'JSXIfExpression') {
			add(candidate.consequent as AnyNode | undefined);
			add(candidate.alternate as AnyNode | undefined);
		}
		if (candidate.type === 'JSXSwitchExpression')
			for (const switchCase of (candidate.cases as AnyNode[] | undefined) ?? [])
				add(switchCase);
		if (candidate.type === 'JSXTryExpression') {
			add(candidate.block as AnyNode | undefined);
			add(candidate.pending as AnyNode | undefined);
			add((candidate.handler as AnyNode | undefined)?.body as AnyNode | undefined);
		}
		if (!Array.isArray(candidate.children)) return;
		for (const child of candidate.children as AnyNode[])
			if (child?.type === 'JSXCodeBlock') add(child);
	});
	nestedTemplateScopeCache.set(state, spans);
	return spans;
}

/**
 * A handler or callback runs as a browser symbol with no component body, so each body
 * local it reads is recomputed from its definition; any other local fails the build.
 */
export function inlineHandlerRenderLocals(
	node: AnyNode,
	state: WalkState,
	handlerLabel: string,
): {
	readonly source: string;
	readonly definitionSpans: ReadonlyArray<SourceSpan>;
	readonly catchResets: ReadonlyMap<string, string>;
} | null {
	if (state.currentSharedDefinitionId) return null;
	const inlined = inlineRenderLocals(node, state, {
		leaveCaptureOwned: true,
		leaveRowItems: true,
		inlineFunctions: true,
	});
	if (inlined.kind === 'writes-render-local') {
		state.graph.diagnostics.push(
			handlerWritesRenderLocalDiagnostic({
				handlerLabel,
				localName: inlined.name,
				write: inlined.write,
				call: inlined.call,
				handler: node,
				filename: state.filename,
			}),
		);
		return null;
	}
	if (inlined.kind !== 'inlined') {
		state.graph.diagnostics.push(
			handlerReadsRenderLocalDiagnostic({
				handlerLabel,
				localName: inlined.name,
				handler: node,
				filename: state.filename,
				...(inlined.kind === 'stateful-factory' && { unroutable: inlined }),
			}),
		);
		return null;
	}
	for (const definition of inlined.definitions) collectDefinitionReads(definition, state);
	return {
		source: inlined.source,
		definitionSpans: inlined.definitions.flatMap(
			(definition) => sourceSpan(definition, state.filename) ?? [],
		),
		catchResets: inlined.catchResets,
	};
}

/** A handler named by a const that a visible factory call returns: each run rebuilds it from that call, then calls it. */
export function factoryHandlerSource(
	name: AnyNode,
	parameterCount: number,
	state: WalkState,
	handlerLabel: string,
): (NonNullable<ReturnType<typeof inlineHandlerRenderLocals>> & { readonly parameters: string[] }) | null {
	const inlined = inlineHandlerRenderLocals(name, state, handlerLabel);
	if (!inlined) return null;
	const parameter = parameterCount === 0 ? '' : /\bevent\b/.test(inlined.source) ? 'domEvent' : 'event';
	return {
		...inlined,
		source: `(${parameter}) => (${inlined.source})(${parameter})`,
		parameters: parameter ? [parameter] : [],
	};
}

// An expression combining graph reads with body consts derives from their definitions, so a write moves it.
export function liftRenderLocalComposite(
	expression: AnyNode,
	state: WalkState,
	options: CompositeReadOptions,
): { readonly graphNodeId: string; readonly splicedSource?: string } | null {
	if (state.currentKeyedRepeatScopeIds.length > 0 || state.currentSharedDefinitionId) return null;
	if (
		!isCompositeTemplateExpression(expression, options) &&
		!namesNestedTemplateLocal(expression, state)
	)
		return null;
	const readSources = pureCompositeReadSources(expression, state, options);
	const inlineFunctions = !readSources && callsBodyFunction(expression, state);
	if (!readSources && !inlineFunctions) return null;
	const inlined = inlineRenderLocals(expression, state, { inlineFunctions });
	if (inlined.kind !== 'inlined' || inlined.definitions.length === 0) return null;
	if (
		inlineFunctions &&
		inlined.definitions.some((definition) => writesOutside(definition, state))
	)
		return null;
	const sources = joinReadSources([
		(readSources ?? collectGraphDependencies(expression, state)).filter((read) =>
			readsGraphRoot(read.source, state),
		),
		...inlined.definitions.map((definition) => collectGraphDependencies(definition, state)),
	])!;
	const lifted = mintTemplateExpressionComputed(inlined.source, sources, state);
	if (lifted)
		for (const definition of new Set(inlined.definitions))
			collectDefinitionReads(definition, state);
	// A spliced function has no body to run in, so the update record carries the spliced call.
	return lifted && inlineFunctions ? { ...lifted, splicedSource: inlined.source } : lifted;
}

// `label(count)` naming a function declared in the component body: the call runs its spliced definition.
/** Markup values and writes each have their own diagnostic. */
export function holdsMarkupOrWrite(expression: AnyNode): boolean {
	let holds = false;
	walkNode(expression, (node) => {
		if (
			/^(?:JSX|Element$|Fragment$|TSRX|AssignmentExpression$|UpdateExpression$)/.test(
				String(node.type),
			) ||
			(node.type === 'UnaryExpression' && node.operator === 'delete')
		)
			holds = true;
	});
	return holds;
}

export function callsBodyFunction(expression: AnyNode, state: WalkState): boolean {
	const semantic = state.semantic();
	let found = false;
	walkNode(expression, (candidate) => {
		const callee = candidate.type === 'CallExpression' ? (candidate.callee as AnyNode) : null;
		if (found || callee?.type !== 'Identifier' || typeof callee.start !== 'number') return;
		const symbolId = resolvedSymbolAt(semantic, callee.start);
		if (
			symbolId !== null &&
			semantic.scopes[semantic.bindings[symbolId]!.scope.id]!.kind !== 'module'
		)
			found = true;
	});
	return found;
}

// A spliced function that assigns a name it did not declare would write from inside a render.
export function writesOutside(definition: AnyNode, state: WalkState): boolean {
	if (!isFunctionNode(definition)) return false;
	const semantic = state.semantic();
	let writes = false;
	walkNode(definition, (candidate) => {
		const target =
			candidate.type === 'AssignmentExpression'
				? (candidate.left as AnyNode)
				: candidate.type === 'UpdateExpression'
					? (candidate.argument as AnyNode)
					: null;
		if (writes || !target) return;
		let root = target;
		while (root.type === 'MemberExpression') root = root.object as AnyNode;
		const symbolId =
			root.type === 'Identifier' && typeof root.start === 'number'
				? resolvedSymbolAt(semantic, root.start)
				: null;
		const scope =
			symbolId === null ? null : semantic.scopes[semantic.bindings[symbolId]!.scope.id]!.node;
		writes =
			!scope ||
			typeof definition.start !== 'number' ||
			typeof definition.end !== 'number' ||
			scope.start < definition.start ||
			scope.end > definition.end;
	});
	return writes;
}

// A const written inside an arm, row or `@{ }` re-runs with every render of that block, so a plain read of it is live.
function namesNestedTemplateLocal(expression: AnyNode, state: WalkState): boolean {
	let root = expression;
	while (root.type === 'MemberExpression' && root.computed !== true)
		root = root.object as AnyNode;
	if (root.type !== 'Identifier' || typeof root.start !== 'number') return false;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, root.start);
	const declared =
		symbolId === null ? undefined : semantic.bindings[symbolId]!.declarations[0]?.start;
	return (
		declared !== undefined &&
		nestedTemplateScopes(state).some((scope) => declared >= scope.start && declared < scope.end)
	);
}

export function readsGraphRoot(source: string, state: WalkState): boolean {
	const root = /^[^.?[(\s]+/.exec(source)?.[0];
	return Boolean(root && readsGraph(root, state));
}

// `(user as User).name`: the authored text names no path the graph has.
const readsNameThroughAssertion = (expression: AnyNode) =>
	readRoot(expression).type === 'Identifier' && memberReadPath(expression) === null;

// A flipped arm rebuilds from graph reads alone, so a body const it shows rides a computed of its definition.
/** The same lift for a value markup shows, which also takes a props-only composite: a flip rebuilds the arm from graph reads alone. */
export const liftArmShownValue = (expression: AnyNode, state: WalkState) =>
	liftArmRenderLocalValue(expression, state, true);

export function liftArmRenderLocalValue(
	expression: AnyNode,
	state: WalkState,
	propsOnly = false,
): { readonly graphNodeId: string } | null {
	if (
		!state.currentArmScope ||
		state.currentKeyedRepeatScopeIds.length > 0 ||
		state.currentSharedDefinitionId
	)
		return null;
	const read = memberReadPath(expression);
	if (read && readsGraphRoot(read, state)) return null;
	const inlined = inlineRenderLocals(expression, state);
	if (inlined.kind !== 'inlined') return null;
	// A plain read already resolves to its graph node; a props-only composite has no other route a flip can rebuild from.
	if (
		inlined.definitions.length === 0 &&
		(!propsOnly ||
			expression.type === 'Identifier' ||
			(expression.type === 'MemberExpression' && !readsNameThroughAssertion(expression)) ||
			collectGraphDependencies(expression, state).length === 0)
	)
		return null;
	const guard = armGuardCondition(state);
	if (!guard) return null;
	const shownDependencies = [expression, ...inlined.definitions].flatMap((node) =>
		collectGraphDependencies(node, state),
	);
	const dependencies = [
		...shownDependencies,
		...[...guard.nodes, ...guard.definitions].flatMap((node) =>
			collectGraphDependencies(node, state),
		),
	];
	const asyncNodeIds = new Set(
		state.graph.graphBindings.flatMap((binding) => (binding.asyncCapable ? [binding.id] : [])),
	);
	if (dependencies.some((dependency) => asyncNodeIds.has(dependency.graphNodeId))) return null;
	// Nothing the browser can change decides the arm or its value, so the server's render of it stands.
	if (
		dependencies.length > 0 &&
		dependencies.every((dependency) => readsServerOnlyProp(dependency, state))
	)
		return null;
	const wrapped = inlined.definitions.length === 0 && readsNameThroughAssertion(expression);
	const lifted = mintTemplateExpressionComputed(
		inlined.source,
		(wrapped && pureCompositeReadSources(expression, state, { throughTypeAssertions: true })) ||
			joinReadSources([shownDependencies])!,
		state,
		undefined,
		true,
	);
	if (lifted)
		for (const definition of new Set(inlined.definitions)) collectDefinitionReads(definition, state);
	return lifted;
}

/** The enclosing arms' tests as one condition and the graph reads it makes; null outside an arm, in a row, or when a test cannot be read again there. */
export function armShownGuard(
	state: WalkState,
	shown: ReadonlyArray<SemanticGraphDependency>,
): {
	readonly source: string;
	readonly reads: ReadonlyArray<SemanticGraphDependency>;
	readonly definitions: ReadonlyArray<AnyNode>;
} | null {
	if (
		!state.currentArmScope ||
		state.currentKeyedRepeatScopeIds.length > 0 ||
		state.currentSharedDefinitionId
	)
		return null;
	const guard = armGuardCondition(state);
	if (!guard?.source) return null;
	const reads = [...guard.nodes, ...guard.definitions].flatMap((node) =>
		collectGraphDependencies(node, state),
	);
	// A test over an async value would make a value reading only plain state async too; one already async gains no new input.
	if (
		reads.some((read) => readsAsyncValue(read.graphNodeId, state)) &&
		!shown.some((read) => readsAsyncValue(read.graphNodeId, state))
	)
		return null;
	return { source: guard.source, reads, definitions: guard.definitions };
}

// Async capability is settled after the walk, so a computed over an async one is found through its dependencies.
function readsAsyncValue(graphNodeId: string, state: WalkState, seen = new Set<string>()): boolean {
	if (seen.has(graphNodeId)) return false;
	seen.add(graphNodeId);
	const binding = state.graph.graphBindings.find((candidate) => candidate.id === graphNodeId);
	return (
		!!binding &&
		(binding.async === true ||
			binding.asyncCapable === true ||
			(binding.dependencies ?? []).some((dependency) =>
				readsAsyncValue(dependency.graphNodeId, state, seen),
			))
	);
}

// A read of the same cell at a path prefix reads this one too: `props` covers `props.subject`.
const covers = (reader: SemanticGraphDependency, read: SemanticGraphDependency) =>
	reader.graphNodeId === read.graphNodeId &&
	reader.path.length <= read.path.length &&
	reader.path.every((segment, index) => segment === read.path[index]);

// Only a cell the arm test reads and the shown value does not is the guard's alone.
export function markArmGuardDependencies(
	graphNodeId: string,
	shown: ReadonlyArray<SemanticGraphDependency>,
	guard: ReadonlyArray<SemanticGraphDependency>,
	state: WalkState,
): void {
	const guardOnly = (dependency: SemanticGraphDependency) =>
		guard.some((read) => covers(read, dependency) && covers(dependency, read)) &&
		!shown.some((reader) => covers(reader, dependency));
	const index = state.graph.graphBindings.findIndex((binding) => binding.id === graphNodeId);
	const binding = state.graph.graphBindings[index];
	if (!binding?.dependencies?.some(guardOnly)) return;
	state.graph.graphBindings[index] = {
		...binding,
		dependencies: binding.dependencies.map((dependency) =>
			guardOnly(dependency) ? { ...dependency, armGuard: true as const } : dependency,
		),
	};
}

// The enclosing arms' conditions with body locals inlined, so a lifted value is only computed where its arm renders.
function armGuardCondition(state: WalkState): {
	readonly source: string | null;
	readonly nodes: ReadonlyArray<AnyNode>;
	readonly definitions: ReadonlyArray<AnyNode>;
} | null {
	const nodes: AnyNode[] = [];
	const definitions: AnyNode[] = [];
	const inline = (node: AnyNode): string | null => {
		const inlined = inlineRenderLocals(node, state);
		if (inlined.kind !== 'inlined') return null;
		nodes.push(node);
		definitions.push(...inlined.definitions);
		return `(${inlined.source})`;
	};
	const conditions: string[] = [];
	for (const guard of state.currentArmGuards) {
		if (guard.kind === 'if') {
			const test = inline(guard.test);
			if (test === null) return null;
			conditions.push(guard.holds ? test : `!${test}`);
			continue;
		}
		const discriminant = inline(guard.discriminant);
		if (discriminant === null) return null;
		const tests = guard.kind === 'case' ? [guard.test] : guard.tests;
		const matches: string[] = [];
		for (const test of tests) {
			const source = inline(test);
			if (source === null) return null;
			matches.push(`${discriminant} === ${source}`);
		}
		if (guard.kind === 'case') conditions.push(matches[0]!);
		else if (matches.length > 0) conditions.push(`!(${matches.join(' || ')})`);
	}
	return { source: conditions.length > 0 ? conditions.join(' && ') : null, nodes, definitions };
}

// The spliced definition's reads are lowered at its own span, once however many handlers splice it.
export function collectDefinitionReads(definition: AnyNode, state: WalkState): void {
	const reads = state.graph.stateReads;
	const known = new Set(reads.map(readKey));
	const before = reads.length;
	collectExpressionReads(definition, state);
	const added = reads.splice(before).filter((read) => !known.has(readKey(read)));
	reads.push(...added);
}

function readKey(read: { readonly source: string; readonly sourceSpan?: SourceSpan }): string {
	return `${read.source}@${read.sourceSpan?.start ?? ''}:${read.sourceSpan?.end ?? ''}`;
}

function readsGraph(name: string, state: WalkState): boolean {
	return Boolean(
		resolveGraphPath(
			name,
			graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
			semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		) ??
		resolveSharedInstanceGraphPath(name, state.graph, state.currentComponentName) ??
		findSharedInstance(name, state.graph, state.currentComponentName),
	);
}

type LocalKind =
	| { readonly kind: 'graph' | 'capture-owned' | 'row-binding' | 'opaque' }
	| { readonly kind: 'definition'; readonly init: AnyNode; readonly named?: boolean; readonly pattern?: AnyNode };

// What a component-body local is, from its declaration: a graph cell declared later in the
// body, a value the capture pass owns, a @for row binding, a `const` definition to recompute,
// or none of these.
function classifyLocal(
	symbolId: number,
	name: string,
	state: WalkState,
	inlineFunctions = false,
): LocalKind {
	const semantic = state.semantic();
	if (semantic.bindings[symbolId]!.declarations.length !== 1) return { kind: 'opaque' };
	const declared = classifyDeclaration(symbolId, state, inlineFunctions);
	// A reassigned function's declaration is not the value a caller sees.
	if (
		declared.kind === 'definition' &&
		isFunctionNode(declared.init) &&
		semantic.bindings[symbolId]!.references.some((reference) => reference.isWrite)
	)
		return { kind: 'opaque' };
	// A const alias of another local is spliced as that local, which is classified in turn.
	if (
		declared.kind === 'definition' &&
		(isFunctionNode(declared.init) || (inlineFunctions && declared.init.type === 'Identifier'))
	)
		return declared;
	if (
		state.graph.localBindings.some(
			(binding) =>
				binding.name === name &&
				(!binding.componentName || binding.componentName === state.currentComponentName),
		)
	)
		return { kind: 'capture-owned' };
	return declared;
}

function isFunctionNode(node: AnyNode): boolean {
	return (
		node.type === 'FunctionDeclaration' ||
		node.type === 'ArrowFunctionExpression' ||
		node.type === 'FunctionExpression'
	);
}

function classifyDeclaration(
	symbolId: number,
	state: WalkState,
	inlineFunctions: boolean,
): LocalKind {
	const semantic = state.semantic();
	const declarationStart = semantic.bindings[symbolId]!.declarations[0]!.start;
	const nested = inNestedTemplate(declarationStart, state);
	// In a row or an arm, a `let` nothing writes after its declaration holds its first value, as a `const` does.
	const fixed = (declaration: AnyNode) =>
		declaration.kind === 'const' ||
		nested &&
		!semantic.bindings[symbolId]!.references.some(
			(reference) => reference.isWrite && reference.node.start !== declarationStart,
		);
	let found: LocalKind | null = null;
	walkNode(ownedModuleAst(state, state.source, state.filename), (candidate) => {
		if (found) return;
		if (candidate.type === 'JSXForExpression') {
			if (
				declaredIn(candidate.left, declarationStart) ||
				declaredIn(candidate.index, declarationStart)
			)
				found = { kind: 'row-binding' };
			return;
		}
		if (candidate.type === 'FunctionDeclaration') {
			if ((candidate.id as AnyNode | undefined)?.start === declarationStart)
				found = inlineFunctions
					? { kind: 'definition', init: candidate, named: true }
					: { kind: 'capture-owned' };
			return;
		}
		if (candidate.type !== 'VariableDeclaration') return;
		for (const declarator of (candidate.declarations as AnyNode[] | undefined) ?? []) {
			const id = declarator.id as AnyNode | undefined;
			const init = unwrapTypeAssertion(declarator.init as AnyNode | undefined);
			if (nested && id && id.type !== 'Identifier' && patternIdentifiers(id).some((name) => name.start === declarationStart)) {
				found =
					init && fixed(candidate)
						? { kind: 'definition', init: declarator.init as AnyNode, pattern: id }
						: { kind: 'opaque' };
				continue;
			}
			if (id?.start !== declarationStart) continue;
			found =
				id.type !== 'Identifier' || !init
					? { kind: 'opaque' }
					: callsFrameworkApi(init, state)
						? { kind: 'graph' }
						: inlineFunctions && fixed(candidate) && isFunctionNode(init)
							? { kind: 'definition', init }
							: init.type === 'ArrowFunctionExpression' ||
								  init.type === 'FunctionExpression' ||
								  isClassInstanceValue(init, state.semantic)
								? { kind: 'capture-owned' }
								: fixed(candidate)
									? { kind: 'definition', init: declarator.init as AnyNode }
									: { kind: 'opaque' };
		}
	});
	return found ?? { kind: 'opaque' };
}

function declaredIn(node: unknown, start: number): boolean {
	const header = node as AnyNode | undefined;
	return (
		typeof header?.start === 'number' &&
		typeof header.end === 'number' &&
		start >= header.start &&
		start < header.end
	);
}

// A framework call makes a graph cell or a handle, never a value to recompute; an unimported one is already an error.
function callsFrameworkApi(node: AnyNode, state: WalkState): boolean {
	if (getFrameworkApiForCall(node, state.frameworkApiImports)) return true;
	const name = node.type === 'CallExpression' ? getCallName(node) : null;
	return Boolean(
		name &&
		(isFrameworkApiName(name) ||
			state.graph.sharedDefinitions.some((definition) => definition.name === name)),
	);
}

export function readsServerOnlyProp(
	dependency: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> },
	state: WalkState,
): boolean {
	const exportName = state.graph.components.find(
		(component) => component.name === state.currentComponentName,
	)?.exportName;
	return state.serverOnlyProps.some(
		({ exportName: owner, propName }) =>
			owner === exportName &&
			((dependency.graphNodeId === PROTOCOL_PROPS_GRAPH_NODE_ID &&
				dependency.path[0] === propName) ||
				dependency.graphNodeId === `${PROTOCOL_PROP_GRAPH_NODE_PREFIX}${propName}`),
	);
}

/** A factory-returned const is rebuilt on every event, so a stateful factory would restart; null when the rebuild is sound. */
function statefulFactoryCall(
	name: string,
	init: AnyNode,
	reference: AnyNode,
	parent: AnyNode | null,
	state: WalkState,
): { readonly why: string; readonly rewrite: string } | null {
	const call = unwrapTypeAssertion(init);
	if (call?.type !== 'CallExpression') return null;
	const callee = unwrapTypeAssertion(call.callee as AnyNode | undefined);
	if (callee?.type !== 'Identifier' || typeof callee.start !== 'number') return null;
	const calleeName = getIdentifierName(callee) ?? '';
	const rewrite = `Write \`${name}\` as a const arrow in the component body that does the work itself, \`const ${name} = (event) => { … }\`, and keep anything it must remember between events in state().`;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, callee.start);
	const factory = symbolId === null ? null : declaredFunction(declarationStartOf(semantic, symbolId), state);
	if (!factory) {
		const called = parent?.type === 'CallExpression' && parent.callee === reference;
		if (!called || (symbolId !== null && semantic.bindings[symbolId]!.scope.kind !== 'module'))
			return null;
		return {
			why: `\`${name}\` is what \`${calleeName}(…)\` returns, and that function is not declared in this file, so the compiler cannot see whether it keeps state between calls. The browser rebuilds \`${name}\` from its definition each time the event runs, so that call would run again on every event.`,
			rewrite,
		};
	}
	if (!returnsFunction(factory) || onlyReturnsFunction(factory)) return null;
	return {
		why: `\`${name}\` is what \`${calleeName}(…)\` returns, and \`${calleeName}\` does more than return a function. The browser rebuilds \`${name}\` from its definition each time the event runs, so that work would run again on every event and anything it remembers would start over.`,
		rewrite,
	};
}

function declaredFunction(declarationStart: number, state: WalkState): AnyNode | null {
	let found: AnyNode | null = null;
	walkNode(ownedModuleAst(state, state.source, state.filename), (candidate) => {
		if (found) return;
		if (candidate.type === 'FunctionDeclaration') {
			if ((candidate.id as AnyNode | undefined)?.start === declarationStart) found = candidate;
			return;
		}
		if (candidate.type !== 'VariableDeclaration' || candidate.kind !== 'const') return;
		for (const declarator of (candidate.declarations as AnyNode[] | undefined) ?? []) {
			const init = unwrapTypeAssertion(declarator.init as AnyNode | undefined);
			if ((declarator.id as AnyNode | undefined)?.start === declarationStart && init && isFunctionNode(init))
				found = init;
		}
	});
	return found;
}

function returnsFunction(factory: AnyNode): boolean {
	const body = factory.body as AnyNode | undefined;
	if (!body) return false;
	if (body.type !== 'BlockStatement') {
		const value = unwrapTypeAssertion(body);
		return !!value && isFunctionNode(value);
	}
	let found = false;
	const visit = (node: AnyNode): void => {
		if (found || (node !== body && isFunctionNode(node))) return;
		if (node.type === 'ReturnStatement') {
			const value = unwrapTypeAssertion(node.argument as AnyNode | undefined);
			if (value && isFunctionNode(value)) found = true;
		}
		for (const child of childNodes(node)) visit(child);
	};
	visit(body);
	return found;
}

function onlyReturnsFunction(factory: AnyNode): boolean {
	if (factory.async === true || factory.generator === true) return false;
	const body = factory.body as AnyNode | undefined;
	if (body?.type !== 'BlockStatement') return true;
	const statements = (body.body as AnyNode[] | undefined) ?? [];
	return statements.length === 1 && statements[0]!.type === 'ReturnStatement';
}
