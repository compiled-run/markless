import type { BinaryExpression, Identifier, Node } from '@markless/yuku/yuku';
import { changedLocalAsState, undeclaredCallOf } from './state-advice.ts';
import { is } from '@markless/yuku/yuku/utils';
import {
	PROTOCOL_PROP_GRAPH_NODE_PREFIX,
	PROTOCOL_PROPS_GRAPH_NODE_ID,
} from '@markless/serializer';
import {
	childNodes,
	hasNode,
	isFunctionNode,
	memberKey,
	returnedExpressions,
	unwrapTypeAssertion,
	walkNode,
	type FunctionNode,
} from '../../ast/nodes.ts';
import { GLOBAL_CONVERSION_FUNCTIONS } from '../../ast/globals.ts';
import { plainValue } from '../../ast/markup-values.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import { tsrxNode } from '../../ast/tsrx.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import type { HandlerSpelling, SemanticGraphDependency } from '../../artifacts.ts';
import { markAuthored, rememberAuthored } from '../../authored-positions.ts';
import type { SourceSpan } from '../../diagnostics.ts';
import {
	graphBindingMap,
	graphMemberSource,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import { collectGraphDependencies } from './collect-async.ts';
import { isClassInstanceValue } from './collect-state.ts';
import {
	collectExpressionReads,
	importedExport,
	importedExportFacts,
	readRoot,
	resolvedSymbolAt,
} from './collect-expressions.ts';
import {
	isCompositeTemplateExpression,
	memberReadPath,
	mintTemplateExpressionComputed,
	joinReadSources,
	pureCompositeReadSources,
	type CompositeReadOptions,
	type GraphReadSource,
} from './composite-reads.ts';
import {
	handlerReadsRenderLocalDiagnostic,
	undeclaredCallDiagnostic,
	handlerWritesRenderLocalDiagnostic,
} from './diagnostics.ts';
import { bodyScriptSource, readBody, readStateChanges, startOf, type BodyChange, type BodyReading, type BodyScript } from './body-script.ts';
import { bodyChangeNotRepeatedDiagnostic, withValuesBehind } from './unrepeated-change.ts';
import { mayChangeAgain, rebuiltLocalWrite, type RebuiltLocalWrite } from './rebuilt-local-writes.ts';
import { findSharedInstance, resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { repeatItemBindsName } from './collect-repeat.ts';
import { readsHidingName } from './row-body-names.ts';
import { patternPaths } from './repeat-item-binding.ts';
import { getCallName, getFrameworkApiForCall, isFrameworkApiName } from './imports.ts';
import {
	constInitializer,
	ownedProgram,
	soleDefinition,
	type ModuleBinding,
	type ModuleSemantics,
} from './shared-ast.ts';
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
			readonly definitions: ReadonlyArray<Node>;
			readonly names: ReadonlySet<string>;
			// `@catch (error, reset)` reset bindings left free, with the boundary each resets.
			readonly catchResets: ReadonlyMap<string, string>;
			// `@catch (error)` error bindings left free, with the boundary whose error each names.
			readonly catchErrors: ReadonlyMap<string, string>;
			// `error instanceof X` tests on such a binding.
			readonly catchErrorInstanceofs: ReadonlyArray<BinaryExpression>;
			readonly catchErrorFields: CatchErrorFields;
			// Set when `source` gives a name another spelling than the one written.
			readonly spellings?: ReadonlyArray<HandlerSpelling>;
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

type Replacement = {
	readonly start: number;
	readonly end: number;
	readonly text: string;
	/** `text` with where its authored pieces were written. */
	readonly marked?: string;
};

export function inlineRenderLocals(
	node: Node,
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
		// A `let` is refused even when nothing writes it after its declaration.
		readonly refuseLets?: boolean;
		// A `@catch (error)` binding is left free, for the caller to read from the boundary's error cell.
		readonly catchErrors?: boolean;
		// Later passes find graph reads by name, so two variables of one name get a name each.
		readonly namesApart?: boolean;
	} = {},
	ownNames: ReadonlyMap<string, string> = new Map(),
): RenderLocalInline {
	const definitions: Node[] = [];
	const names = new Set<string>();
	const catchResets = new Map<string, string>();
	const catchErrors = new Map<string, string>();
	const catchErrorInstanceofs: BinaryExpression[] = [];
	const catchErrorFields = new Map<string, Array<string | null>>();
	const catches = { catchResets, catchErrors, catchErrorInstanceofs, catchErrorFields };
	const parameters = options.namesApart && isFunctionNode(node) ? node.params.flatMap(patternIdentifiers) : [];
	const apart: NamesApart | undefined = options.namesApart
		? {
				handler: node,
				keeps: ({ declarations }) => parameters.some(({ start }) => start === declarations[0]!.start),
				parameterNames: new Set(parameters.map(({ name }) => name)),
				declared: new Set(),
				ownNames,
				stateNames: new Map(),
				fileNames: new Map(),
				carriedFileNames: new Set(),
				places: new Map(),
			}
		: undefined;
	const result = inlineWithin(node, state, definitions, names, catches, new Set(), {
		apart,
		leaveCaptureOwned: options.leaveCaptureOwned === true,
		leaveRowItems: options.leaveRowItems === true,
		inlineFunctions: options.inlineFunctions === true,
		inlineOnly: options.inlineOnly,
		inlineAliases: options.inlineAliases ?? !options.leaveCaptureOwned,
		inlineNestedFunctions: options.inlineNestedFunctions === true,
		refuseLets: options.refuseLets === true,
		catchErrors: options.catchErrors === true,
		forScript: false,
	});
	if (apart && 'source' in result && ownNames.size === 0) {
		const shared = [...apart.declared].filter(
			(name) => apart.carriedFileNames.has(name) || (result.freeNames.has(name) && readsGraph(name, state)),
		);
		if (shared.length > 0)
			return inlineRenderLocals(node, state, options, new Map(shared.map((name) => [name, unusedName(`${name}$own`, state)])));
	}
	if ('source' in result && state.graph.authoredTexts)
		rememberAuthored(state.graph.authoredTexts, result.source, node.start, result.marked);
	return 'source' in result
		? {
				kind: 'inlined',
				source: result.source,
				definitions,
				names,
				...catches,
				...(apart && apart.stateNames.size + apart.fileNames.size + ownNames.size > 0
					? {
							spellings: [
								...spellingsOf(apart, apart.stateNames, 'state'),
								...spellingsOf(apart, apart.fileNames, 'file'),
								...spellingsOf(apart, ownNames, 'handler'),
							],
						}
					: {}),
			}
		: result;
}

type NamesApart = {
	readonly handler: Node;
	/** The handler's own parameters keep their names: the emitted module binds them by name. */
	readonly keeps: (binding: ModuleBinding) => boolean;
	readonly parameterNames: ReadonlySet<string>;
	/** Names the handler and the functions spliced into it declare. */
	readonly declared: Set<string>;
	readonly ownNames: ReadonlyMap<string, string>;
	readonly stateNames: Map<string, string>;
	readonly fileNames: Map<string, string>;
	/** Names of the file that the functions spliced into the handler read. */
	readonly carriedFileNames: Set<string>;
	/** The spelling of each name that got another one, by where the file has it. */
	readonly places: Map<number, string>;
};

const spellingsOf = ({ places }: NamesApart, names: ReadonlyMap<string, string>, of: HandlerSpelling['of']): HandlerSpelling[] =>
	[...names].map(([name, spelling]) => ({
		name,
		spelling,
		of,
		at: [...places].flatMap(([start, given]) => (given === spelling ? [start] : [])),
	}));

// The props object is found by its own name, so it keeps it.
const namesWholeProps = (name: string, state: WalkState): boolean => {
	const target = graphPathOfName(name, state);
	return target?.binding.id === PROTOCOL_PROPS_GRAPH_NODE_ID && target.path.length === 0;
};

/** Whether what `node` reads starts at a value of the component whose name an enclosing row also has. */
export function readsPastRow(node: Node, state: WalkState): boolean {
	const root = readRoot(node);
	if (root.type !== 'Identifier') return false;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, root.start);
	if (symbolId === null || semantic.bindings[symbolId]!.scope.kind === 'module') return false;
	return (
		repeatItemBindsName(root.name, state) &&
		!readsHidingName(root, state) &&
		readsGraph(root.name, state) &&
		classifyLocal(symbolId, root.name, state).kind !== 'row-binding'
	);
}

function unusedName(wanted: string, state: WalkState): string {
	const { bindings, references } = state.semantic();
	let name = wanted;
	while (bindings.some((binding) => binding.name === name) || references.some(({ node }) => node.name === name)) name += '$';
	return name;
}

const bindingsByDeclaration = new WeakMap<ModuleSemantics, ReadonlyMap<number, ModuleBinding>>();

function bindingDeclaredAt(start: number, semantic: ModuleSemantics): ModuleBinding | undefined {
	let bindings = bindingsByDeclaration.get(semantic);
	if (!bindings) {
		bindings = new Map(
			semantic.bindings.flatMap((binding) => binding.declarations.map((id) => [id.start, binding] as const)),
		);
		bindingsByDeclaration.set(semantic, bindings);
	}
	return bindings.get(start);
}

type ScriptArguments = Parameters<typeof inlineWithin> extends [Node, WalkState, ...infer Rest] ? Rest : never;

function inlineWithin(
	node: Node,
	state: WalkState,
	definitions: Node[],
	names: Set<string>,
	catches: {
		readonly catchResets: Map<string, string>;
		readonly catchErrors: Map<string, string>;
		readonly catchErrorInstanceofs: BinaryExpression[];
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
		readonly refuseLets: boolean;
		readonly catchErrors: boolean;
		// Everything a body script needs has to come with it: an instance, a handle or an await cannot.
		readonly forScript: boolean;
		readonly apart?: NamesApart;
	},
	// The locals of the body script `node` is a statement of.
	script: ReadonlySet<number> = new Set(),
):
	| { readonly source: string; readonly marked: string; readonly freeNames: ReadonlySet<string> }
	| Exclude<RenderLocalInline, { readonly kind: 'inlined' }> {
	const source = expressionSource(node, state.source);
	const region = { start: node.start, end: node.end };
	const semantic = state.semantic();
	const replacements: Replacement[] = [];
	const freeNames = new Set<string>();
	const splicedNames = new Set<string>();
	const boundInside = new Set<string>();
	let refusal: Exclude<RenderLocalInline, { readonly kind: 'inlined' }> | null = null;
	let stateful: { readonly why: string; readonly rewrite: string } | null = null;
	let write: RebuiltLocalWrite | null = null;

	const apart = script.size === 0 ? options.apart : undefined;
	const ancestors: Node[] = [];
	const respell = ({ start, name }: Identifier, parent: Node | null, spelling: string) => {
		const holder = parent?.type === 'AssignmentPattern' ? ancestors.at(-2) : parent;
		const shorthand = holder?.type === 'Property' && holder.shorthand && holder.start === start;
		apart?.places.set(start, spelling);
		replacements.push({ start, end: start + name.length, text: shorthand ? `${name}: ${spelling}` : spelling });
	};
	// Whether `candidate` is a variable of this code, which then has its own name in it.
	const isOwn = (candidate: Identifier, parent: Node | null): boolean => {
		if (!apart) return false;
		const { name, start } = candidate;
		const symbolId = resolvedSymbolAt(semantic, start);
		const binding = symbolId === null ? bindingDeclaredAt(start, semantic) : semantic.bindings[symbolId]!;
		const declared = binding?.declarations[0];
		if (!binding || !declared || !contains(node, declared) || apart.keeps(binding)) return false;
		apart.declared.add(name);
		const spelling = apart.ownNames.get(name);
		if (spelling !== undefined) {
			respell(candidate, parent, spelling);
			boundInside.add(spelling);
		}
		return true;
	};
	// `childNodes` leaves out what a declaration names.
	const visitDeclared = (candidate: Node, parent: Node): void => {
		if (candidate.type === 'Identifier' && !isOwn(candidate, parent) && readsGraph(candidate.name, state))
			visit(candidate, parent);
		ancestors.push(candidate);
		if (candidate.type === 'Property' && candidate.shorthand) visitDeclared(candidate.value, candidate);
		else for (const child of childNodes(candidate)) visitDeclared(child, candidate);
		ancestors.pop();
	};
	const visit = (candidate: Node, parent: Node | null): void => {
		if (refusal) return;
		if (apart && 'id' in candidate && candidate.id && candidate !== apart.handler) {
			ancestors.push(candidate);
			visitDeclared(candidate.id, candidate);
			ancestors.pop();
		}
		if (candidate.type === 'Identifier' && isOwn(candidate, parent) && apart?.ownNames.has(candidate.name)) {
			ancestors.push(candidate);
			for (const child of childNodes(candidate)) visit(child, candidate);
			ancestors.pop();
			return;
		}
		if (options.forScript && candidate.type === 'CallExpression' && getFrameworkApiForCall(candidate, state.frameworkApiImports) === 'state') {
			const [initial] = candidate.arguments;
			const end = initial ? (candidate.typeArguments ?? candidate.callee).end : candidate.end;
			replacements.push({ start: candidate.start, end, text: initial ? '' : 'undefined' });
			if (initial) visit(initial, candidate);
			return;
		}
		if (candidate.type === 'Identifier') {
			const { name } = candidate;
			const symbolId = resolvedSymbolAt(semantic, candidate.start);
			if (symbolId !== null) {
				const { scope, declarations } = semantic.bindings[symbolId]!;
				const declaredAt = declarations[0]?.start ?? -1;
				const hides = readsHidingName(candidate, state);
				const renamesRead = scope.kind !== 'module' && !hides && readsGraph(name, state);
				if (scope.kind === 'module' && apart && node !== apart.handler) apart.carriedFileNames.add(name);
				if (
					script.has(symbolId) ||
					(scope.node.start >= region.start && scope.node.end <= region.end)
				) {
					boundInside.add(name);
				} else if (script.size > 0 && changesOutside(candidate, symbolId, ancestors, state)) {
					refusal = { kind: 'render-local', name };
				} else if (options.inlineFunctions && state.catchResetBoundaries.has(declaredAt)) {
					const boundaryId = state.catchResetBoundaries.get(declaredAt)!;
					const known = catches.catchResets.get(name);
					if (known !== undefined && known !== boundaryId) refusal = { kind: 'render-local', name };
					else {
						catches.catchResets.set(name, boundaryId);
						freeNames.add(name);
					}
				} else if (options.catchErrors && state.catchErrorBoundaries.has(declaredAt)) {
					const boundaryId = state.catchErrorBoundaries.get(declaredAt)!;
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
				} else if (
					apart &&
					renamesRead &&
					graphPathOfName(name, state) &&
					!namesWholeProps(name, state) &&
					(repeatItemBindsName(name, state)
						? readsPastRow(candidate, state)
						: apart.parameterNames.has(name) && classifyLocal(symbolId, name, state).kind !== 'row-binding')
				) {
					const spelling = apart.stateNames.get(name) ?? unusedName(`${name}$state`, state);
					apart.stateNames.set(name, spelling);
					respell(candidate, parent, spelling);
					freeNames.add(spelling);
				} else if (apart && scope.kind === 'module' && repeatItemBindsName(name, state)) {
					const spelling = apart.fileNames.get(name) ?? unusedName(`${name}$file`, state);
					apart.fileNames.set(name, spelling);
					respell(candidate, parent, spelling);
					freeNames.add(spelling);
					// The emitted module binds the handler's parameters by name, so one of this name still has to refuse.
					if (apart.parameterNames.has(name)) freeNames.add(name);
				} else if (
					!hides &&
					repeatItemBindsName(name, state) &&
					(!apart || classifyLocal(symbolId, name, state).kind === 'row-binding')
				) {
					if (options.leaveRowItems) freeNames.add(name);
					else refusal = { kind: 'row-item', name };
				} else if (
					scope.kind === 'module' ||
					(renamesRead &&
						!(options.inlineAliases && inNestedTemplate(declaredAt, state))) ||
					(options.inlineOnly && !options.inlineOnly(declaredAt))
				) {
					freeNames.add(name);
				} else {
					const local = classifyLocal(
						symbolId,
						name,
						state,
						options.inlineFunctions || options.inlineNestedFunctions,
						options.refuseLets,
					);
					if (renamesRead && local.kind !== 'definition') {
						freeNames.add(name);
					} else if (local.kind === 'definition' && local.named && inlining.has(symbolId)) {
						// A function declaration is spliced as a named function expression, which binds its own name.
					} else if (
						(local.kind === 'graph' && !options.forScript) ||
						(local.kind === 'capture-owned' && options.leaveCaptureOwned) ||
						(local.kind === 'row-binding' && options.leaveRowItems)
					) {
						freeNames.add(name);
					} else if (local.kind === 'row-binding') {
						refusal = { kind: 'row-item', name };
					} else if (
						local.kind === 'definition' &&
						!options.forScript &&
						state.deviceTarget?.deviceObjectOf(local.init, state)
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
						script.size === 0 &&
						!isFunctionNode(local.init) &&
						(write = rebuiltLocalWrite(candidate, ancestors, local.init, state.source))
					) {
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
						const next = new Set([...inlining, symbolId]);
						const filled = scriptValue(symbolId, state, definitions, names, catches, next, options);
						if (!filled && !local.rewritten) reportChangeNotRepeated(symbolId, state);
						const inner =
							filled ??
							(local.rewritten
								? ({ kind: 'render-local', name } as const)
								: inlineWithin(definition, state, definitions, names, catches, next, options));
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
							const marked = local.pattern
								? (patternValue(name, inner.marked, local.pattern, state) ?? spliced)
								: inner.marked;
							for (const free of inner.freeNames) {
								freeNames.add(free);
								splicedNames.add(free);
							}
							const shorthand =
								parent?.type === 'Property' &&
								parent.shorthand &&
								parent.value === candidate;
							replacements.push({
								start: candidate.start,
								end: candidate.end,
								text: shorthand
									? `${name}: (${spliced})`
									: `(${spliced})`,
								marked: shorthand ? `${name}: (${marked})` : `(${marked})`,
							});
						}
					}
				}
			}
		}
		// A shorthand property's key and value are one identifier; only the value reads it.
		ancestors.push(candidate);
		if (candidate.type === 'Property' && candidate.shorthand)
			visit(candidate.value, candidate);
		else for (const child of childNodes(candidate)) visit(child, candidate);
		ancestors.pop();
	};
	visit(node, null);
	if (refusal) return refusal;
	// A spliced definition must not have its names captured by a binding inside this expression.
	for (const name of splicedNames)
		if (
			boundInside.has(name) &&
			!(
				apart &&
				!apart.parameterNames.has(name) &&
				(apart.carriedFileNames.has(name) || readsGraph(name, state))
			)
		)
			return { kind: 'render-local', name };

	let text = '';
	let marked = '';
	let copied = region.start;
	const copyUntil = (end?: number) => {
		const piece = source.slice(copied - region.start, end && end - region.start);
		text += piece;
		if (state.graph.authoredTexts) marked += markAuthored(piece, copied, state.source);
	};
	for (const replacement of [...replacements].sort((left, right) => left.start - right.start)) {
		copyUntil(replacement.start);
		text += replacement.text;
		marked += replacement.marked ?? replacement.text;
		copied = replacement.end;
	}
	copyUntil();
	return { source: text, marked, freeNames };
}

const bodyReadings = new WeakMap<Node, BodyReading>();

const isStatementBlock = (node: Node) =>
	node.type === 'JSXCodeBlock' || node.type === 'BlockStatement';

// A branch or a row holds the element it draws among its statements.
const isDrawn = (statement: Node): boolean =>
	is.JSX(statement.type === 'ExpressionStatement' ? statement.expression : statement);

function bodyReadingOf(binding: ModuleBinding, state: WalkState): BodyReading | undefined {
	const semantic = state.semantic();
	const block = [...semantic.ancestors(binding.declarations[0]!)].find(isStatementBlock);
	if (!block) return undefined;
	let reading = bodyReadings.get(block);
	if (!reading)
		bodyReadings.set(block, (reading = readBody(block.body.filter((node) => !isDrawn(node)), semantic)));
	return reading;
}

// The script behind a local of a component, branch or row that changes after it is declared.
function scriptOf(symbolId: number, state: WalkState): BodyScript | undefined {
	const binding = state.semantic().bindings[symbolId]!;
	return bodyReadingOf(binding, state)?.scripts.find(({ declares }) => declares.includes(binding));
}

/** The local's value after the statements that change it; null when it has none, or when they cannot run again here. */
function scriptValue(
	symbolId: number,
	state: WalkState,
	...[definitions, names, catches, inlining, options]: ScriptArguments
): { readonly source: string; readonly marked: string; readonly freeNames: ReadonlySet<string> } | null {
	const script = scriptOf(symbolId, state);
	if (!script || script.declares.some(({ name }) => readsGraph(name, state))) return null;
	const run = runScript(script, state, definitions, names, catches, inlining, options);
	if (!run) return null;
	const { name } = state.semantic().bindings[symbolId]!;
	return { source: `${run.source}.${name}`, marked: `${run.marked}.${name}`, freeNames: run.freeNames };
}

/** Records the states a component's own statements change, and gives each the source of its value after them. */
export function collectBodyStateChanges(block: Node, state: WalkState): void {
	if (!isStatementBlock(block)) return;
	const { scripts, changes, firstChanges } = readStateChanges(block.body.filter((node) => !isDrawn(node)), state.semantic());
	if (changes.length === 0) return;
	const componentName = state.currentComponentName ?? undefined;
	const stateNamed = (name: string) => {
		const binding = graphPathOfName(name, state)?.binding;
		return binding?.kind === 'state' ? binding : undefined;
	};
	const recorded = changes.map(({ statement, states }) => ({
		...(componentName ? { componentName } : {}),
		start: statement.start,
		graphNodeIds: states.flatMap(({ name }) => stateNamed(name)?.id ?? []),
	}));
	state.graph.bodyStateChanges = [...(state.graph.bodyStateChanges ?? []), ...recorded];
	const isPropDefault = (name: string) =>
		state.graph.componentPropBindings.some(
			(prop) => prop.localName === name && prop.componentName === componentName && prop.defaultSource !== undefined,
		);
	const values = new Map<object, string>();
	for (const script of scripts) {
		const catches = { catchResets: new Map(), catchErrors: new Map(), catchErrorInstanceofs: [], catchErrorFields: new Map() };
		const run = runScript(script, state, [], new Set(), catches, new Set(), DRAWN_STATE);
		if (!run || [...run.freeNames].some((name) => graphPathOfName(name, state)?.binding.kind === 'computed' && !isPropDefault(name))) continue;
		for (const { name } of script.declares) {
			const binding = stateNamed(name);
			if (binding) values.set(binding, `${run.source}.${name}`);
		}
	}
	state.graph.graphBindings = state.graph.graphBindings.map((binding) => {
		const drawnSource = values.get(binding);
		return drawnSource ? { ...binding, drawnSource } : binding;
	});
	const semantics = state.semantic();
	for (const [binding, change] of firstChanges) {
		const cell = stateNamed(binding.name);
		if (cell && !cell.drawnSource)
			reportBodyChange(binding, startOf(binding, semantics), change, true, state);
	}
}

const DRAWN_STATE: ScriptArguments[4] = {
	leaveCaptureOwned: false,
	leaveRowItems: false,
	inlineFunctions: false,
	inlineOnly: undefined,
	inlineAliases: true,
	inlineNestedFunctions: true,
	refuseLets: false,
	catchErrors: false,
	forScript: true,
};

function runScript(
	script: BodyScript,
	state: WalkState,
	...[definitions, names, catches, inlining, options]: ScriptArguments
): { readonly source: string; readonly marked: string; readonly freeNames: ReadonlySet<string> } | null {
	const portable = { ...options, leaveCaptureOwned: false, forScript: true };
	const own = new Set([...script.declares, ...script.setsAside].map(({ id }) => id));
	const within: Node[] = [];
	const spliced = new Set<string>();
	const freeNames = new Set<string>();
	const inlined = new Map<Node, { readonly source: string; readonly marked: string }>();
	for (const statement of script.statements) {
		const inner = inlineWithin(statement, state, within, spliced, catches, new Set([...inlining, ...own]), portable, own);
		if (!('source' in inner)) return null;
		inlined.set(statement, inner);
		for (const name of inner.freeNames) freeNames.add(name);
	}
	const namesUnportable = [...freeNames].some((name) => {
		const binding = graphPathOfName(name, state)?.binding;
		return binding?.kind === 'element' || binding?.asyncCapable;
	});
	if (namesUnportable || within.some(awaits) || script.declares.some(({ name }) => freeNames.has(name)))
		return null;
	definitions.push(...script.statements, ...within);
	for (const name of spliced) names.add(name);
	const written = (form: 'source' | 'marked') =>
		bodyScriptSource(script, (statement) => inlined.get(statement)![form]);
	return { source: written('source'), marked: written('marked'), freeNames };
}

// A value read without the statements that go on to change it shows what its declaration gave.
function reportChangeNotRepeated(symbolId: number, state: WalkState): void {
	const semantics = state.semantic();
	const binding = semantics.bindings[symbolId]!;
	const change = bodyReadingOf(binding, state)?.changes.get(binding);
	if (!change || readsGraph(binding.name, state)) return;
	const declarator = semantics.parentOf(binding.declarations[0]!);
	const init = declarator?.type === 'VariableDeclarator' ? declarator.init : null;
	if (change.foreign && init && mayBeImportedState(init, binding.name, state)) return;
	reportBodyChange(binding, init, change, false, state);
}

function reportBodyChange(
	binding: ModuleBinding,
	init: Node | null,
	change: BodyChange,
	startsState: boolean,
	state: WalkState,
): void {
	const semantics = state.semantic();
	const own = new Set(change.beside);
	const diagnostic = bodyChangeNotRepeatedDiagnostic({
		name: binding.name,
		init,
		change,
		semantics,
		filename: state.filename,
		startsState,
		isState: (name) => readsGraph(name, state),
		isComputed: (name) => graphPathOfName(name, state)?.binding.kind === 'computed',
		isElement: (name) => graphPathOfName(name, state)?.binding.kind === 'element',
		changesOutside: (reference, ancestors) => {
			const id = resolvedSymbolAt(semantics, reference.start);
			const declared = id === null ? undefined : semantics.bindings[id]!.declarations[0];
			return (
				declared !== undefined &&
				![...own].some((statement) => declared.start >= statement.start && declared.end <= statement.end) &&
				changesOutside(reference, id!, ancestors, state)
			);
		},
	});
	const { code, message, primarySpan } = diagnostic;
	const isSame = (other: (typeof state.graph.diagnostics)[number]) =>
		other.code === code && other.message === message && other.primarySpan?.start === primarySpan?.start;
	if (!state.graph.diagnostics.some(isSame)) state.graph.diagnostics.push(diagnostic);
}

// A compile of one file alone cannot tell shared state of another file from a plain value. A build answers for the import and compiles again.
function mayBeImportedState(value: Node, name: string, state: WalkState): boolean {
	const semantics = state.semantic();
	const values = withValuesBehind(value, name, semantics);
	return semantics.references.some(({ node, binding }) => {
		if (!binding?.import || !values.some(({ start, end }) => node.start >= start && node.end <= end)) return false;
		let read: Node = node;
		for (let above = semantics.parentOf(read); above?.type === 'MemberExpression' && above.object === read; )
			above = semantics.parentOf((read = above));
		const imported = importedExport(read, state);
		return imported !== null && importedExportFacts(imported, state) === undefined;
	});
}

/** Reports the body locals the component's elements read that change in a statement the browser cannot run again. */
export function reportShownChangesNotRepeated(component: Node, state: WalkState): void {
	const semantics = state.semantic();
	// The semantic model holds nodes of its own, so a block is known by where it starts.
	const blocks = new Set<number>();
	walkNode(component, (node) => {
		if (node.type === 'JSXCodeBlock' && node.body.some((statement) => !isDrawn(statement) && !statement.type.endsWith('Declaration')))
			blocks.add(node.start);
	});
	if (blocks.size === 0) return;
	for (const [symbolId, binding] of semantics.bindings.entries()) {
		const declared = binding.declarations[0];
		const block = declared && [...semantics.ancestors(declared)].find(isStatementBlock);
		if (!block || !blocks.has(block.start) || !bodyReadingOf(binding, state)?.changes.has(binding)) continue;
		const isShown = binding.references.some(({ node }) => {
			const above = [...semantics.ancestors(node)];
			return above.slice(0, above.indexOf(block)).some((ancestor) => is.JSX(ancestor));
		});
		const script = scriptOf(symbolId, state);
		if (isShown && (!script || script.declares.some(({ name }) => readsGraph(name, state))))
			reportChangeNotRepeated(symbolId, state);
	}
}

const awaits = (node: Node) =>
	hasNode(node, ({ type }) => type === 'AwaitExpression', isFunctionNode);

function changesOutside(
	reference: Identifier,
	symbolId: number,
	ancestors: ReadonlyArray<Node>,
	state: WalkState,
): boolean {
	const semantic = state.semantic();
	const binding = semantic.bindings[symbolId]!;
	if (binding.references.some(({ node, isWrite }) => isWrite && node.start === reference.start)) return true;
	const init = soleDefinition(binding, semantic);
	return Boolean(init && !isFunctionNode(init) && mayChangeAgain(reference, ancestors, init, state.source));
}

// What a destructuring `const` gives one of its names, from the source of the value it takes apart.
function patternValue(name: string, value: string, pattern: Node, state: WalkState): string | null {
	const path = patternPaths(pattern)?.find((alias) => alias.name === name)?.path;
	if (path) return path.reduce((source, key) => graphMemberSource(source, key), `(${value})`);
	let readsLocal = false;
	const semantic = state.semantic();
	walkNode(pattern, (candidate) => {
		if (candidate.type !== 'Identifier') return;
		const symbolId = resolvedSymbolAt(semantic, candidate.start);
		if (symbolId === null) return;
		const { scope, declarations } = semantic.bindings[symbolId]!;
		const declares = declarations.some(({ start }) => start === candidate.start);
		if (!declares && scope.kind !== 'module') readsLocal = true;
	});
	// A default that names another local has no scope to read it from here.
	return readsLocal ? null : `((${expressionSource(pattern, state.source)}) => ${name})(${value})`;
}

// `message` for the `error` of `(error as Error)?.message`.
function fieldReadOn(name: Node, ancestors: ReadonlyArray<Node>): string | null {
	let value = name;
	for (const ancestor of [...ancestors].reverse()) {
		if (ancestor.type === 'MemberExpression')
			return ancestor.object === value ? memberKey(ancestor) : null;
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

// The `@catch (error, reset)` reset a bare prop value such as `onRetry={reset}` names, if any.
export function resetRelay(
	expression: Node,
	state: WalkState,
): { readonly name: string; readonly boundaryId: string } | undefined {
	if (expression.type !== 'Identifier') return undefined;
	const declared = bindingAt(expression, state)?.declarations[0];
	const boundaryId = declared && state.catchResetBoundaries.get(declared.start);
	return boundaryId !== undefined ? { name: expression.name, boundaryId } : undefined;
}

/** What a name reads, asked where it is written: `node` may come from another parse of the module than the analyzer's. */
function bindingAt(node: Node, state: WalkState): ModuleBinding | null {
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, node.start);
	return symbolId === null ? null : semantic.bindings[symbolId]!;
}

// The `@catch (error, reset)` reset bindings a function names, from the analyzer's resolved references.
export function catchResetUses(
	node: Node,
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
	node: Node,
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

/** The value a name stands for where it is a const of the `@for` row or arm it is used in; any other expression is itself. */
export function rowConstValue(expression: Node, state: WalkState): Node {
	let value: Node = expression;
	for (const seen = new Set<Node>(); value.type === 'Identifier' && !seen.has(value); ) {
		seen.add(value);
		const binding = bindingAt(value, state);
		if (!binding || !inNestedTemplate(binding.declarations[0]?.start ?? -1, state)) break;
		const declared = classifyDeclaration(binding, state, true, false);
		if (declared.kind !== 'definition' || declared.pattern || scriptOf(binding.id, state)) break;
		value = plainValue(declared.init)!;
	}
	return value;
}

/** An expression in a `@for` row with the consts of that row it names written out, and their definitions; null where one cannot be. */
export function rowConstsWritten(
	expression: Node,
	state: WalkState,
): { readonly source: string; readonly definitions: ReadonlyArray<Node> } | null {
	let named = false;
	walkNode(expression, (node) => {
		if (node.type !== 'Identifier') return;
		const start = bindingAt(node, state)?.declarations[0]?.start ?? -1;
		const inside = start >= expression.start && start < expression.end;
		named ||= !inside && !repeatItemBindsName(node.name, state) && inNestedTemplate(start, state);
	});
	if (!named) return { source: expressionSource(expression, state.source), definitions: [] };
	const inlined = inlineRenderLocals(expression, state, {
		leaveCaptureOwned: true,
		leaveRowItems: true,
		inlineAliases: true,
		inlineNestedFunctions: true,
		inlineOnly: (start) => inNestedTemplate(start, state),
	});
	return inlined.kind === 'inlined' ? inlined : null;
}

/** `item.tags` for a row's `const tags = item.tags`; null when a step is more than a plain member read. */
export function nestedLocalPath(expression: Node, state: WalkState): string | null {
	const value = unwrapTypeAssertion(expression);
	if (is.StaticMemberExpression(value)) {
		const base = nestedLocalPath(value.object, state);
		return base && graphMemberSource(base, value.property.name);
	}
	if (value.type !== 'Identifier') return null;
	const { name } = value;
	const symbolId = resolvedSymbolAt(state.semantic(), value.start);
	if (symbolId === null) return name;
	const declared = state.semantic().bindings[symbolId]!.declarations[0];
	if (!declared || !inNestedTemplate(declared.start, state)) return name;
	const local = classifyLocal(symbolId, name, state);
	if (local.kind === 'row-binding') return name;
	if (local.kind !== 'definition' || scriptOf(symbolId, state)) return null;
	const path = local.pattern
		? patternPaths(local.pattern)?.find((alias) => alias.name === name)?.path
		: [];
	const base = path && nestedLocalPath(local.init, state);
	return base ? path.reduce(graphMemberSource, base) : null;
}

/** An expression as the component's own body can evaluate it. */
export const bodyScopedSource = (node: Node, state: WalkState): string =>
	inlineNestedTemplateLocals(node, state, true) ?? expressionSource(node, state.source);

/** An expression naming row or arm locals that rename graph reads, spelled as those reads; null when it names none. */
export function spliceNestedRenames(
	node: Node,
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
	reads: ReadonlyArray<Node>,
	indexOf: (sourceOf: (test: Node, state: WalkState) => string | null) => string,
	state: WalkState,
): { readonly testComputedGraphNodeId?: string } {
	if (state.currentKeyedRepeatScopeIds.length > 0 || state.currentSharedDefinitionId) return {};
	return splicedTest(reads, indexOf, state, { inlineNestedFunctions: true });
}

/** The same for tests that name a const or call a function of the component body, which the browser cannot find. */
export function bodyLocalTest(
	reads: ReadonlyArray<Node>,
	indexOf: (sourceOf: (test: Node, state: WalkState) => string | null) => string,
	state: WalkState,
): { readonly testComputedGraphNodeId?: string } {
	if (state.currentKeyedRepeatScopeIds.length > 0 || state.currentSharedDefinitionId) return {};
	return splicedTest(
		reads,
		indexOf,
		state,
		{ inlineFunctions: reads.some((read) => namesBodyFunction(read, state)) },
		(definitions, dependencies) =>
			definitions.length > 0 &&
			// Nothing the browser can change decides it, so the server's render of it stands.
			!dependencies.every((dependency) => readsServerOnlyProp(dependency, state)) &&
			definitions.every((definition) =>
				isFunctionNode(definition)
					? !writesOutside(definition, state)
					: // A const over state or a prop keeps the value it had when the component ran.
						collectGraphDependencies(definition, state).length === 0,
			),
	);
}

function splicedTest(
	reads: ReadonlyArray<Node>,
	indexOf: (sourceOf: (test: Node, state: WalkState) => string | null) => string,
	state: WalkState,
	options: Parameters<typeof inlineRenderLocals>[2],
	followed: (definitions: ReadonlyArray<Node>, dependencies: ReadonlyArray<SemanticGraphDependency>) => boolean = () =>
		true,
): { readonly testComputedGraphNodeId?: string } {
	const inlined = new Map(reads.map((read) => [read, inlineRenderLocals(read, state, options)]));
	const definitions: Node[] = [];
	for (const read of inlined.values()) {
		if (read.kind !== 'inlined') return {};
		definitions.push(...read.definitions);
	}
	const dependencies = [...reads, ...definitions].flatMap((node) =>
		collectGraphDependencies(node, state).filter((read) => readsGraphRoot(read.source, state)),
	);
	if (!followed(definitions, dependencies)) return {};
	const sources = joinReadSources([dependencies])!;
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
export function nestedTemplateScopes(state: WalkState): ReadonlyArray<Span> {
	const cached = nestedTemplateScopeCache.get(state);
	if (cached) return cached;
	const spans: Span[] = [];
	const add = (...nodes: ReadonlyArray<Node | null | undefined>) => {
		for (const node of nodes) if (node) spans.push({ start: node.start, end: node.end });
	};
	walkNode(ownedProgram(state, state.source, state.filename), (candidate) => {
		if (candidate.type === 'JSXForExpression') add(candidate.body, candidate.empty);
		else if (candidate.type === 'JSXIfExpression') add(candidate.consequent, candidate.alternate);
		else if (candidate.type === 'JSXSwitchExpression') add(...candidate.cases);
		else if (candidate.type === 'JSXTryExpression')
			add(candidate.block, candidate.pending, candidate.handler?.body);
		else if (candidate.type === 'JSXElement' || candidate.type === 'JSXFragment')
			for (const child of candidate.children)
				if (tsrxNode(child).type === 'JSXCodeBlock') add(child);
	});
	nestedTemplateScopeCache.set(state, spans);
	return spans;
}

/**
 * A handler or callback runs as a browser symbol with no component body, so each body
 * local it reads is recomputed from its definition; any other local fails the build.
 */
export function inlineHandlerRenderLocals(
	node: Node,
	state: WalkState,
	handlerLabel: string,
): {
	readonly source: string;
	readonly definitionSpans: ReadonlyArray<SourceSpan>;
	readonly catchResets: ReadonlyMap<string, string>;
	readonly spellings?: ReadonlyArray<HandlerSpelling>;
} | null {
	if (state.currentSharedDefinitionId) return null;
	const inlined = inlineRenderLocals(node, state, {
		leaveCaptureOwned: true,
		leaveRowItems: true,
		inlineFunctions: true,
		namesApart: true,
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
		const undeclared = undeclaredCallOf(inlined.name, node, state);
		if (undeclared) {
			const refused = undeclaredCallDiagnostic({
				handlerLabel,
				localName: inlined.name,
				undeclared,
				filename: state.filename,
			});
			const { diagnostics } = state.graph;
			if (!diagnostics.some(({ message }) => message === refused.message)) diagnostics.push(refused);
			return null;
		}
		state.graph.diagnostics.push(
			handlerReadsRenderLocalDiagnostic({
				handlerLabel,
				localName: inlined.name,
				asState: changedLocalAsState(inlined.name, node, state),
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
		definitionSpans: inlined.definitions.map((definition) =>
			sourceSpan(definition, state.filename),
		),
		catchResets: inlined.catchResets,
		...(inlined.spellings ? { spellings: inlined.spellings } : {}),
	};
}

/** A row value written so a handler can work it out in the browser, or null when it reads a local no definition answers. */
export function rowHandlerValue(
	expression: Node,
	state: WalkState,
): {
	readonly source: string;
	readonly definitionSpans: ReadonlyArray<SourceSpan>;
	readonly spellings?: ReadonlyArray<HandlerSpelling>;
} | null {
	const inlined = inlineRenderLocals(expression, state, {
		leaveCaptureOwned: true,
		leaveRowItems: true,
		inlineFunctions: true,
		namesApart: true,
	});
	if (inlined.kind !== 'inlined') return null;
	for (const definition of inlined.definitions) collectDefinitionReads(definition, state);
	return {
		source: inlined.source,
		...(inlined.spellings ? { spellings: inlined.spellings } : {}),
		definitionSpans: inlined.definitions.map((definition) => sourceSpan(definition, state.filename)),
	};
}

/** A handler named by a const that a visible factory call returns: each run rebuilds it from that call, then calls it. */
export function factoryHandlerSource(
	name: Node,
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
	expression: Node,
	state: WalkState,
	options: CompositeReadOptions,
	// A row's text is written again with its row; a value handed to a component in the row is not.
	forProp = false,
): { readonly graphNodeId: string; readonly splicedSource?: string } | null {
	if ((!forProp && state.currentKeyedRepeatScopeIds.length > 0) || state.currentSharedDefinitionId) return null;
	const literal = is.oneOf(expression, ['ArrayExpression', 'ObjectExpression']);
	if (
		!isCompositeTemplateExpression(expression, options) &&
		expression.type !== 'CallExpression' &&
		!(forProp && literal) &&
		!namesNestedTemplateLocal(expression, state)
	)
		return null;
	const readSources = pureCompositeReadSources(expression, state, options);
	if (!readSources && (holdsMarkupOrWrite(expression) || callsUnseenFunction(expression, state))) return null;
	const inlineFunctions = !readSources || namesBodyFunction(expression, state);
	const inlined = inlineRenderLocals(expression, state, { inlineFunctions });
	if (inlined.kind !== 'inlined') return null;
	// Nothing to splice and readable as it is: the composite reader has already answered for it.
	if (readSources && inlined.definitions.length === 0) return null;
	if (
		inlineFunctions &&
		inlined.definitions.some((definition) => writesOutside(definition, state))
	)
		return null;
	if (forProp && inlined.definitions.some((definition) => keepsFirstValue(definition, state))) return null;
	const sources = joinReadSources([
		(readSources ?? collectGraphDependencies(expression, state)).filter((read) =>
			readsGraphRoot(read.source, state),
		),
		...inlined.definitions.map((definition) => collectGraphDependencies(definition, state)),
	])!;
	const lifted = mintTemplateExpressionComputed(literal ? `(${inlined.source})` : inlined.source, sources, state);
	if (lifted)
		for (const definition of new Set(inlined.definitions))
			collectDefinitionReads(definition, state);
	// A spliced function has no body to run in, so the update record carries the spliced call.
	return lifted && inlineFunctions && inlined.definitions.length > 0
		? { ...lifted, splicedSource: inlined.source }
		: lifted;
}

// A const over state or a prop, also through a function of the component, keeps the value it had when the component ran.
export function keepsFirstValue(definition: Node, state: WalkState): boolean {
	if (isFunctionNode(definition)) return false;
	const inlined = inlineRenderLocals(definition, state, { inlineFunctions: true, leaveRowItems: true });
	return [definition, ...(inlined.kind === 'inlined' ? inlined.definitions : [])].some(
		(node) => collectGraphDependencies(node, state).length > 0,
	);
}

/** What the body locals an expression names read: `first-value` when one is a const over state or a prop, `live` when a function of the component reads state. */
export function bodyLocalReads(expression: Node, state: WalkState): 'first-value' | 'live' | null {
	const inlined = inlineRenderLocals(expression, state, { inlineFunctions: true, leaveRowItems: true });
	if (inlined.kind !== 'inlined') return null;
	if (inlined.definitions.some((definition) => keepsFirstValue(definition, state))) return 'first-value';
	const read = new Set(
		inlined.definitions.flatMap((definition) =>
			collectGraphDependencies(definition, state).map(({ graphNodeId }) => graphNodeId),
		),
	);
	return state.graph.graphBindings.some(({ id, kind }) => read.has(id) && (kind === 'state' || kind === 'computed'))
		? 'live'
		: null;
}

/** Markup values and writes each have their own diagnostic. */
export const holdsMarkupOrWrite = (expression: Node): boolean =>
	hasNode(
		expression,
		(node) =>
			node.type.startsWith('JSX') ||
			node.type === 'AssignmentExpression' ||
			node.type === 'UpdateExpression' ||
			(node.type === 'UnaryExpression' && node.operator === 'delete'),
	);

// `label(count)` calls a function declared in the component body and `rows.filter(isDone)` hands one over: its definition is spliced.
export function namesBodyFunction(expression: Node, state: WalkState): boolean {
	let found = false;
	walkNode(expression, (candidate) => {
		if (found || candidate.type !== 'Identifier') return;
		const binding = bindingAt(candidate, state);
		found =
			!!binding && binding.scope.kind !== 'module' && declaredFunction(binding, state.semantic()) !== null;
	});
	return found;
}

// `board.actions[0]()` runs a function held in a value, and an undeclared name could be any function: either may read anything.
function callsUnseenFunction(expression: Node, state: WalkState): boolean {
	return hasNode(expression, (node) => {
		if (node.type !== 'CallExpression') return false;
		let callee = unwrapTypeAssertion(node.callee);
		while (callee.type === 'ParenthesizedExpression') callee = unwrapTypeAssertion(callee.expression);
		if (isFunctionNode(callee)) return false;
		if (callee.type === 'Identifier')
			return bindingAt(callee, state) === null && !GLOBAL_CONVERSION_FUNCTIONS.has(callee.name);
		return callee.type !== 'MemberExpression' || callee.computed;
	});
}

// A spliced function that assigns a name it did not declare would write from inside a render.
export function writesOutside(definition: Node, state: WalkState): boolean {
	if (!isFunctionNode(definition)) return false;
	let writes = false;
	walkNode(definition, (candidate) => {
		const target =
			candidate.type === 'AssignmentExpression'
				? candidate.left
				: candidate.type === 'UpdateExpression'
					? candidate.argument
					: null;
		if (writes || !target) return;
		let root: Node = target;
		while (root.type === 'MemberExpression') root = root.object;
		const scope = root.type === 'Identifier' ? bindingAt(root, state)?.scope.node : null;
		writes = !scope || scope.start < definition.start || scope.end > definition.end;
	});
	return writes;
}

// A const written inside an arm, row or `@{ }` re-runs with every render of that block, so a plain read of it is live.
function namesNestedTemplateLocal(expression: Node, state: WalkState): boolean {
	let root = expression;
	while (is.StaticMemberExpression(root)) root = root.object;
	if (root.type !== 'Identifier') return false;
	const declared = bindingAt(root, state)?.declarations[0]?.start;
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
const readsNameThroughAssertion = (expression: Node) =>
	readRoot(expression).type === 'Identifier' && memberReadPath(expression) === null;

// A flipped arm rebuilds from graph reads alone, so a body const it shows rides a computed of its definition.
/** The same lift for a value markup shows, which also takes a props-only composite: a flip rebuilds the arm from graph reads alone. */
export const liftArmShownValue = (expression: Node, state: WalkState) =>
	liftArmRenderLocalValue(expression, state, true);

export function liftArmRenderLocalValue(
	expression: Node,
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
	if (read && !readsHidingName(expression, state) && readsGraphRoot(read, state)) return null;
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
	readonly definitions: ReadonlyArray<Node>;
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
	readonly nodes: ReadonlyArray<Node>;
	readonly definitions: ReadonlyArray<Node>;
} | null {
	const nodes: Node[] = [];
	const definitions: Node[] = [];
	const inline = (node: Node): string | null => {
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
export function collectDefinitionReads(definition: Node, state: WalkState): void {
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

const graphPathOfName = (name: string, state: WalkState) =>
	resolveGraphPath(
		name,
		graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
		semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName ?? undefined),
	);

function readsGraph(name: string, state: WalkState): boolean {
	return Boolean(
		graphPathOfName(name, state) ??
		resolveSharedInstanceGraphPath(name, state.graph, state.currentComponentName) ??
		findSharedInstance(name, state.graph, state.currentComponentName),
	);
}

type LocalKind =
	| { readonly kind: 'graph' | 'capture-owned' | 'row-binding' | 'opaque' }
	| {
			readonly kind: 'definition';
			readonly init: Node;
			readonly named?: boolean;
			readonly pattern?: Node;
			/** Written again after its declaration, so only the script behind it gives its value. */
			readonly rewritten?: true;
	  };

// What a component-body local is, from its declaration: a graph cell declared later in the
// body, a value the capture pass owns, a @for row binding, a `const` definition to recompute,
// or none of these.
function classifyLocal(
	symbolId: number,
	name: string,
	state: WalkState,
	inlineFunctions = false,
	refuseLets = false,
): LocalKind {
	const binding = state.semantic().bindings[symbolId]!;
	if (binding.declarations.length !== 1) return { kind: 'opaque' };
	const declared = classifyDeclaration(binding, state, inlineFunctions, refuseLets);
	// A reassigned function's declaration is not the value a caller sees.
	if (
		declared.kind === 'definition' &&
		isFunctionNode(declared.init) &&
		binding.references.some((reference) => reference.isWrite)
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

function classifyDeclaration(
	binding: ModuleBinding,
	state: WalkState,
	inlineFunctions: boolean,
	refuseLets: boolean,
): LocalKind {
	const semantic = state.semantic();
	const name = binding.declarations[0]!;
	const loop = [...semantic.ancestors(name)].find((node) => node.type === 'JSXForExpression');
	if (loop && (contains(loop.left, name) || (loop.index && contains(loop.index, name))))
		return { kind: 'row-binding' };

	const nested = inNestedTemplate(name.start, state);
	// In a row or an arm, a `let` nothing writes after its declaration holds its first value, as a `const` does.
	const fixed = (declarator: Node) => {
		const statement = semantic.parentOf(declarator);
		return (
			statement?.type === 'VariableDeclaration' &&
			(statement.kind === 'const' ||
				(nested &&
					!refuseLets &&
					!binding.references.some(
						(reference) => reference.isWrite && reference.node.start !== name.start,
					)))
		);
	};

	const declaring = semantic.parentOf(name);
	if (declaring?.type === 'FunctionDeclaration' && declaring.id === name)
		return inlineFunctions
			? { kind: 'definition', init: declaring, named: true }
			: { kind: 'capture-owned' };

	const taken = [...semantic.ancestors(name)].find((node) => node.type === 'VariableDeclarator');
	if (nested && taken?.init && taken.id !== name && contains(taken.id, name))
		return fixed(taken)
			? { kind: 'definition', init: taken.init, pattern: taken.id }
			: { kind: 'opaque' };

	if (declaring?.type !== 'VariableDeclarator' || declaring.id !== name || !declaring.init)
		return { kind: 'opaque' };
	const constant = fixed(declaring);
	const init = unwrapTypeAssertion(declaring.init);
	if (callsFrameworkApi(init, state)) return { kind: 'graph' };
	if (inlineFunctions && constant && isFunctionNode(init)) return { kind: 'definition', init };
	if (isFunctionNode(init) || isClassInstanceValue(init, state.semantic))
		return { kind: 'capture-owned' };
	if (constant) return { kind: 'definition', init: declaring.init };
	return nested && !refuseLets && scriptOf(binding.id, state)
		? { kind: 'definition', init: declaring.init, rewritten: true }
		: { kind: 'opaque' };
}

const contains = (outer: Node, inner: Node): boolean =>
	inner.start >= outer.start && inner.start < outer.end;

// A framework call makes a graph cell or a handle, never a value to recompute; an unimported one is already an error.
function callsFrameworkApi(node: Node, state: WalkState): boolean {
	if (getFrameworkApiForCall(node, state.frameworkApiImports)) return true;
	const name = getCallName(node);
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
	init: Node,
	reference: Node,
	parent: Node | null,
	state: WalkState,
): { readonly why: string; readonly rewrite: string } | null {
	const call = unwrapTypeAssertion(init);
	if (call.type !== 'CallExpression') return null;
	const callee = unwrapTypeAssertion(call.callee);
	if (callee.type !== 'Identifier') return null;
	const calleeName = callee.name;
	const rewrite = `Write \`${name}\` as a const arrow in the component body that does the work itself, \`const ${name} = (event) => { … }\`, and keep anything it must remember between events in state().`;
	const binding = bindingAt(callee, state);
	const factory = binding && declaredFunction(binding, state.semantic());
	if (!factory) {
		const called = parent?.type === 'CallExpression' && parent.callee === reference;
		if (!called || (binding && binding.scope.kind !== 'module')) return null;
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

function declaredFunction(binding: ModuleBinding, semantic: ModuleSemantics): FunctionNode | null {
	const [name] = binding.declarations;
	const declaring = name && semantic.parentOf(name);
	if (declaring?.type === 'FunctionDeclaration' && declaring.id === name) return declaring;
	const init = unwrapTypeAssertion(constInitializer(binding, semantic));
	return isFunctionNode(init) ? init : null;
}

const returnsFunction = (fn: FunctionNode): boolean =>
	returnedExpressions(fn).some((value) => isFunctionNode(unwrapTypeAssertion(value)));

function onlyReturnsFunction({ async, generator, body }: FunctionNode): boolean {
	if (async || generator) return false;
	if (body?.type !== 'BlockStatement') return true;
	return body.body.length === 1 && body.body[0]!.type === 'ReturnStatement';
}
