import type {
	AssignmentExpression,
	CallExpression,
	Identifier,
	MemberExpression,
	Node,
	UnaryExpression,
	UpdateExpression,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import {
	asNodes,
	childNodes,
	isFunctionNode,
	memberKey,
	unwrapTypeAssertion,
} from '../../ast/nodes.ts';
import { expressionSource, sourceSpan } from '../../ast/source.ts';
import { memberStep } from '../../artifact-helpers/names.ts';
import {
	graphBindingMap,
	resolveGraphPath,
	semanticAliasMap,
} from '../../artifact-helpers/graph-paths.ts';
import {
	callWritesAssumedDiagnostic,
	stateClassMethodCallDiagnostic,
	stateWriteInComputedDiagnostic,
	stateWriteInTemplateDiagnostic,
	templateAsValueDiagnostic,
} from './diagnostics.ts';
import { memberReadPath } from './composite-reads.ts';
import { repeatRowBindsName } from './collect-repeat.ts';
import { readsPastRow } from './render-local-inline.ts';
import { callsSharedInstanceMethod, resolveSharedInstanceGraphPath } from './collect-shared.ts';
import { getFrameworkApiForCall } from './imports.ts';
import { assignedInstanceMethodCall, stateClassInstanceAt } from './state-class-instance.ts';
import type {
	FunctionParameterWrites,
	ModuleFunctionWrites,
	ParameterWrite,
	PlainValue,
	SemanticGraphBinding,
	SemanticStateWrite,
} from '../../artifacts.ts';
import type { DeferredComputedWrite, ImportedExport, WalkState } from './types.ts';
import type { ModuleBinding, ModuleSemantics } from './shared-ast.ts';
import { isComponentFunction, writeThroughLocal } from './write-through-locals.ts';
import {
	argumentWrites,
	FunctionWritesAnalysis,
	isReadingGlobalCallName,
} from './parameter-writes.ts';

export function collectAssignment(node: AssignmentExpression, state: WalkState): void {
	const { left: target, operator, right: value } = node;
	if (diagnoseBannedWriteSite(node, target, state)) return;
	// `cam.facing = 'front'` sets a device object's field: the device owns it, so it is no state write.
	if (state.deviceTarget?.writesDeviceObject(target, state)) return;

	state.graph.stateWrites.push({
		...writtenTarget(target, state),
		...sharedScope(state),
		...writeScope(state),
		targetSpan: sourceSpan(target, state.filename),
		...rowWriteScope(target, state),
		...throughField(target, state, 'assign'),
		operation: 'assign',
		assignmentOperator: operator === '=' ? undefined : operator,
		valueSource: expressionSource(value, state.source),
		...plainValueOf(value),
		valueSpan: sourceSpan(value, state.filename),
	});
}

function plainValueOf(expression: Node): { readonly plainValue?: PlainValue } {
	const node = unwrapValueWrappers(expression);
	if (node.type === 'Identifier') return node.name === 'undefined' ? { plainValue: {} } : {};
	const negated = node.type === 'UnaryExpression' && node.operator === '-';
	const literal = negated ? node.argument : node;
	if (literal.type !== 'Literal' || 'regex' in literal || 'bigint' in literal) return {};
	const { value } = literal;
	if (typeof value === 'number')
		return Number.isFinite(value) ? { plainValue: { value: negated ? -value : value } } : {};
	return negated ? {} : { plainValue: { value } };
}

export function collectUpdate(node: UpdateExpression, state: WalkState): void {
	const target = node.argument;
	if (diagnoseBannedWriteSite(node, target, state)) return;

	state.graph.stateWrites.push({
		...writtenTarget(target, state),
		...sharedScope(state),
		...writeScope(state),
		targetSpan: sourceSpan(target, state.filename),
		...rowWriteScope(target, state),
		...throughField(target, state, 'update'),
		operation: 'update',
		prefix: node.prefix,
		updateOperator: node.operator,
	});
}

// `Object.assign(target, ...sources)` onto state is a write of each member the sources carry.
export function collectObjectAssign(node: CallExpression, state: WalkState): void {
	const callee = unwrapChainExpression(node.callee);
	if (callee.type !== 'MemberExpression' || memberKey(callee) !== 'assign') return;
	const owner = unwrapValueWrappers(callee.object);
	if (owner.type !== 'Identifier' || owner.name !== 'Object' || !isGlobalReference(owner, state))
		return;
	const [first, ...sources] = node.arguments;
	if (!first) return;
	const target = unwrapPassedValue(first);
	if (isFreshValue(target, state)) return;
	if (target.type !== 'Identifier' && target.type !== 'MemberExpression') return;
	if (diagnoseBannedWriteSite(node, target, state)) return;

	state.graph.stateWrites.push({
		...writtenTarget(first, state),
		...sharedScope(state),
		...writeScope(state),
		targetSpan: sourceSpan(target, state.filename),
		...rowWriteScope(target, state),
		...throughField(target, state, 'call'),
		operation: 'call',
		method: 'assign',
		objectAssign: true,
		argumentSources: sources.map((source) => expressionSource(source, state.source)),
	});
}

// State a handler, or a function of the component, hands to a function that may change it in place; an unseen callee changes all of it.
export function collectPassedStateWrites(
	node: CallExpression,
	state: WalkState,
	certainty: 'known' | 'assumed' = 'assumed',
): void {
	const site = state.currentFunctionSite;
	if ((site !== 'handler' && site !== 'helper') || !state.currentComponentName) return;
	if (state.currentSharedDefinitionId || state.currentCreationSite === 'computed') return;
	const passedArguments = node.arguments.map((argument) => {
		const value = unwrapPassedValue(argument);
		if (value.type !== 'Identifier' && value.type !== 'MemberExpression') return null;
		const passed = passedState(value, state);
		return passed ? { value, passed } : null;
	});
	// Asking for an imported module's facts costs the host a second compile of this module.
	if (!passedArguments.some(Boolean)) return;
	const callee = calleeWrites(node, state);
	if (callee.kind === 'skip' || (site === 'helper' && handsBackSortedCopy(node, state))) return;
	const callSource = expressionSource(node, state.source);
	const calleeSource = expressionSource(node.callee, state.source);
	// A spread before an argument moves it to a parameter position no fact names.
	let shifted = false;
	node.arguments.forEach((argument, argumentIndex) => {
		if (argument.type === 'SpreadElement') {
			shifted = true;
			return;
		}
		const passedArgument = passedArguments[argumentIndex];
		if (!passedArgument) return;
		const { value, passed } = passedArgument;
		const facts = shifted ? null : callee.facts;
		const known = facts ? argumentWrites(facts, argumentIndex) : WHOLE_VALUE;
		// Lowering refuses a known write to a value nothing may write, as it refuses the same write in the handler.
		const writes =
			passed === 'writable' && certainty === 'assumed'
				? known
				: known.filter((write) => !write.assumed);
		if (writes.length === 0) return;
		const source = writtenTarget(value, state).target;
		for (const write of writes)
			state.graph.stateWrites.push({
				target: source + write.path.map(memberStep).join(''),
				...writeScope(state),
				targetSpan: sourceSpan(value, state.filename),
				...rowWriteScope(value, state),
				operation: 'call',
				passedTo: {
					argument: expressionSource(argument, state.source),
					argumentIndex,
					callee: calleeSource,
					...(write.assumed ? { assumed: true as const } : {}),
				},
				passedAt: { argument: argument.start, callee: node.callee.start },
			});
		// A function of the component may only ever run while it renders, where the warning would be wrong.
		if (site === 'handler' && (shifted || !callee.quiet) && writes.some((write) => write.assumed))
			state.graph.diagnostics.push(
				callWritesAssumedDiagnostic({
					call: callSource,
					argument: source,
					node: value,
					filename: state.filename,
				}),
			);
	});
}

// `return Array.from(rows).sort(compare)`: the copy is all the call changes, and no name here can reach the items through it.
function handsBackSortedCopy(node: CallExpression, state: WalkState): boolean {
	const root = calleeRoot(node.callee);
	if (!root || node.arguments.length !== 1 || !isFreshValue(node, state)) return false;
	const semantic = state.semantic();
	const from = semantic.references.find((reference) => reference.node.start === root.start)?.node;
	const copying = from && semantic.parentOf(from);
	const copy = copying && semantic.parentOf(copying);
	const member = copy?.start === node.start && copy.type === 'CallExpression' && semantic.parentOf(copy);
	if (!member || member.type !== 'MemberExpression' || member.object !== copy) return false;
	if (!receiverReturningMethods.has(memberKey(member) ?? '')) return false;
	const sorting = semantic.parentOf(member);
	const holder = sorting?.type === 'CallExpression' && semantic.parentOf(sorting);
	return (
		!!holder &&
		(holder.type === 'ReturnStatement' ||
			holder.type === 'ExpressionStatement' ||
			holder.type === 'ArrowFunctionExpression')
	);
}

// `user!`, `user as User` and `(user)` hand the call the same value.
function unwrapPassedValue(node: Node): Node {
	let current = node;
	for (;;) {
		const next: Node = unwrapTypeAssertion(unwrapValueWrappers(current));
		if (next === current) return next;
		current = next;
	}
}

// `boxes[1]!.cells` and `(boxes[1] as Box).cells` write `boxes[1].cells`; a link that may stop short stays as authored.
function writtenTarget(
	written: Node,
	state: WalkState,
): Pick<SemanticStateWrite, 'target' | 'authoredTarget'> {
	let target = written;
	// The emitted handler holds the target without parentheses around the whole of it.
	while (target.type === 'ParenthesizedExpression') target = target.expression;
	const authored = expressionSource(target, state.source);
	if (state.currentCreationSite === 'computed') return { target: authored };
	let wrapped = false;
	for (let cursor: Node = target; ; ) {
		const inner = unwrapPassedValue(cursor);
		wrapped ||= inner !== cursor;
		if (inner.type !== 'MemberExpression') break;
		if (inner.optional) return { target: authored };
		cursor = inner.object;
	}
	const path = wrapped ? memberReadPath(target, { throughTypeAssertions: true }) : null;
	return path ? { target: path, authoredTarget: authored } : { target: authored };
}

const WHOLE_VALUE: ReadonlyArray<ParameterWrite> = [{ path: [], assumed: true }];

type CalleeWrites =
	| { readonly kind: 'skip' }
	| {
			readonly kind: 'call';
			readonly facts: FunctionParameterWrites | null;
			// A platform function, or an import whose facts the host has not supplied yet.
			readonly quiet?: true;
	  };

const SKIP: CalleeWrites = { kind: 'skip' };
const UNSEEN: CalleeWrites = { kind: 'call', facts: null };
const UNSEEN_QUIETLY: CalleeWrites = { kind: 'call', facts: null, quiet: true };

// What the called function writes, decided by the binding its callee resolves to.
function calleeWrites(node: CallExpression, state: WalkState): CalleeWrites {
	if (getFrameworkApiForCall(node, state.frameworkApiImports)) return SKIP;
	const callee = unwrapValueWrappers(node.callee);
	const root = calleeRoot(callee);
	if (!root) return UNSEEN;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, root.start);
	if (symbolId === null) {
		const name = globalCallName(callee);
		// `collectObjectAssign` owns `Object.assign`.
		return name && (isReadingGlobalCallName(name) || name === 'Object.assign')
			? SKIP
			: UNSEEN_QUIETLY;
	}
	const binding = semantic.bindings[symbolId]!;
	const owner = bindingOwner(binding);
	if (owner === 'component') return SKIP;
	if (owner === 'local') return UNSEEN;

	const moduleImport = state.graph.moduleImports.find(
		(candidate) => candidate.localName === binding.name && candidate.typeOnly !== true,
	);
	if (!moduleImport) {
		if (callee !== root) return UNSEEN;
		return { kind: 'call', facts: moduleFunctionWrites(state).ofBinding(binding) };
	}
	const imported = importedExport(callee, state);
	if (!imported || imported.path.length > 0) return UNSEEN;
	const facts = importedExportFacts(imported, state);
	if (facts === undefined) return UNSEEN_QUIETLY;
	return { kind: 'call', facts: facts && 'members' in facts ? null : facts };
}

/** The export an imported name, or a member read below one, stands for. */
export function importedExport(node: Node, state: WalkState): ImportedExport | null {
	const path: string[] = [];
	let root = node;
	while (root.type === 'MemberExpression') {
		const key = memberKey(root);
		if (key === null) return null;
		path.unshift(key);
		root = unwrapValueWrappers(root.object);
	}
	if (root.type !== 'Identifier') return null;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, root.start);
	const binding = symbolId === null ? undefined : semantic.bindings[symbolId];
	if (!binding || bindingOwner(binding) !== 'module') return null;
	const moduleImport = state.graph.moduleImports.find(
		(candidate) => candidate.localName === binding.name && candidate.typeOnly !== true,
	);
	if (!moduleImport) return null;
	const name =
		moduleImport.kind === 'namespace' ? path.shift() : (moduleImport.importedName ?? 'default');
	return name === undefined
		? null
		: { type: 'ImportedExport', source: moduleImport.source, name, path };
}

/** What the build read of an imported function or class, or of a value that holds one: `null` for any other export, `undefined` until it has been asked. */
export function importedExportFacts(
	{ source, name, path }: ImportedExport,
	state: WalkState,
): ModuleFunctionWrites[string] | null | undefined {
	const facts = state.importedFunctionWrites[source];
	if (facts) return heldFunction(facts, [name, ...path]);
	const requests = (state.graph.importedFunctionWriteRequests ??= []);
	if (!requests.includes(source)) requests.push(source);
	return undefined;
}

/** The function, class or holder of one that `path` leads to. */
function heldFunction(
	facts: ModuleFunctionWrites,
	[name, ...path]: ReadonlyArray<string>,
): ModuleFunctionWrites[string] | null {
	const found = name !== undefined && Object.hasOwn(facts, name) ? facts[name]! : null;
	if (!found || path.length === 0) return found;
	return 'members' in found ? heldFunction(found.members, path) : null;
}

function calleeRoot(callee: Node): Identifier | null {
	let cursor = callee;
	for (;;) {
		cursor = unwrapValueWrappers(cursor);
		if (cursor.type === 'Identifier') return cursor;
		if (cursor.type === 'MemberExpression') cursor = cursor.object;
		else if (cursor.type === 'CallExpression') cursor = cursor.callee;
		else return null;
	}
}

// Where a callee's root is declared: the module, the component body, or a function inside it.
function bindingOwner(binding: ModuleBinding): 'module' | 'component' | 'local' {
	for (const scope of binding.scope.ancestors()) {
		if (scope.kind !== 'function') continue;
		return isComponentFunction(scope.node) ? 'component' : 'local';
	}
	return 'module';
}

function globalCallName(callee: Node): string | null {
	if (callee.type === 'Identifier') return callee.name;
	if (callee.type !== 'MemberExpression') return null;
	const object = unwrapValueWrappers(callee.object);
	return object.type === 'Identifier' ? `${object.name}.${memberKey(callee) ?? ''}` : null;
}

const moduleFunctionWritesByState = new WeakMap<WalkState, FunctionWritesAnalysis>();

export function moduleFunctionWrites(state: WalkState): FunctionWritesAnalysis {
	let analysis = moduleFunctionWritesByState.get(state);
	if (!analysis) {
		analysis = new FunctionWritesAnalysis(state.semantic());
		moduleFunctionWritesByState.set(state, analysis);
	}
	return analysis;
}

// The argument names component state directly, not a handler local of the same name.
// Names are checked before the local-shadowing check, which analyzes the whole module.
function passedState(value: Node, state: WalkState): 'writable' | 'read-only' | null {
	const source = writtenTarget(value, state).target;
	if (repeatRowBindsName(source, state)) {
		if (writeThroughLocal(value, state, 'call')) return null;
		return rowWriteScope(value, state).rowRepeatId !== undefined ? 'writable' : null;
	}
	const direct = resolveGraphPath(
		source,
		graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName),
		semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName),
	);
	const resolved = direct
		? direct.binding.sharedDefinitionId === undefined
			? direct
			: null
		: resolveSharedInstanceGraphPath(source, state.graph, state.currentComponentName);
	if (!resolved) return null;
	if (!direct && startsPrimitive(resolved.binding, resolved.path)) return null;
	if (resolved.binding.kind !== 'state' && resolved.binding.kind !== 'computed') return null;
	if (resolved.path.length === 0 && resolved.binding.valueKind === 'scalar') return null;
	if (writeThroughLocal(value, state, 'call')) return null;
	return resolved.binding.kind === 'state' && resolved.binding.writable
		? 'writable'
		: 'read-only';
}

// A call cannot change a string, number or boolean it is handed.
function startsPrimitive(binding: SemanticGraphBinding, path: ReadonlyArray<string>): boolean {
	if (binding.initialValueKnown !== true) return false;
	let value: unknown = binding.initialValue;
	for (const segment of path) {
		if (typeof value !== 'object' || value === null) return false;
		value = (value as Record<string, unknown>)[segment];
	}
	return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

export function collectCollectionCall(node: CallExpression, state: WalkState): void {
	const callee = unwrapChainExpression(node.callee);
	if (callee.type !== 'MemberExpression') return;
	// A receiver the bindings show is a class instance is not a collection, whatever its method is named.
	if (refuseStateClassMethodCall(node, callee, state)) return;

	const method = memberKey(callee);
	if (!method || !isMutatingCollectionMethod(method)) return;

	const target = unwrapChainExpression(callee.object);
	if (namesWholeModule(target, state)) return;
	if (callsSharedInstanceMethod(unwrapPassedValue(target), method, state)) return;
	if (isFreshValue(target, state)) return;
	if (diagnoseBannedWriteSite(node, target, state)) return;

	for (const argument of node.arguments) {
		const templateValue = findTemplateValue(argument, state.handledTemplateValues);
		if (!templateValue) continue;
		state.graph.diagnostics.push(
			templateAsValueDiagnostic({
				siteSource: expressionSource(node, state.source),
				node: templateValue,
				filename: state.filename,
			}),
		);
		markTemplateValueHandled(templateValue, state);
	}

	state.graph.stateWrites.push({
		...writtenTarget(target, state),
		...sharedScope(state),
		...writeScope(state),
		targetSpan: sourceSpan(target, state.filename),
		...rowWriteScope(target, state),
		...throughField(target, state, 'call'),
		operation: 'call',
		method,
		argumentSources: node.arguments.map((argument) => expressionSource(argument, state.source)),
		optional: node.optional || callee.optional || node.callee.type === 'ChainExpression',
	});
}

function refuseStateClassMethodCall(
	node: CallExpression,
	callee: MemberExpression,
	state: WalkState,
): boolean {
	if (callee.computed) return false;
	const receiver = unwrapChainExpression(callee.object);
	const held =
		stateClassInstanceAt(receiver, state) ??
		assignedInstanceMethodCall(receiver, memberKey(callee), state);
	if (!held) return false;
	let reported = reportedClassMethodCalls.get(state);
	if (!reported) reportedClassMethodCalls.set(state, (reported = new WeakSet()));
	if (!reported.has(node)) {
		reported.add(node);
		state.graph.diagnostics.push(
			stateClassMethodCallDiagnostic({
				stateName: held.binding.name,
				callSource: expressionSource(node, state.source),
				constructorName: held.instance.constructorName,
				sourceSpan: sourceSpan(node, state.filename),
			}),
		);
	}
	return true;
}

// The walk can reach one call twice (a write's value is walked again for nested writes).
const reportedClassMethodCalls = new WeakMap<WalkState, WeakSet<Node>>();

const TEMPLATE_VALUES = [
	'JSXElement',
	'JSXFragment',
	'JSXIfExpression',
	'JSXForExpression',
	'JSXSwitchExpression',
	'JSXTryExpression',
] as const satisfies readonly Node['type'][];

export function findTemplateValue(
	node: Node | null | undefined,
	handled: WeakSet<object>,
): Node | null {
	if (!node) return null;
	if (handled.has(node)) return null;
	if (is.oneOf(node, TEMPLATE_VALUES)) return node;
	if (node.type !== 'ArrayExpression') return null;
	for (const element of asNodes(node.elements)) {
		const found = findTemplateValue(element, handled);
		if (found) return found;
	}
	return null;
}

// Side record, never a rewrite of `node.type`: the parsed tree is shared between
// compiles of the same source, so a mark written into it would outlive this walk.
export function markTemplateValueHandled(node: Node, state: WalkState): void {
	state.handledTemplateValues.add(node);
}

export function collectDelete(node: UnaryExpression, state: WalkState): void {
	const { argument } = node;
	const target = unwrapChainExpression(argument);
	if (target.type !== 'MemberExpression') return;
	if (diagnoseBannedWriteSite(node, target, state)) return;

	state.graph.stateWrites.push({
		...writtenTarget(argument, state),
		...sharedScope(state),
		...writeScope(state),
		targetSpan: sourceSpan(argument, state.filename),
		...rowWriteScope(target, state),
		...throughField(target, state, 'delete'),
		operation: 'delete',
		optional: target.optional || argument.type === 'ChainExpression',
	});
}

/** The generic walk's write cases, applied inside a write's value and nested function bodies. */
export function collectWritesIn(node: Node, state: WalkState): void {
	if (node.type === 'AssignmentExpression') {
		collectAssignment(node, state);
		collectWritesIn(node.right, state);
		return;
	}

	if (node.type === 'UpdateExpression') {
		collectUpdate(node, state);
		return;
	}

	if (node.type === 'UnaryExpression' && node.operator === 'delete') {
		collectDelete(node, state);
		return;
	}

	if (getFrameworkApiForCall(node, state.frameworkApiImports) === 'computed') return;

	if (node.type === 'CallExpression') {
		collectCollectionCall(node, state);
		collectObjectAssign(node, state);
		collectPassedStateWrites(node, state, 'known');
	}

	for (const child of childNodes(node)) collectWritesIn(child, state);
}

/**
 * The source range of the expression a single collection is walking. A name
 * declared inside it is that expression's own binding, so a use of it refers to
 * the local rather than to graph state - whatever the two are called.
 */
export type ReadRegion = {
	readonly start: number;
	readonly end: number;
};

export function collectExpressionReads(node: Node | null | undefined, state: WalkState): void {
	if (node) collectReadsIn(node, state, node);
}

// What a binding pattern evaluates: its defaults and its computed keys.
function collectPatternReads(pattern: Node, state: WalkState, region: ReadRegion): void {
	if (pattern.type === 'AssignmentPattern') {
		collectPatternReads(pattern.left, state, region);
		collectReadsIn(pattern.right, state, region);
	} else if (pattern.type === 'RestElement') {
		collectPatternReads(pattern.argument, state, region);
	} else if (pattern.type === 'ArrayPattern') {
		for (const element of asNodes(pattern.elements)) collectPatternReads(element, state, region);
	} else if (pattern.type === 'ObjectPattern') {
		for (const property of pattern.properties) {
			if (property.type === 'Property' && property.computed)
				collectReadsIn(property.key, state, region);
			collectPatternReads(
				property.type === 'Property' ? property.value : property,
				state,
				region,
			);
		}
	}
}

function collectReadsIn(node: Node, state: WalkState, region: ReadRegion): void {
	if (isFunctionNode(node)) {
		// Parameters and the function's own name are declarations; only a parameter's defaults read.
		for (const parameter of node.params) collectPatternReads(parameter, state, region);
		if (node.body) collectReadsIn(node.body, state, region);
		return;
	}

	if (node.type === 'CatchClause') {
		// The caught binding is a declaration, not a read.
		collectReadsIn(node.body, state, region);
		return;
	}

	if (node.type === 'VariableDeclaration') {
		// Only the initializers read; the declared patterns bind.
		for (const { init } of node.declarations) if (init) collectReadsIn(init, state, region);
		return;
	}

	if (node.type === 'AssignmentExpression') {
		const operator = typeof node.operator === 'string' ? node.operator : '=';
		if (operator !== '=') {
			collectReadsIn(node.left, state, region);
		}
		collectReadsIn(node.right, state, region);
		return;
	}

	if (node.type === 'UpdateExpression') {
		collectReadsIn(node.argument, state, region);
		return;
	}

	if (node.type === 'UnaryExpression' && node.operator === 'delete') {
		collectDeleteComputedPropertyReads(node.argument, state, region);
		return;
	}

	if (node.type === 'CallExpression') {
		const { callee } = node;
		if (callee.type === 'MemberExpression') {
			const method = memberKey(callee);
			if (
				method &&
				((isMutatingCollectionMethod(method) &&
					!namesWholeModule(callee.object, state) &&
					!callsSharedInstanceMethod(
						unwrapChainExpression(callee.object),
						method,
						state,
					)) ||
					callsMethodOnReadValue(callee, state))
			) {
				collectReadsIn(callee.object, state, region);
				for (const argument of node.arguments) collectReadsIn(argument, state, region);
				return;
			}
			// An optional method callee stays one read: the handle-call and callback-slot paths match it whole.
			if (
				hasOptionalLink(callee) &&
				namesABinding(callee) &&
				!readsElementHandle(callee.object, state)
			) {
				addStateRead(callee, state, region);
				if (callee.computed) collectReadsIn(callee.property, state, region);
				for (const argument of node.arguments) collectReadsIn(argument, state, region);
				return;
			}
		}
	}

	if (node.type === 'ChainExpression') {
		collectReadsIn(node.expression, state, region);
		return;
	}

	if (node.type === 'Property') {
		// A static key names a field; it reads nothing. A computed one evaluates
		// an expression, exactly as `a[b]` does. Shorthand `{ count }` parses to a
		// key and a value node over the same identifier, so visiting only the value
		// records the single read the source actually writes.
		if (node.computed === true) {
			collectReadsIn(node.key, state, region);
		}
		collectReadsIn(node.value, state, region);
		return;
	}

	if (node.type === 'MemberExpression') {
		// A member path standing on a computed value - `(a ? b : c).length`, a
		// template literal, a call result - names no binding, so recording the
		// whole spelling as one read hides the graph reads inside the receiver.
		// An optional link can short-circuit, so the read stops at the value before it.
		if (
			!namesABinding(node) ||
			hasOptionalLink(node) ||
			chainKeysIntoOneStateCell(node, state)
		) {
			collectReadsIn(node.object, state, region);
			if (node.computed === true) {
				collectReadsIn(node.property, state, region);
			}
			return;
		}

		addStateRead(node, state, region);
		collectChainKeyReads(node, state, region);
		return;
	}

	if (node.type === 'Identifier') {
		addStateRead(node, state, region);
		return;
	}

	for (const child of childNodes(node)) {
		collectReadsIn(child, state, region);
	}
}

/**
 * Whether `callee` calls a method *on* a read value rather than calling a member
 * the graph itself declares.
 *
 * `otp.value.slice(0, n)` reads `otp.value` and calls a string method on it, so
 * the read has to land on the receiver: recording it at the whole callee chain
 * lowers to `read(id, ["value", "slice"])(0, n)`, a detached function invoked
 * with no `this`. `otp.onChange?.(code)` and `otp.commit()` are the other shape -
 * the member itself is the callable the graph holds - and their read stays at
 * the chain so the callback-slot and shared-method paths keep matching it.
 *
 * A graph-declared callable is always written directly on the binding, so a
 * receiver that is itself a member path is a value. A binding whose cell holds a
 * scalar, an array, or a derived result is a value too: only an object cell can
 * carry the shared methods and callback slots the graph declares, so anything
 * else names an `Array.prototype`/`String.prototype`-style method on the value.
 */
function callsMethodOnReadValue(callee: MemberExpression, state: WalkState): boolean {
	if (callee.computed) return false;

	const object = unwrapValueWrappers(callee.object);
	if (object.type === 'MemberExpression') return true;
	// Anything that is neither a name nor a member path is a value the expression
	// computed - a ternary, a template literal, a call result - so the method sits
	// on that value and the reads to record live inside it.
	if (!is.oneOf(object, BINDING_ROOTS)) return true;
	if (object.type !== 'Identifier') return false;

	const resolved = graphPathOf(object, state);
	if (!resolved) return false;
	// A destructured prop (`{ dock }`) aliases `props.dock`: the receiver is already a member path.
	if (resolved.binding.kind === 'prop' && resolved.path.length > 0) return true;

	if (resolved.binding.kind === 'computed') return true;
	// A state() cell holds serializable data, never a callable the graph declares.
	if (resolved.binding.kind === 'state' && resolved.binding.valueKind === 'unknown') return true;
	return resolved.binding.valueKind === 'scalar' || resolved.binding.valueKind === 'array';
}

/** The graph value a name or member path spells, in the scope being walked. */
function graphPathOf(node: Node, state: WalkState) {
	const source = expressionSource(node, state.source);
	return source
		? resolveGraphPath(
				source,
				graphBindingMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName),
				semanticAliasMap(state.graph, state.currentSharedDefinitionId, state.currentComponentName),
			)
		: null;
}

function collectDeleteComputedPropertyReads(
	argument: Node,
	state: WalkState,
	region: ReadRegion,
): void {
	const target = unwrapChainExpression(argument);
	if (target.type === 'MemberExpression' && target.computed)
		collectReadsIn(target.property, state, region);
}

function diagnoseBannedWriteSite(node: Node, target: Node, state: WalkState): boolean {
	const diagnosticInput = {
		source: expressionSource(node, state.source),
		target: expressionSource(target, state.source),
		targetSpan: sourceSpan(target, state.filename),
		filename: state.filename,
	};

	if (state.currentCreationSite === 'computed') {
		const through = writeThroughLocal(target, state, 'assign');
		if (through && through.kind !== 'local') {
			const refusal = stateWriteInComputedDiagnostic(diagnosticInput);
			state.graph.diagnostics.push(through.warns ? { ...refusal, severity: 'warning' } : refusal);
			return true;
		}
		// The rule bans writing *graph state* from a derive, because that is the
		// self-waking cycle. Writing a local accumulator or a plain object that
		// happens to live inside the derive is ordinary JavaScript. Whether the
		// target is graph state can depend on a binding declared later in the
		// component body, so the decision is deferred to a post-walk pass that
		// sees the finished graph.
		deferComputedWrite(target, diagnosticInput, state);
		return false;
	}

	if (state.currentHostNodeId && state.currentTextTarget) {
		state.graph.diagnostics.push(stateWriteInTemplateDiagnostic(diagnosticInput));
		return true;
	}

	return false;
}

function deferComputedWrite(
	target: Node,
	diagnosticInput: DeferredComputedWrite['diagnosticInput'],
	state: WalkState,
): void {
	const targetSource = expressionSource(target, state.source);
	// A binding declared inside the derive shadows any graph binding of the same
	// name, so it can never be the graph cell.
	if (rootBindsInsideRegion(target, state, enclosingFunctionRegion(target, state))) return;

	state.deferredComputedWrites.push({
		writeIndex: state.graph.stateWrites.length,
		targetSource,
		diagnosticInput,
		sharedDefinitionId: state.currentSharedDefinitionId,
		componentName: state.currentComponentName,
	});
}

// Post-walk decision for every write recorded inside a computed body. Only a
// target that resolves to a graph binding (state, computed, shared, or prop) is
// the self-waking cycle the rule exists to stop; the recorded write for such a
// target is dropped so downstream passes never lower a banned write.
export function collectComputedWriteDiagnostics(state: WalkState): void {
	if (state.deferredComputedWrites.length === 0) return;

	const bannedWriteIndexes = new Set<number>();
	for (const candidate of state.deferredComputedWrites) {
		const resolved = resolveGraphPath(
			candidate.targetSource,
			graphBindingMap(state.graph, candidate.sharedDefinitionId, candidate.componentName),
			semanticAliasMap(state.graph, candidate.sharedDefinitionId, candidate.componentName),
		);
		if (!resolved) continue;
		state.graph.diagnostics.push(stateWriteInComputedDiagnostic(candidate.diagnosticInput));
		bannedWriteIndexes.add(candidate.writeIndex);
	}

	if (bannedWriteIndexes.size === 0) return;
	const kept = state.graph.stateWrites.filter((_, index) => !bannedWriteIndexes.has(index));
	state.graph.stateWrites.length = 0;
	state.graph.stateWrites.push(...kept);
}

/**
 * The function a node sits directly inside. A write reaches the deferred path
 * only while the walk is inside a derive body and outside any function nested in
 * it, so the innermost function around the write is exactly that derive body.
 */
function enclosingFunctionRegion(node: Node, state: WalkState): ReadRegion | null {
	const semantic = state.semantic();
	const analyzed = semantic.nodeAt(node.start);
	if (!analyzed) return null;
	for (const scope of semantic.scopeOf(analyzed).ancestors())
		if (scope.kind === 'function') return scope.node;
	return null;
}

function unwrapChainExpression(node: Node): Node {
	return node.type === 'ChainExpression' ? node.expression : node;
}

/**
 * Strips the wrappers that change no value - authored parentheses and the
 * optional-chain marker - so a receiver is judged by what it actually is.
 */
function unwrapValueWrappers(node: Node): Node {
	let current = node;
	while (current.type === 'ChainExpression' || current.type === 'ParenthesizedExpression')
		current = current.expression;
	return current;
}

/** What can be the root of a path that names a binding. */
const BINDING_ROOTS = ['Identifier', 'ThisExpression', 'Super'] as const;

/** The members of `a.b?.c` from the last back to the first, and `a`. */
function memberChain(node: Node): { readonly members: MemberExpression[]; readonly root: Node } {
	const members: MemberExpression[] = [];
	let current = unwrapValueWrappers(node);
	while (current.type === 'MemberExpression') {
		members.push(current);
		current = unwrapValueWrappers(current.object);
	}
	return { members, root: current };
}

/**
 * Whether a member path spells out a binding - `tree.typeahead`, `items[i].label` -
 * rather than reaching into a value the surrounding expression just computed.
 */
function namesABinding(node: Node): boolean {
	return is.oneOf(memberChain(node).root, BINDING_ROOTS);
}

export function hasOptionalLink(node: Node): boolean {
	return memberChain(node).members.some((member) => member.optional);
}

// `users[sel]` over one component state() cell reads the cell whole and the key,
// the rule a template position already follows; a shared instance's members are
// separate cells, so a key into one stays a dynamic-path refusal.
function chainKeysIntoOneStateCell(node: MemberExpression, state: WalkState): boolean {
	return memberChain(node).members.some((member) => keysIntoOneStateCell(member, state));
}

function keysIntoOneStateCell(node: MemberExpression, state: WalkState): boolean {
	if (!node.computed || node.property.type === 'Literal') return false;
	const object = unwrapValueWrappers(node.object);
	const resolved = namesABinding(object) ? graphPathOf(object, state) : null;
	if (!resolved) return false;
	// A handle is one value however it is reached: `els[i]` reads the handle and the key.
	if (resolved.binding.kind === 'element') return resolved.path.length === 0;
	return (
		(resolved.binding.kind === 'state' || resolved.binding.kind === 'computed') &&
		resolved.binding.sharedDefinitionId === undefined
	);
}

// A DOM method off a handle is no graph callable, so its read stops at the handle like any optional link.
function readsElementHandle(node: Node, state: WalkState): boolean {
	const receiver = unwrapValueWrappers(node);
	return namesABinding(receiver) && graphPathOf(receiver, state)?.binding.kind === 'element';
}

// A key anywhere along the chain is evaluated, not only the outermost one: `places[view.i].y` reads `view.i`.
function collectChainKeyReads(node: MemberExpression, state: WalkState, region: ReadRegion): void {
	for (const { computed, property } of memberChain(node).members)
		if (computed) collectReadsIn(property, state, region);
}

function addStateRead(node: Node, state: WalkState, region: ReadRegion): void {
	const source = expressionSource(node, state.source);
	if (!source) return;
	if (rootBindsInsideRegion(node, state, region)) return;
	// An enclosing @for owns this name for the row, so no component-level or
	// module-level node answers for it however the two happen to be spelled.
	if (repeatRowBindsName(source, state) && !readsPastRow(node, state)) return;

	const resolved = graphPathOf(node, state);

	state.graph.stateReads.push({
		source,
		...sharedScope(state),
		...(resolved?.bindingId ? { bindingId: resolved.bindingId } : {}),
		...(resolved?.componentName
			? { componentName: resolved.componentName }
			: state.currentComponentName
				? { componentName: state.currentComponentName }
				: {}),
		sourceSpan: sourceSpan(node, state.filename),
	});
}

/**
 * Whether the leftmost identifier of a read - the root of `items[i].label`, of
 * `session.user`, or of a bare `count` - refers to a binding the collected
 * expression declares itself.
 *
 * The question is asked of yuku's resolved references rather than of a set of
 * names, because only resolution can tell a use of the graph cell from a use of
 * a local that happens to share its name: `var` hoisting past the declaration
 * site, a sibling block whose binding is out of scope here, a parameter that
 * shadows for the whole body. A binding declared inside the collected
 * expression is one the expression owns, so a use of it is not a graph read.
 */
export function rootBindsInsideRegion(
	node: Node,
	state: WalkState,
	region: ReadRegion | null,
): boolean {
	if (!region) return false;

	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, readRoot(node).start);
	if (symbolId === null) return false;
	const { start, end } = semantic.bindings[symbolId]!.scope.node;
	return start >= region.start && end <= region.end;
}

/** What a member path is read from, behind any parentheses and type assertions: `a` for `(a as T).b?.c`. */
export function readRoot(node: Node): Node {
	let root = node;
	for (;;) {
		const inner: Node =
			root.type === 'MemberExpression'
				? root.object
				: root.type === 'ChainExpression'
					? root.expression
					: unwrapTypeAssertion(root);
		if (inner === root) return root;
		root = inner;
	}
}

/**
 * Identifier uses indexed by where they start, built once per analyzed module.
 * Type-position uses are skipped: they never contribute a runtime read, and
 * indexing them would let a type annotation answer for the value beside it.
 */
const valueReferenceSymbolsByOffset = new WeakMap<ModuleSemantics, Map<number, number>>();

/** The binding an identifier use at `offset` resolves to, if it resolves. */
export function resolvedSymbolAt(semantic: ModuleSemantics, offset: number): number | null {
	let symbolsByOffset = valueReferenceSymbolsByOffset.get(semantic);
	if (!symbolsByOffset) {
		symbolsByOffset = new Map<number, number>();
		for (let referenceId = 0; referenceId < semantic.references.length; referenceId += 1) {
			if (semantic.references[referenceId]!.inTypePosition) continue;
			const symbolId = semantic.references[referenceId]!.binding?.id ?? null;
			if (symbolId === null) continue;
			const start = semantic.references[referenceId]!.node.start;
			if (!symbolsByOffset.has(start)) symbolsByOffset.set(start, symbolId);
		}
		valueReferenceSymbolsByOffset.set(semantic, symbolsByOffset);
	}

	return symbolsByOffset.get(offset) ?? null;
}

type ValueReference = {
	readonly start: number;
	readonly name: string;
	readonly declaredIn: { readonly start: number; readonly end: number } | null;
};

const valueReferencesByStart = new WeakMap<ModuleSemantics, ReadonlyArray<ValueReference>>();

function valueReferences(semantic: ModuleSemantics): ReadonlyArray<ValueReference> {
	let references = valueReferencesByStart.get(semantic);
	if (references) return references;
	const list: ValueReference[] = [];
	for (const reference of semantic.references) {
		if (reference.inTypePosition) continue;
		const scope = reference.binding?.scope.node;
		list.push({
			start: reference.node.start,
			name: reference.name,
			declaredIn: scope ? { start: scope.start, end: scope.end } : null,
		});
	}
	references = list.sort((left, right) => left.start - right.start);
	valueReferencesByStart.set(semantic, references);
	return references;
}

function referencesWithin({ start, end }: Node, state: WalkState): ReadonlyArray<ValueReference> {
	const references = valueReferences(state.semantic());
	let low = 0;
	let high = references.length;
	while (low < high) {
		const middle = (low + high) >>> 1;
		if (references[middle]!.start < start) low = middle + 1;
		else high = middle;
	}
	let stop = low;
	while (stop < references.length && references[stop]!.start < end) stop += 1;
	return references.slice(low, stop);
}

/**
 * The names an expression reads, in source order, as scope analysis resolves them:
 * a property name or object key is not a read, and a name declared inside the
 * expression or bound by an enclosing row is not the outer binding it shadows.
 */
export function expressionReadNames(node: Node, state: WalkState): ReadonlyArray<string> {
	const names = new Set<string>();
	for (const { name, declaredIn } of referencesWithin(node, state)) {
		if (declaredIn && declaredIn.start >= node.start && declaredIn.end <= node.end) continue;
		if (name === 'undefined' || repeatRowBindsName(name, state)) continue;
		names.add(name);
	}
	return [...names];
}

/** The names an expression reads that nothing in this file declares, so they come from the global scope. */
export function expressionGlobalNames(node: Node, state: WalkState): ReadonlyArray<string> {
	const names = new Set<string>();
	for (const { name, declaredIn } of referencesWithin(node, state))
		if (!declaredIn && name !== 'undefined') names.add(name);
	return [...names];
}

/**
 * The keyed repeat whose row item this write target is rooted in. Decided by the
 * binding the root identifier resolves to, so a handler local that shadows the
 * item name is not mistaken for the row.
 */
function throughField(
	target: Node,
	state: WalkState,
	operation: SemanticStateWrite['operation'],
): { readonly through?: NonNullable<ReturnType<typeof writeThroughLocal>> } {
	if (!state.currentFunctionSite) return {};
	const through = writeThroughLocal(target, state, operation);
	return through ? { through } : {};
}

function rowWriteScope(
	target: Node,
	state: WalkState,
): { readonly rowRepeatId?: string; readonly rowItemPath?: ReadonlyArray<string> } {
	if (state.currentKeyedRepeatScopeIds.length === 0) return {};
	const indexed = indexedRowWrite(target, state);
	if (indexed) return indexed;
	const root = writeTargetRootIdentifier(target);
	if (!root) return {};

	for (let index = state.currentKeyedRepeatScopeIds.length - 1; index >= 0; index -= 1) {
		const repeatId = state.currentKeyedRepeatScopeIds[index]!;
		const repeat = state.graph.keyedRepeats.find((candidate) => candidate.id === repeatId);
		if (repeat?.itemName !== root.name) continue;

		const span = state.keyedRepeatItemSpans.get(repeatId);
		const semantic = state.semantic();
		const symbolId = resolvedSymbolAt(semantic, root.start);
		if (!span || symbolId === null) return {};
		const declaration = semantic.bindings[symbolId]!.declarations[0]!;
		return declaration.start >= span.start && declaration.end <= span.end
			? { rowRepeatId: repeatId }
			: {};
	}

	return {};
}

/**
 * `list[i].field` inside a `@for (const item of list; index i; ...)` row, where
 * `list` and `i` resolve to that row's own collection and index bindings, is a
 * write through the row item: `item.field`.
 */
function indexedRowWrite(
	target: Node,
	state: WalkState,
): { readonly rowRepeatId: string; readonly rowItemPath: ReadonlyArray<string> } | null {
	const itemPath: string[] = [];
	let cursor = unwrapPassedValue(target);
	while (cursor.type === 'MemberExpression') {
		const segment = memberKey(cursor);
		if (segment === null) {
			const rowRepeatId = rowIndexedBy(cursor, state);
			return rowRepeatId ? { rowRepeatId, rowItemPath: itemPath } : null;
		}
		itemPath.unshift(segment);
		cursor = unwrapPassedValue(cursor.object);
	}
	return null;
}

function rowIndexedBy({ object, property }: MemberExpression, state: WalkState): string | null {
	if (property.type !== 'Identifier') return null;
	const semantic = state.semantic();
	const indexSymbol = resolvedSymbolAt(semantic, property.start);
	if (indexSymbol === null) return null;
	const declared = semantic.bindings[indexSymbol]!.declarations[0]?.start;
	for (const repeatId of [...state.currentKeyedRepeatScopeIds].reverse()) {
		const header = state.keyedRepeatIndexes.get(repeatId);
		if (!header || header.index.start !== declared) continue;
		return sameReference(object, header.collection, semantic) ? repeatId : null;
	}
	return null;
}

// Same binding at the root and the same static member names after it.
export function sameReference(left: Node, right: Node, semantic: ModuleSemantics): boolean {
	if (left.type === 'Identifier' && right.type === 'Identifier') {
		const symbol = resolvedSymbolAt(semantic, left.start);
		return symbol !== null && symbol === resolvedSymbolAt(semantic, right.start);
	}
	return (
		is.StaticMemberExpression(left) &&
		is.StaticMemberExpression(right) &&
		left.property.name === right.property.name &&
		sameReference(left.object, right.object, semantic)
	);
}

function writeTargetRootIdentifier(target: Node): Identifier | null {
	const root = readRoot(target);
	return root.type === 'Identifier' ? root : null;
}

function sharedScope(state: WalkState): { readonly sharedDefinitionId?: string } {
	return state.currentSharedDefinitionId
		? { sharedDefinitionId: state.currentSharedDefinitionId }
		: {};
}

function writeScope(state: WalkState): {
	readonly writeScope: 'component' | 'handler' | 'helper' | 'computed' | 'module';
	readonly componentName?: string;
} {
	if (state.currentFunctionSite) {
		return {
			writeScope: state.currentFunctionSite,
			componentName: state.currentComponentName ?? undefined,
		};
	}

	return state.currentComponentName
		? { writeScope: 'component', componentName: state.currentComponentName }
		: { writeScope: 'module' };
}

const copyReturningMethods = new Set([
	'concat',
	'filter',
	'flat',
	'flatMap',
	'map',
	'slice',
	'toReversed',
	'toSorted',
	'toSpliced',
	'with',
]);
const receiverReturningMethods = new Set(['copyWithin', 'fill', 'reverse', 'sort']);
const copyingStatics = new Map([
	['Array', new Set(['from', 'of'])],
	['Object', new Set(['entries', 'keys', 'values', 'fromEntries', 'assign'])],
]);

/**
 * Whether an expression always evaluates to a value no binding holds yet, so a
 * mutating call on it (`[...rows].sort()`) changes only that copy.
 */
function isFreshValue(node: Node | undefined, state: WalkState): boolean {
	if (!node) return false;
	const value = unwrapValueWrappers(node);
	if (
		value.type === 'ArrayExpression' ||
		value.type === 'ObjectExpression' ||
		value.type === 'NewExpression'
	)
		return true;
	if (value.type !== 'CallExpression') return false;
	const callee = unwrapValueWrappers(value.callee);
	if (callee.type === 'Identifier' && callee.name === 'structuredClone')
		return isGlobalReference(callee, state);
	if (callee.type !== 'MemberExpression') return false;
	const method = memberKey(callee);
	if (!method) return false;
	if (copyReturningMethods.has(method)) return true;
	const receiver = unwrapValueWrappers(callee.object);
	if (receiverReturningMethods.has(method)) return isFreshValue(receiver, state);
	if (receiver.type !== 'Identifier') return false;
	if (method === 'assign' && !isFreshValue(value.arguments[0], state)) return false;
	return (
		copyingStatics.get(receiver.name)?.has(method) === true &&
		isGlobalReference(receiver, state)
	);
}

function isGlobalReference(identifier: Identifier, state: WalkState): boolean {
	return resolvedSymbolAt(state.semantic(), identifier.start) === null;
}

/** `till` of `import * as till`: what is called on it is a function the module exports, whatever its name. */
function namesWholeModule(node: Node, state: WalkState): boolean {
	const name = unwrapPassedValue(node);
	if (name.type !== 'Identifier') return false;
	const semantic = state.semantic();
	const symbolId = resolvedSymbolAt(semantic, name.start);
	return symbolId !== null && semantic.bindings[symbolId]?.import?.kind === 'namespace';
}

export function isMutatingCollectionMethod(name: string): boolean {
	return (
		name === 'add' ||
		name === 'clear' ||
		name === 'copyWithin' ||
		name === 'delete' ||
		name === 'fill' ||
		name === 'pop' ||
		name === 'push' ||
		name === 'reverse' ||
		name === 'set' ||
		name === 'shift' ||
		name === 'sort' ||
		name === 'splice' ||
		name === 'unshift' ||
		isMutatingDateMethod(name)
	);
}

function isMutatingDateMethod(name: string): boolean {
	return (
		name === 'setDate' ||
		name === 'setFullYear' ||
		name === 'setHours' ||
		name === 'setMilliseconds' ||
		name === 'setMinutes' ||
		name === 'setMonth' ||
		name === 'setSeconds' ||
		name === 'setTime' ||
		name === 'setUTCDate' ||
		name === 'setUTCFullYear' ||
		name === 'setUTCHours' ||
		name === 'setUTCMilliseconds' ||
		name === 'setUTCMinutes' ||
		name === 'setUTCMonth' ||
		name === 'setUTCSeconds' ||
		name === 'setYear'
	);
}

