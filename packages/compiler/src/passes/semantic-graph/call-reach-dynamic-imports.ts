import type { AnalyzedModule } from '../../js-ast.ts';
import { FUNCTIONS, globalMethodOf, keyName, parentOf, type Ast } from './call-reach-ast.ts';
import type { DynamicImportUse } from './call-reach-types.ts';

const PASS_THROUGH = new Set([
	'ParenthesizedExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'ChainExpression',
]);
const PROMISE_COMBINATORS = new Set(['all', 'allSettled', 'any', 'race']);
const CONTINUATIONS = new Set(['then', 'finally']);

type ExportsRead = { reads?: string[]; awaitedReads: string[] };

/** How the code around an `import()` uses the module it loads: whether it waits for it, and which exports it reads. */
export function dynamicImportUse(module: AnalyzedModule, importNode: Ast): DynamicImportUse {
	const promise = outermost(module, importNode);
	const parent = parentOf(module, promise);
	if (parent?.type === 'AwaitExpression') return used(exportsReadFrom(module, parent));
	const callback = continuationCallback(module, promise);
	if (callback === undefined) return {};
	if (callback === null) return used({});
	const [param] = callback.params as Ast[];
	return used(param ? patternRead(module, param) : { reads: [], awaitedReads: [] });
}

function used({ reads, awaitedReads = [] }: Partial<ExportsRead>): DynamicImportUse {
	return {
		awaited: true,
		...(reads ? { reads: [...new Set(reads)].sort() } : {}),
		...(awaitedReads.length ? { awaitedReads: [...new Set(awaitedReads)].sort() } : {}),
	};
}

// The expression a value travels out through: parentheses, type assertions, `?.` chains, and the last item of `(a, b)`.
function outermost(module: AnalyzedModule, node: Ast): Ast {
	let current = node;
	for (let parent = parentOf(module, current); parent; parent = parentOf(module, current)) {
		const passes =
			PASS_THROUGH.has(parent.type) ||
			(parent.type === 'SequenceExpression' && (parent.expressions as Ast[]).at(-1) === current);
		if (!passes) return current;
		current = parent;
	}
	return current;
}

/**
 * A function that runs as part of the run that writes it: called where it is written (`(() => ...)()`), or the callback
 * of `.then` or `.finally` on an `import()` or on such a continuation of one.
 */
export function runsInPlace(module: AnalyzedModule, fn: Ast): boolean {
	const value = outermost(module, fn);
	const parent = parentOf(module, value);
	if (parent?.type === 'CallExpression' && parent.callee === value) return true;
	if (parent?.type !== 'CallExpression' || (parent.arguments as Ast[])[0] !== value) return false;
	const callee = parent.callee as Ast;
	if (callee.type !== 'MemberExpression' || callee.computed) return false;
	if (!CONTINUATIONS.has(keyName(callee.property as Ast) ?? '')) return false;
	return continuesImport(callee.object as Ast);
}

// `import()`, or `.then` / `.finally` called on one: a promise that settles once the module has loaded.
function continuesImport(node: Ast): boolean {
	let current = node;
	while (PASS_THROUGH.has(current.type)) current = current.expression as Ast;
	if (current.type === 'ImportExpression') return true;
	if (current.type !== 'CallExpression') return false;
	const callee = current.callee as Ast;
	return (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		CONTINUATIONS.has(keyName(callee.property as Ast) ?? '') &&
		continuesImport(callee.object as Ast)
	);
}

/** For `promise.then(callback)`: the callback, null when it is not a function written there; undefined for no `.then`. */
function continuationCallback(module: AnalyzedModule, promise: Ast): Ast | null | undefined {
	const member = parentOf(module, promise);
	if (member?.type !== 'MemberExpression' || member.object !== promise || member.computed) return undefined;
	if (!CONTINUATIONS.has(keyName(member.property as Ast) ?? '')) return undefined;
	const call = parentOf(module, member);
	if (call?.type !== 'CallExpression' || call.callee !== member) return undefined;
	const callback = (call.arguments as Ast[])[0];
	return callback && FUNCTIONS.has(callback.type) ? callback : null;
}

// The loaded module object is `value`: which exports are read off it, and which of those are waited for.
function exportsReadFrom(module: AnalyzedModule, value: Ast): Partial<ExportsRead> {
	const outer = outermost(module, value);
	const parent = parentOf(module, outer);
	if (parent?.type === 'ExpressionStatement') return { reads: [], awaitedReads: [] };
	if (parent?.type === 'VariableDeclarator' && parent.init === outer)
		return patternRead(module, parent.id as Ast);
	const name = parent ? memberName(parent, outer) : null;
	if (name === null) return {};
	return { reads: [name], awaitedReads: isAwaited(module, parent!) ? [name] : [] };
}

function patternRead(module: AnalyzedModule, pattern: Ast): Partial<ExportsRead> {
	if (pattern.type === 'AssignmentPattern') return patternRead(module, pattern.left as Ast);
	if (pattern.type === 'Identifier') return namespaceRead(module, pattern);
	if (pattern.type !== 'ObjectPattern') return {};
	const read: ExportsRead = { reads: [], awaitedReads: [] };
	for (const property of pattern.properties as Ast[]) {
		const name = property.type === 'Property' && !property.computed ? keyName(property.key as Ast) : null;
		if (name === null) {
			delete read.reads;
			continue;
		}
		read.reads?.push(name);
		const local = bindingName(property.value as Ast);
		if (local && bindingIsAwaited(module, local)) read.awaitedReads.push(name);
	}
	return read;
}

// A binding that holds the whole module object: every use must read a named export off it, or any export may be read.
function namespaceRead(module: AnalyzedModule, declared: Ast): Partial<ExportsRead> {
	const binding = module.bindingOf(declared as never);
	if (!binding) return {};
	const read: ExportsRead = { reads: [], awaitedReads: [] };
	for (const reference of binding.references) {
		const node = reference.node as unknown as Ast;
		const parent = parentOf(module, node);
		const name = parent ? memberName(parent, node) : null;
		if (name === null) {
			delete read.reads;
			continue;
		}
		read.reads?.push(name);
		if (isAwaited(module, parent!)) read.awaitedReads.push(name);
	}
	return read;
}

function memberName(parent: Ast, object: Ast): string | null {
	if (parent.type !== 'MemberExpression' || parent.object !== object) return null;
	return parent.computed && (parent.property as Ast).type !== 'Literal'
		? null
		: keyName(parent.property as Ast);
}

function bindingName(value: Ast): Ast | null {
	if (value.type === 'Identifier') return value;
	if (value.type === 'AssignmentPattern' && (value.left as Ast).type === 'Identifier')
		return value.left as Ast;
	return null;
}

function bindingIsAwaited(module: AnalyzedModule, declared: Ast): boolean {
	const binding = module.bindingOf(declared as never);
	return !!binding?.references.some((reference) =>
		isAwaited(module, reference.node as unknown as Ast),
	);
}

/** The code waits for this value: it is awaited, continued with `.then`, gathered by an awaited `Promise.all`, or returned from a `.then` callback. */
function isAwaited(module: AnalyzedModule, node: Ast): boolean {
	const value = outermost(module, node);
	const parent = parentOf(module, value);
	if (!parent) return false;
	if (parent.type === 'AwaitExpression') return true;
	if (continuationCallback(module, value) !== undefined) return true;
	if (parent.type === 'ArrayExpression') return isGathered(module, parent);
	if (parent.type === 'ReturnStatement') return returnsIntoContinuation(module, parent);
	return FUNCTIONS.has(parent.type) && parent.body === value && isContinuationCallback(module, parent);
}

function isGathered(module: AnalyzedModule, array: Ast): boolean {
	const call = parentOf(module, array);
	if (call?.type !== 'CallExpression' || (call.arguments as Ast[])[0] !== array) return false;
	const method = globalMethodOf(module, call.callee as Ast);
	return method?.global === 'Promise' && PROMISE_COMBINATORS.has(method.method) && isAwaited(module, call);
}

function returnsIntoContinuation(module: AnalyzedModule, statement: Ast): boolean {
	for (let node = parentOf(module, statement); node; node = parentOf(module, node))
		if (FUNCTIONS.has(node.type)) return isContinuationCallback(module, node);
	return false;
}

function isContinuationCallback(module: AnalyzedModule, fn: Ast): boolean {
	const call = parentOf(module, fn);
	if (call?.type !== 'CallExpression' || (call.arguments as Ast[])[0] !== fn) return false;
	const callee = call.callee as Ast;
	return (
		callee.type === 'MemberExpression' &&
		!callee.computed &&
		CONTINUATIONS.has(keyName(callee.property as Ast) ?? '')
	);
}
