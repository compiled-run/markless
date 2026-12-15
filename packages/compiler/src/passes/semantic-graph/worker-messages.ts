import { BindingFlags, type Binding, type Node } from 'yuku';
import { findAll, type AnalyzedModule } from '../../js-ast.ts';

type Ast = Node & Record<string, unknown>;

/** A Web Worker a module starts, and what it says to it. */
export type WorkerStart = {
	/** The module the worker loads: `new Worker(new URL(<specifier>, import.meta.url))`, or a `<specifier>?worker` import. */
	readonly specifier: string;
	readonly node: Node;
	/** Each `postMessage` argument this module gives it; null when the worker is handed to code the analysis does not follow. */
	readonly posted: readonly Node[] | null;
	/** The functions this module runs for the worker's replies (`onmessage`, `addEventListener('message', ...)`). */
	readonly replyHandlers: readonly Node[];
	/** A `SharedWorker`, which talks through ports rather than the object the module holds. */
	readonly shared: boolean;
};

/** The message flow of one module: the workers it starts, and, when it runs as a worker, what it receives and replies. */
export type WorkerMessageFacts = {
	readonly starts: readonly WorkerStart[];
	/** Functions run for each message the module receives when loaded as a worker; the first parameter is the event. */
	readonly messageHandlers: readonly Node[];
	/** What the module posts back when loaded as a worker: each `self.postMessage` / `postMessage` argument. */
	readonly replies: readonly Node[];
};

const WORKER_CONSTRUCTORS = new Set(['Worker', 'SharedWorker']);
const GLOBAL_RECEIVERS = new Set(['self', 'globalThis']);
// Uses of a started worker that hand it to no other code.
const WORKER_MEMBERS = new Set(['postMessage', 'onmessage', 'onerror', 'onmessageerror', 'addEventListener', 'removeEventListener', 'terminate']);
const TYPE_WRAPPERS = new Set(['ParenthesizedExpression', 'TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression', 'TSTypeAssertion']);
const FUNCTIONS = new Set(['ArrowFunctionExpression', 'FunctionExpression', 'FunctionDeclaration']);

export function workerMessageFacts(module: AnalyzedModule): WorkerMessageFacts {
	const starts: WorkerStart[] = [];
	for (const node of findAll(module.program, 'NewExpression') as Ast[]) {
		const specifier = workerSpecifier(module, node);
		if (specifier === null) continue;
		const uses = workerUses(module, node);
		const shared = isGlobal(module, unwrapped(node.callee as Ast), 'SharedWorker');
		starts.push({ specifier, node, posted: shared ? null : uses.posted, replyHandlers: uses.replyHandlers, shared });
	}
	const messageHandlers: Node[] = [];
	const replies: Node[] = [];
	for (const node of findAll(module.program, ['AssignmentExpression', 'CallExpression']) as Ast[]) {
		if (node.type === 'AssignmentExpression') {
			if (node.operator === '=' && isGlobalMember(module, node.left as Ast, 'onmessage')) {
				const handler = functionOf(module, node.right as Ast);
				if (handler) messageHandlers.push(handler);
			}
			continue;
		}
		const args = node.arguments as Ast[];
		if (isGlobalMember(module, node.callee as Ast, 'postMessage')) {
			if (args[0]) replies.push(args[0]);
		} else if (isGlobalMember(module, node.callee as Ast, 'addEventListener') && isMessageEvent(args[0])) {
			const handler = args[1] && functionOf(module, args[1]);
			if (handler) messageHandlers.push(handler);
		}
	}
	return { starts, messageHandlers, replies };
}

/**
 * The argument each call site passes for a parameter, when the parameter is a plain name never written and every use of
 * its function in the module is a direct call with that argument present; null otherwise.
 */
export function parameterArguments(module: AnalyzedModule, parameter: Binding): readonly Node[] | null {
	if (!parameter.has(BindingFlags.Parameter) || parameter.references.some((reference) => reference.isWrite)) return null;
	const [declared] = parameter.declarations as Ast[];
	const fn = declared ? (module.parentOf(declared) as Ast | null) : null;
	if (!fn || !FUNCTIONS.has(fn.type)) return null;
	const index = (fn.params as Ast[]).indexOf(declared!);
	const named = functionBinding(module, fn);
	if (index < 0 || !named || named.has(BindingFlags.Exported)) return null;
	const args: Node[] = [];
	for (const reference of named.references) {
		if (reference.inTypePosition) continue;
		const call = module.parentOf(reference.node) as Ast | null;
		if (call?.type !== 'CallExpression' || (call.callee as Node) !== reference.node) return null;
		const passed = (call.arguments as Ast[]).slice(0, index + 1);
		if (passed.length <= index || passed.some((arg) => arg.type === 'SpreadElement')) return null;
		args.push(passed[index]!);
	}
	return args.length > 0 ? args : null;
}

/**
 * The field of a received message a read takes, inside one of the given handlers: `event.data.field`, or a `const` or
 * never-written name destructured from `event.data`; null for any other read.
 */
export function messageField(module: AnalyzedModule, node: Node, handlers: readonly Node[]): string | null {
	const read = unwrapped(node as Ast);
	if (read.type === 'MemberExpression' && !read.computed && !read.optional)
		return isEventData(module, read.object as Ast, handlers) ? propertyName(read.property as Ast) : null;
	if (read.type !== 'Identifier') return null;
	const binding = module.referenceOf(read)?.binding;
	if (!binding || binding.references.some((reference) => reference.isWrite) || binding.declarations.length !== 1) return null;
	const property = module.parentOf(binding.declarations[0]!) as Ast | null;
	const pattern = property?.type === 'Property' ? (module.parentOf(property) as Ast | null) : null;
	const declarator = pattern?.type === 'ObjectPattern' ? (module.parentOf(pattern) as Ast | null) : null;
	if (declarator?.type !== 'VariableDeclarator' || (declarator.id as Ast) !== pattern || property!.computed) return null;
	return declarator.init && isEventData(module, declarator.init as Ast, handlers) ? propertyName(property!.key as Ast) : null;
}

// `event.data`, where `event` is a handler's first parameter and is never written.
function isEventData(module: AnalyzedModule, node: Ast, handlers: readonly Node[]): boolean {
	const read = unwrapped(node);
	if (read.type !== 'MemberExpression' || read.computed || propertyName(read.property as Ast) !== 'data') return false;
	const event = unwrapped(read.object as Ast);
	if (event.type !== 'Identifier') return false;
	const binding = module.referenceOf(event)?.binding;
	if (!binding || binding.references.some((reference) => reference.isWrite)) return false;
	return handlers.some((handler) => ((handler as Ast).params as Ast[])[0] === binding.declarations[0]);
}

function workerSpecifier(module: AnalyzedModule, node: Ast): string | null {
	const callee = unwrapped(node.callee as Ast);
	if (callee.type !== 'Identifier') return null;
	const reference = module.referenceOf(callee);
	const record = reference?.binding?.import;
	if (record && !record.typeOnly && record.kind === 'named' && (record.name ?? 'default') === 'default') {
		const [path, query] = record.specifier.split('?', 2);
		return query?.split('&').includes('worker') ? path! : null;
	}
	if (!isGlobal(module, callee) || !WORKER_CONSTRUCTORS.has(String(callee.name))) return null;
	const first = (node.arguments as Ast[])[0];
	const url = first ? unwrapped(first) : null;
	if (url?.type !== 'NewExpression' || !isGlobal(module, unwrapped(url.callee as Ast), 'URL')) return null;
	const [path, base] = (url.arguments as Ast[]).map(unwrapped);
	if (path?.type !== 'Literal' || typeof path.value !== 'string' || !base) return null;
	return base.type === 'MemberExpression' &&
		unwrapped(base.object as Ast).type === 'MetaProperty' &&
		propertyName(base.property as Ast) === 'url'
		? path.value
		: null;
}

// Where the started worker is kept, and each use of it there.
function workerUses(module: AnalyzedModule, start: Ast): { posted: Node[] | null; replyHandlers: Node[] } {
	const replyHandlers: Node[] = [];
	const holder = holderOf(module, start);
	if (!holder) return { posted: null, replyHandlers };
	let posted: Node[] | null = [];
	for (const reference of holder.binding.references) {
		if (reference.inTypePosition) continue;
		if (reference.isWrite) {
			if (reference.node !== holder.written) posted = null;
			continue;
		}
		const member = outermostWrapper(module, reference.node as Ast);
		const use = module.parentOf(member) as Ast | null;
		const name = use?.type === 'MemberExpression' && !use.computed && (use.object as Ast) === member ? propertyName(use.property as Ast) : null;
		if (!name || !WORKER_MEMBERS.has(name)) {
			posted = null;
			continue;
		}
		const parent = module.parentOf(use!) as Ast | null;
		const args = parent?.type === 'CallExpression' && (parent.callee as Ast) === use ? (parent.arguments as Ast[]) : null;
		if (name === 'postMessage' && args?.[0]) posted?.push(args[0]);
		else if (name === 'onmessage' && parent?.type === 'AssignmentExpression' && (parent.left as Ast) === use) {
			const handler = functionOf(module, parent.right as Ast);
			if (handler) replyHandlers.push(handler);
		} else if (name === 'addEventListener' && args && isMessageEvent(args[0])) {
			const handler = args[1] && functionOf(module, args[1]);
			if (handler) replyHandlers.push(handler);
		}
	}
	return { posted, replyHandlers };
}

// `const worker = new Worker(...)`, or `worker = new Worker(...)` as the one write of a name declared without a value.
function holderOf(module: AnalyzedModule, start: Ast): { binding: Binding; written: Node | null } | null {
	const outer = outermostWrapper(module, start);
	const parent = module.parentOf(outer) as Ast | null;
	if (parent?.type === 'VariableDeclarator' && (parent.init as Ast) === outer && (parent.id as Ast).type === 'Identifier') {
		const binding = module.bindingOf(parent.id as Node);
		return binding ? { binding, written: null } : null;
	}
	if (parent?.type !== 'AssignmentExpression' || parent.operator !== '=' || (parent.left as Ast).type !== 'Identifier') return null;
	const binding = module.referenceOf(parent.left as Node)?.binding;
	if (!binding || binding.declarations.length !== 1) return null;
	const declarator = module.parentOf(binding.declarations[0]!) as Ast | null;
	return declarator?.type === 'VariableDeclarator' && !declarator.init ? { binding, written: parent.left as Node } : null;
}

// `self.name` or `globalThis.name` on the global object, or the bare global `name`.
function isGlobalMember(module: AnalyzedModule, node: Ast, name: string): boolean {
	const read = unwrapped(node);
	if (read.type === 'Identifier') return isGlobal(module, read, name);
	if (read.type !== 'MemberExpression' || read.computed || propertyName(read.property as Ast) !== name) return false;
	const object = unwrapped(read.object as Ast);
	return object.type === 'Identifier' && GLOBAL_RECEIVERS.has(String(object.name)) && isGlobal(module, object);
}

function isGlobal(module: AnalyzedModule, node: Ast, name?: string): boolean {
	if (node.type !== 'Identifier' || (name !== undefined && node.name !== name)) return false;
	const reference = module.referenceOf(node);
	return reference !== null && reference.binding === null;
}

function isMessageEvent(node: Ast | undefined): boolean {
	const read = node && unwrapped(node);
	return read?.type === 'Literal' && read.value === 'message';
}

// A function written in place, or named by a function the module declares.
function functionOf(module: AnalyzedModule, node: Ast): Node | null {
	const read = unwrapped(node);
	if (FUNCTIONS.has(read.type)) return read;
	if (read.type !== 'Identifier') return null;
	const binding = module.referenceOf(read)?.binding;
	const [declared] = (binding?.declarations ?? []) as Ast[];
	const parent = declared ? (module.parentOf(declared) as Ast | null) : null;
	if (parent?.type === 'FunctionDeclaration') return parent;
	return parent?.type === 'VariableDeclarator' && parent.init && FUNCTIONS.has(unwrapped(parent.init as Ast).type)
		? unwrapped(parent.init as Ast)
		: null;
}

function functionBinding(module: AnalyzedModule, fn: Ast): Binding | null {
	if (fn.type === 'FunctionDeclaration') return fn.id ? module.bindingOf(fn.id as Node) : null;
	const outer = outermostWrapper(module, fn);
	const declarator = module.parentOf(outer) as Ast | null;
	if (declarator?.type !== 'VariableDeclarator' || (declarator.id as Ast).type !== 'Identifier') return null;
	const statement = module.parentOf(declarator) as Ast | null;
	return statement?.type === 'VariableDeclaration' && statement.kind === 'const' ? module.bindingOf(declarator.id as Node) : null;
}

function propertyName(node: Ast): string | null {
	if (node.type === 'Identifier') return String(node.name);
	return node.type === 'Literal' && typeof node.value === 'string' ? node.value : null;
}

function unwrapped(node: Ast): Ast {
	let current = node;
	while (TYPE_WRAPPERS.has(current.type)) current = current.expression as Ast;
	return current;
}

function outermostWrapper(module: AnalyzedModule, node: Ast): Ast {
	let current = node;
	for (let parent = module.parentOf(current) as Ast | null; parent && TYPE_WRAPPERS.has(parent.type); parent = module.parentOf(parent) as Ast | null)
		current = parent;
	return current;
}
