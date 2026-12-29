import type { CallExpression, ChainExpression, MemberExpression, Node } from '@markless/yuku/yuku';
import { is, type Wrapper } from '@markless/yuku/yuku/utils';
import {
	isFunctionExpressionNode,
	isFunctionNode,
	memberKey,
	propertyKey,
	type FunctionNode,
} from '../../ast/nodes.ts';
import { isHostTagName } from '../../ast/tsrx.ts';
import { patternIdentifiers } from '../../ast/patterns.ts';
import type {
	FunctionParameterWrites,
	ModuleFunctionExports,
	ModuleFunctionWrites,
	ParameterWrite,
	UnlinkedFunctionExport,
} from '../../artifacts.ts';
import { COPYING_METHODS, ELEMENT_CALLBACK_METHODS, ELEMENT_RETURNING_METHODS } from './array-methods.ts';
import { isMutatingCollectionMethod, resolvedSymbolAt } from './collect-expressions.ts';
import {
	exportOrigin,
	importOrigin,
	moduleSemantics,
	soleDefinition,
	type ModuleBinding as Binding,
	type ModuleSemantics,
} from './shared-ast.ts';
import { changingMethods, classOfBinding, type ClassNode } from './state-class-instance.ts';

type Path = ReadonlyArray<string>;

/** Where a written-out value holds only strings, numbers and the like, which nothing can change. */
export type PlainParts = {
	/** The property names that hold only those, at any level. */
	readonly keys: ReadonlySet<string>;
	/** So many levels down there is nothing else: 1 for a list of strings, 2 for a list of objects of strings. */
	readonly depth: number;
};

const NO_PARTS: PlainParts = { keys: new Set(), depth: Infinity };
// How far a value may be packed into new lists and objects before its place in them is no longer counted.
const DEEPEST_HOLDER = -8;
const WHOLE_ASSUMED: ReadonlyArray<ParameterWrite> = [{ path: [], assumed: true }];

// Methods that read their receiver and never change it.
const READING_METHODS = new Set([
	...ELEMENT_CALLBACK_METHODS,
	...COPYING_METHODS,
	...ELEMENT_RETURNING_METHODS,
	'charAt',
	'charCodeAt',
	'codePointAt',
	'endsWith',
	'entries',
	'get',
	'getTime',
	'has',
	'includes',
	'indexOf',
	'join',
	'keys',
	'lastIndexOf',
	'localeCompare',
	'match',
	'matchAll',
	'normalize',
	'padEnd',
	'padStart',
	'reduce',
	'reduceRight',
	'repeat',
	'replace',
	'replaceAll',
	'search',
	'split',
	'startsWith',
	'substring',
	'toFixed',
	'toISOString',
	'toJSON',
	'toLocaleLowerCase',
	'toLocaleString',
	'toLocaleUpperCase',
	'toLowerCase',
	'toPrecision',
	'toString',
	'toUpperCase',
	'trim',
	'trimEnd',
	'trimStart',
	'valueOf',
	'values',
]);

// Reading methods whose result can hold the receiver's own elements.
const ELEMENT_RESULT_METHODS = new Set([
	...ELEMENT_RETURNING_METHODS,
	...COPYING_METHODS,
	'entries',
	'flatMap',
	'get',
	'map',
	'reduce',
	'reduceRight',
	'values',
]);

// Platform functions that only read the values they are handed.
const READING_GLOBAL_CALLS = new Set([
	'Array.isArray',
	'Boolean',
	'JSON.stringify',
	'Number',
	'Object.entries',
	'Object.keys',
	'Object.values',
	'String',
	'console.log',
	'console.warn',
	'console.error',
	'console.info',
	'console.debug',
]);

const READING_PARENTS: ReadonlySet<Node['type']> = new Set([
	'BinaryExpression',
	'ExpressionStatement',
	'IfStatement',
	'SwitchStatement',
	'SwitchCase',
	'WhileStatement',
	'DoWhileStatement',
	'ForStatement',
	'ForInStatement',
	'ReturnStatement',
	'ThrowStatement',
	'TemplateLiteral',
	'ArrowFunctionExpression',
	'JSXIfExpression',
	'JSXSwitchExpression',
]);

export function isReadingGlobalCallName(name: string): boolean {
	return READING_GLOBAL_CALLS.has(name);
}

/** The write facts of every function and class a plain module exports or an export of it holds, read from its source alone. */
export function analyzeModuleFunctionExports(input: {
	readonly filename: string;
	readonly source: string;
}): ModuleFunctionExports {
	const none: ModuleFunctionExports = { writes: {}, passedOn: {}, passedOnWhole: [] };
	let module: ModuleSemantics;
	try {
		module = moduleSemantics(input.source, input.filename);
	} catch {
		return none;
	}
	if (module.diagnostics.some((diagnostic) => diagnostic.severity === 'error')) return none;
	const writes: Record<string, ModuleFunctionWrites[string]> = {};
	const passedOn: Record<string, UnlinkedFunctionExport> = {};
	const passedOnWhole: string[] = [];
	const values = new HeldFunctionValues(module);
	for (const exported of module.exports) {
		if (exported.typeOnly) continue;
		const from = exportOrigin(exported, module);
		if (exported.kind === 'star' && from) passedOnWhole.push(from.specifier);
		if (!exported.name) continue;
		const facts = from
			? { from }
			: exported.local
				? values.ofBinding(exported.local)
				: exported.node.type === 'ExportDefaultDeclaration'
					? values.of(exported.node.declaration)
					: null;
		if (!facts) continue;
		if (isLinked(facts)) writes[exported.name] = facts;
		else passedOn[exported.name] = facts;
	}
	return { writes, passedOn, passedOnWhole };
}

function isLinked(facts: UnlinkedFunctionExport): facts is ModuleFunctionWrites[string] {
	return !('from' in facts) && (!('members' in facts) || Object.values(facts.members).every(isLinked));
}

/** Which functions and classes the values of one module are or hold. */
export class HeldFunctionValues {
	readonly #module: ModuleSemantics;
	readonly #functions: FunctionWritesAnalysis;
	readonly #visiting = new Set<Binding>();

	constructor(module: ModuleSemantics) {
		this.#module = module;
		this.#functions = new FunctionWritesAnalysis(module);
	}

	ofBinding(binding: Binding): UnlinkedFunctionExport | null {
		const from = importOrigin(binding, this.#module);
		if (from) return { from };
		const declared = classOfBinding(binding, this.#module);
		if (declared) return this.#ofClass(declared);
		const definition = soleDefinition(binding, this.#module);
		if (!definition || this.#visiting.has(binding)) return null;
		this.#visiting.add(binding);
		const facts = this.of(definition);
		this.#visiting.delete(binding);
		return facts;
	}

	of(value: Node): UnlinkedFunctionExport | null {
		const node = unwrap(value);
		if (isFunctionNode(node)) return this.#functions.ofFunction(node);
		if (is.Class(node)) return this.#ofClass(node);
		if (node.type === 'Identifier') {
			const symbolId = resolvedSymbolAt(this.#module, node.start);
			return symbolId === null ? null : this.ofBinding(this.#module.bindings[symbolId]!);
		}
		if (node.type === 'MemberExpression') {
			const key = memberKey(node);
			const holder = key === null ? null : this.of(node.object);
			if (key === null || !holder) return null;
			if ('from' in holder) return { ...holder, path: [...(holder.path ?? []), key] };
			return 'members' in holder && Object.hasOwn(holder.members, key) ? holder.members[key]! : null;
		}
		if (node.type === 'ArrayExpression')
			return held(node.elements.map((element, at) => element && this.#part(element, String(at))));
		return node.type === 'ObjectExpression'
			? held(
					node.properties.map((property, at) =>
						this.#part(
							property,
							(property.type === 'Property' && propertyKey(property)) || `[${at}]`,
						),
					),
				)
			: null;
	}

	// A name no member can be read by keeps the parts whose own name is not known here.
	#part(part: Node, name: string): readonly [string, UnlinkedFunctionExport] | null {
		const facts = this.of(
			part.type === 'SpreadElement' ? part.argument : part.type === 'Property' ? part.value : part,
		);
		return facts && [part.type === 'SpreadElement' ? `...${name}` : name, facts];
	}

	#ofClass(declaration: ClassNode): FunctionParameterWrites {
		return {
			parameters: [],
			rest: WHOLE_ASSUMED,
			changingMethods: changingMethods(declaration, this.#module),
		};
	}
}

function held(
	parts: ReadonlyArray<readonly [string, UnlinkedFunctionExport] | null>,
): UnlinkedFunctionExport | null {
	const members = Object.fromEntries(parts.flatMap((part) => (part ? [part] : [])));
	return Object.keys(members).length > 0 ? { members } : null;
}

/** Write facts for functions declared in one analyzed module, memoized per function. */
export class FunctionWritesAnalysis {
	readonly #module: ModuleSemantics;
	readonly #memo = new Map<object, FunctionParameterWrites>();
	readonly #visiting = new Set<object>();
	readonly #kept: boolean;

	/** `kept` counts a value as written once it is stored where other code may change it, such as in state. */
	constructor(module: ModuleSemantics, kept = false) {
		this.#module = module;
		this.#kept = kept;
	}

	/** Facts for a binding that names a function declared once and never reassigned; `null` otherwise. */
	ofBinding(binding: Binding): FunctionParameterWrites | null {
		const fn = functionOfBinding(binding, this.#module);
		return fn ? this.ofFunction(fn) : null;
	}

	ofFunction(fn: FunctionNode): FunctionParameterWrites {
		const known = this.#memo.get(fn);
		if (known) return known;
		if (this.#visiting.has(fn)) return { parameters: [], rest: WHOLE_ASSUMED };
		this.#visiting.add(fn);
		try {
			const facts = this.#analyze(fn);
			this.#memo.set(fn, facts);
			return facts;
		} finally {
			this.#visiting.delete(fn);
		}
	}

	/** Whether any code of the module changes, or may change, the value `binding` is declared with; `flat` when nothing it holds can change; `certain` leaves out what only may; `plain` is what it holds that cannot change. */
	changesValue(binding: Binding, flat: boolean, certain = false, plain: PlainParts = NO_PARTS): boolean {
		const out = new WriteSet(certain, this.#kept ? plain : NO_PARTS);
		const seen = new Set<string>();
		for (const { inTypePosition, isWrite, node } of binding.references) {
			if (inTypePosition || isWrite) continue;
			if (flat && (this.#readsMember(node) || this.#readsEntries(node))) continue;
			if (this.#startsState(node)) continue;
			this.#use(node, [], true, 0, out, seen);
		}
		return out.list().length > 0;
	}

	#readsMember(node: Node): boolean {
		const member = this.#module.parentOf(node);
		if (member?.type !== 'MemberExpression' || member.object !== node) return false;
		const parent = this.#module.parentOf(member);
		return (
			(parent?.type !== 'CallExpression' || parent.callee !== member) &&
			(parent?.type !== 'AssignmentExpression' || parent.left !== member) &&
			parent?.type !== 'UpdateExpression' &&
			(parent?.type !== 'UnaryExpression' || parent.operator !== 'delete')
		);
	}

	// `[...list]` and `@for (const one of list)` hand on the entries, not the list.
	#readsEntries(node: Node): boolean {
		const parent = this.#module.parentOf(node);
		return (
			parent?.type === 'SpreadElement' ||
			((parent?.type === 'JSXForExpression' || parent?.type === 'ForOfStatement') && parent.right === node)
		);
	}

	// A start value of `state()` is copied into each page, so what changes that state never reaches it.
	#startsState(node: Node): boolean {
		let top = node;
		let parent = this.#module.parentOf(top);
		while (
			parent &&
			(parent.type === 'ArrayExpression' ||
				parent.type === 'ObjectExpression' ||
				isValueWrapper(parent) ||
				(parent.type === 'Property' && parent.value === top))
		) {
			top = parent;
			parent = this.#module.parentOf(top);
		}
		return parent?.type === 'CallExpression' && parent.arguments[0] === top && this.#isFrameworkCall(parent, 'state');
	}

	// What a component of this file writes into the prop; `true` when the tag names anything else.
	#componentWrites(opening: Node | null): boolean {
		if (opening?.type !== 'JSXOpeningElement' || opening.name.type !== 'JSXIdentifier') return true;
		if (isHostTagName(opening.name.name)) return false;
		const binding = this.#module.referenceOf(opening.name)?.binding;
		const facts = binding ? this.ofBinding(binding) : null;
		return !facts || argumentWrites(facts, 0).length > 0;
	}

	#analyze(fn: FunctionNode): FunctionParameterWrites {
		const { params } = fn;
		if (usesArguments(fn, this.#module)) {
			return { parameters: params.map(() => WHOLE_ASSUMED), rest: WHOLE_ASSUMED };
		}
		const parameters: ParameterWrite[][] = [];
		let rest: ParameterWrite[] | undefined;
		for (const param of params) {
			const out = new WriteSet(false, NO_PARTS, fn);
			if (param.type === 'RestElement') {
				for (const binding of patternBindings(param.argument, this.#module))
					this.#track(binding, [], false, 0, out, new Set());
				rest = out.list().length > 0 ? [...WHOLE_ASSUMED] : [];
				continue;
			}
			const target = param.type === 'AssignmentPattern' ? param.left : param;
			const annotation = 'typeAnnotation' in target ? target.typeAnnotation : null;
			if (
				annotation?.type === 'TSTypeAnnotation' &&
				isPrimitiveType(annotation.typeAnnotation)
			) {
				parameters.push([]);
				continue;
			}
			const plain = target.type === 'Identifier';
			for (const binding of patternBindings(target, this.#module))
				this.#track(binding, [], plain, 0, out, new Set());
			parameters.push(out.list());
		}
		return rest ? { parameters, rest } : { parameters };
	}

	#track(
		binding: Binding,
		base: Path,
		exact: boolean,
		level: number,
		out: WriteSet,
		seen: Set<string>,
		skip?: object,
	): void {
		const key = `${binding.id}:${exact}:${level}:${JSON.stringify(base)}`;
		if (seen.has(key)) return;
		seen.add(key);
		for (const reference of binding.references) {
			if (reference.inTypePosition || reference.isWrite || reference.node === skip) continue;
			this.#use(reference.node, base, exact, level, out, seen);
		}
	}

	// Follows one use of a tracked value up to the expression that decides what happens to it.
	// `level` is how many levels into the tracked value `node` is at least, below 0 when the value was packed into another.
	#use(node: Node, base: Path, exactBase: boolean, from: number, out: WriteSet, seen: Set<string>): void {
		if (from >= out.plain.depth) return;
		const module = this.#module;
		const path = [...base];
		let exact = exactBase;
		let level = out.level(from);
		let receiverLevel = level;
		let receiver: Path = path.slice();
		let method: string | null = null;
		let top = node;
		let member = false;
		for (;;) {
			const parent = module.parentOf(top);
			if (!parent) return;
			if (
				(isValueWrapper(parent) && parent.expression === top) ||
				(parent.type === 'AwaitExpression' && parent.argument === top)
			) {
				top = parent;
				continue;
			}
			if (parent.type === 'MemberExpression' && parent.object === top) {
				receiver = path.slice();
				method = memberKey(parent);
				if (method !== null && level >= 0 && out.plain.keys.has(method) && this.#readsMember(top)) return;
				receiverLevel = level;
				level = out.level(level + 1);
				if (level >= out.plain.depth && this.#readsMember(top)) return;
				if (exact && method !== null) path.push(method);
				else exact = false;
				member = true;
				top = parent;
				continue;
			}
			if (
				(parent.type === 'ConditionalExpression' && parent.test !== top) ||
				parent.type === 'LogicalExpression' ||
				(parent.type === 'SequenceExpression' && parent.expressions.at(-1) === top)
			) {
				top = parent;
				continue;
			}
			if (parent.type === 'SpreadElement' && level + 1 >= out.plain.depth) return;
			// A new object or array holding the value is followed in its place, at no finer path.
			const holder = module.parentOf(parent);
			if (
				(parent.type === 'Property' &&
					parent.value === top &&
					holder?.type === 'ObjectExpression') ||
				parent.type === 'ArrayExpression' ||
				(parent.type === 'SpreadElement' &&
					(holder?.type === 'ObjectExpression' || holder?.type === 'ArrayExpression'))
			) {
				top = parent.type === 'ArrayExpression' ? parent : holder!;
				// Spreading hands on the entries, which stay as deep as they were.
				if (parent.type !== 'SpreadElement') level = out.level(level - 1);
				exact = false;
				member = false;
				method = null;
				receiver = path.slice();
				continue;
			}
			this.#decide(parent, top, { path, exact, level, receiver, receiverLevel, method, member }, out, seen);
			return;
		}
	}

	#decide(
		parent: Node,
		top: Node,
		use: {
			readonly path: Path;
			readonly exact: boolean;
			readonly level: number;
			readonly receiver: Path;
			readonly receiverLevel: number;
			readonly method: string | null;
			readonly member: boolean;
		},
		out: WriteSet,
		seen: Set<string>,
	): void {
		const { path, exact, level, receiver, receiverLevel, method, member } = use;
		switch (parent.type) {
			case 'AssignmentExpression':
				if (parent.left === top) {
					if (member) out.add(path);
					return;
				}
				// Storing changes nothing; whatever it is stored in is followed, or assumed written when unnamed.
				this.#store(parent.left, path, level, out, seen);
				return;
			case 'UpdateExpression':
				if (member) out.add(path);
				return;
			case 'UnaryExpression':
				if (parent.operator === 'delete' && member) out.add(path);
				return;
			case 'ConditionalExpression':
				return;
			case 'VariableDeclarator':
				if (parent.init !== top) return;
				for (const alias of patternBindings(parent.id, this.#module))
					this.#track(alias, path, exact && parent.id.type === 'Identifier', patternLevel(parent.id, level), out, seen);
				return;
			case 'AssignmentPattern':
				if (parent.right !== top) return;
				for (const alias of patternBindings(parent.left, this.#module))
					this.#track(alias, path, exact && parent.left.type === 'Identifier', patternLevel(parent.left, level), out, seen);
				return;
			case 'ForOfStatement':
			case 'ForInStatement':
				if (parent.left === top) {
					if (member) out.add(path);
					return;
				}
				if (parent.type === 'ForInStatement' || parent.right !== top) return;
				for (const alias of declaredBindings(parent.left, this.#module))
					this.#track(alias, path, false, level + 1, out, seen);
				return;
			case 'JSXForExpression':
				if (parent.right === top)
					for (const alias of declaredBindings(parent.left, this.#module))
						this.#track(alias, path, false, level + 1, out, seen);
				return;
			case 'JSXExpressionContainer': {
				const attribute = this.#module.parentOf(parent);
				if (attribute?.type === 'JSXAttribute' && this.#componentWrites(this.#module.parentOf(attribute)))
					out.add(path, true);
				return;
			}
			case 'CallExpression': {
				if (parent.callee === top) {
					if (member) this.#methodCall(parent, receiver, receiverLevel, method, out, seen);
					return;
				}
				const index = parent.arguments.findIndex((argument) => argument === top);
				if (index >= 0) {
					if (this.#kept && this.#followsArgument(parent, index, path, exact, level, out, seen)) return;
					this.#argument(parent, index, path, exact, out);
					// What the call returns may be the value it was handed.
					this.#use(parent, path, false, this.#kept ? -Infinity : level, out, seen);
				}
				return;
			}
			case 'MemberExpression':
			case 'Property':
				if (parent.type === 'MemberExpression' && parent.property === top) return;
				if (parent.type === 'Property' && parent.key === top && parent.computed) return;
				out.add(path, true);
				return;
			case 'ReturnStatement':
			case 'ArrowFunctionExpression':
				if (this.#kept) this.#returned(parent, path, level, out, seen);
				return;
			default:
				if (!READING_PARENTS.has(parent.type)) out.add(path, true);
		}
	}

	// A function of this file is followed from the parameter on, and a platform reader by what its result holds; `false` for any other.
	#followsArgument(
		call: CallExpression,
		index: number,
		path: Path,
		exact: boolean,
		level: number,
		out: WriteSet,
		seen: Set<string>,
	): boolean {
		const callee = unwrap(call.callee);
		if (call.arguments.slice(0, index + 1).some((arg) => arg.type === 'SpreadElement')) return false;
		if (callee.type === 'MemberExpression' && isGlobalReadingCall(callee, this.#module)) {
			const method = memberKey(callee);
			if (method === 'values' && level + 1 < out.plain.depth) this.#use(call, path, false, level, out, seen);
			if (method === 'entries') this.#use(call, path, false, level - 1, out, seen);
			return true;
		}
		const binding = callee.type === 'Identifier' ? this.#module.referenceOf(callee)?.binding : null;
		const fn = binding && functionOfBinding(binding, this.#module);
		const param = fn?.params[index];
		if (!fn || !param || param.type === 'RestElement' || usesArguments(fn, this.#module)) return false;
		const target = param.type === 'AssignmentPattern' ? param.left : param;
		for (const alias of patternBindings(target, this.#module))
			this.#track(alias, path, exact && target.type === 'Identifier', patternLevel(target, level), out, seen);
		return true;
	}

	// A returned value is what the calls of its function are; a function whose calls are not known may hand it anywhere.
	#returned(from: Node, path: Path, level: number, out: WriteSet, seen: Set<string>): void {
		let fn: Node | null = from;
		while (fn && !isFunctionNode(fn)) fn = this.#module.parentOf(fn);
		if (!fn || fn === out.within) return;
		const parent = this.#module.parentOf(fn);
		if (parent?.type === 'CallExpression' && parent.callee !== fn) {
			const callee = unwrap(parent.callee);
			const method = callee.type === 'MemberExpression' ? memberKey(callee) : null;
			if (method === 'map' || method === 'flatMap') {
				this.#use(parent, path, false, level - 1, out, seen);
				return;
			}
			// The result of another list method is followed where it is called; a computed cannot be written.
			if (method !== null && READING_METHODS.has(method)) return;
			if (this.#isFrameworkCall(parent, 'computed')) return;
		}
		const name = 'id' in fn && fn.id ? fn.id : parent?.type === 'VariableDeclarator' ? parent.id : null;
		const binding = name && this.#module.bindings.find(({ declarations }) => declarations[0]?.start === name.start);
		if (!binding || this.#module.exports.some(({ local }) => local === binding)) {
			out.add(path, true);
			return;
		}
		const key = `returned:${binding.id}:${level}:${JSON.stringify(path)}`;
		if (seen.has(key)) return;
		seen.add(key);
		for (const { inTypePosition, node } of binding.references) {
			const call = this.#module.parentOf(node);
			if (inTypePosition) continue;
			if (call?.type === 'CallExpression' && call.callee === node) this.#use(call, path, false, level, out, seen);
			else out.add(path, true);
		}
	}

	#isFrameworkCall(call: CallExpression, name: string): boolean {
		const binding = this.#module.referenceOf(unwrap(call.callee))?.binding;
		const from = binding && importOrigin(binding, this.#module);
		return !!from && from.specifier === '@markless/core' && from.name === name;
	}

	#store(target: Node, path: Path, level: number, out: WriteSet, seen: Set<string>): void {
		if (target.type !== 'MemberExpression') {
			for (const alias of patternBindings(target, this.#module))
				this.#track(alias, path, false, patternLevel(target, level), out, seen);
			return;
		}
		if (this.#kept) {
			out.add(path, true);
			return;
		}
		let root = unwrap(target);
		while (root.type === 'MemberExpression') root = unwrap(root.object);
		const binding =
			root.type === 'Identifier' ? this.#module.referenceOf(root)?.binding : null;
		if (!binding) {
			out.add(path, true);
			return;
		}
		// A write through the holder may or may not reach the stored value.
		const through = new WriteSet();
		this.#track(binding, path, false, level, through, seen, root);
		for (const write of through.list()) out.add(write.path, true);
	}

	#methodCall(
		call: CallExpression,
		receiver: Path,
		level: number,
		method: string | null,
		out: WriteSet,
		seen: Set<string>,
	): void {
		if (method === null) {
			out.add(receiver, true);
			return;
		}
		if (isMutatingCollectionMethod(method)) {
			out.add(receiver);
			return;
		}
		if (!READING_METHODS.has(method)) {
			out.add(receiver, true);
			return;
		}
		const args = call.arguments;
		if (method.startsWith('reduce'))
			// A reduce with no seed starts its accumulator at the first element.
			this.#callback(call, receiver, level, args.length < 2 ? [0, 1, 3] : [1, 3], out, seen);
		else if (method === 'toSorted') {
			if (args.length > 0) this.#callback(call, receiver, level, [0, 1], out, seen);
		} else if (ELEMENT_CALLBACK_METHODS.has(method))
			this.#callback(call, receiver, level, [0, 2], out, seen);
		// What `map` gives is what its callback returns, followed there.
		if (this.#kept && (method === 'map' || method === 'flatMap') && isFunctionExpressionNode(unwrap(args[0] ?? call)))
			return;
		// A copy of a list of strings shares nothing with it.
		if (COPYING_METHODS.has(method) && level + 1 >= out.plain.depth) return;
		if (ELEMENT_RESULT_METHODS.has(method))
			this.#use(call, receiver, false, resultLevel(method, level), out, seen);
	}

	// `indexes` are the callback parameters handed an element or the array itself.
	#callback(
		call: CallExpression,
		receiver: Path,
		level: number,
		indexes: ReadonlyArray<number>,
		out: WriteSet,
		seen: Set<string>,
	): void {
		const callback = unwrap(call.arguments[0] ?? call);
		if (isFunctionExpressionNode(callback)) {
			for (const index of indexes)
				for (const alias of patternBindings(callback.params[index], this.#module))
					this.#track(alias, receiver, false, callbackLevel(call, index, level), out, seen);
			return;
		}
		const binding =
			callback.type === 'Identifier' ? this.#module.referenceOf(callback)?.binding : null;
		const facts = binding ? this.ofBinding(binding) : null;
		if (!facts) {
			out.add(receiver, true);
			return;
		}
		for (const index of indexes)
			for (const write of argumentWrites(facts, index)) out.add(receiver, write.assumed);
	}

	#argument(call: CallExpression, index: number, path: Path, exact: boolean, out: WriteSet): void {
		const callee = unwrap(call.callee);
		// A spread before the value moves it to a parameter position no fact names.
		if (call.arguments.slice(0, index).some((arg) => arg.type === 'SpreadElement')) {
			out.add(path, true);
			return;
		}
		if (callee.type === 'Identifier') {
			const binding = this.#module.referenceOf(callee)?.binding;
			if (!binding && READING_GLOBAL_CALLS.has(callee.name)) return;
			const facts = binding ? this.ofBinding(binding) : null;
			if (facts) {
				for (const write of argumentWrites(facts, index))
					out.add(exact ? [...path, ...write.path] : path, write.assumed);
				return;
			}
		} else if (
			callee.type === 'MemberExpression' &&
			(readsItsArguments(memberKey(callee)) || isGlobalReadingCall(callee, this.#module))
		) {
			return;
		}
		out.add(path, true);
	}
}

/** What a function with these facts writes below the value passed at `index`. */
export function argumentWrites(
	facts: FunctionParameterWrites,
	index: number,
): ReadonlyArray<ParameterWrite> {
	return index < facts.parameters.length ? facts.parameters[index]! : (facts.rest ?? []);
}

class WriteSet {
	readonly #writes = new Map<string, ParameterWrite>();

	readonly #certain: boolean;
	readonly plain: PlainParts;
	/** The function whose parameter is followed; what it returns is followed where it is called. */
	readonly within: FunctionNode | undefined;

	/** `certain` keeps only what surely is written. */
	constructor(certain = false, plain: PlainParts = NO_PARTS, within?: FunctionNode) {
		this.#certain = certain;
		this.plain = plain;
		this.within = within;
	}

	/** The level to count on: one place for all when no level is free of what can change. */
	level(level: number): number {
		if (this.plain.depth === Infinity) return 0;
		return level < DEEPEST_HOLDER ? -Infinity : level;
	}

	add(path: Path, assumed?: true | boolean): void {
		if (assumed && this.#certain) return;
		const key = JSON.stringify(path);
		const known = this.#writes.get(key);
		if (known && (known.assumed || !assumed)) return;
		this.#writes.set(key, assumed ? { path: [...path], assumed: true } : { path: [...path] });
	}

	list(): ParameterWrite[] {
		const writes = [...this.#writes.values()];
		const whole = writes.find((write) => write.path.length === 0);
		if (!whole) return writes;
		return [writes.some((write) => write.assumed) ? { path: [], assumed: true } : whole];
	}
}

const PRIMITIVE_TYPES = [
	'TSStringKeyword',
	'TSNumberKeyword',
	'TSBooleanKeyword',
	'TSBigIntKeyword',
	'TSSymbolKeyword',
	'TSNullKeyword',
	'TSUndefinedKeyword',
	'TSLiteralType',
] as const satisfies readonly Node['type'][];

// A value declared a primitive has no members for the function to change.
function isPrimitiveType(type: Node): boolean {
	return type.type === 'TSUnionType'
		? type.types.every(isPrimitiveType)
		: is.oneOf(type, PRIMITIVE_TYPES);
}

function functionOfBinding(binding: Binding, module: ModuleSemantics): FunctionNode | null {
	const definition = soleDefinition(binding, module);
	const fn = definition && unwrap(definition);
	return isFunctionNode(fn) ? fn : null;
}

// Taking a value apart reaches at least one level in, unless a rest collects entries again.
function patternLevel(pattern: Node, level: number): number {
	if (pattern.type === 'ArrayPattern')
		return pattern.elements.some((element) => element?.type === 'RestElement') ? level : level + 1;
	if (pattern.type === 'ObjectPattern')
		return pattern.properties.some((property) => property.type === 'RestElement') ? level : level + 1;
	return level;
}

function resultLevel(method: string, level: number): number {
	// A named callback may pack what it is handed in any number of lists and objects.
	if (method.startsWith('reduce') || method === 'map' || method === 'flatMap') return -Infinity;
	if (method === 'get' || ELEMENT_RETURNING_METHODS.has(method)) return level + 1;
	return method === 'entries' ? level - 1 : level;
}

// A callback gets one element, and last the list itself; an accumulator may hold anything.
function callbackLevel(call: CallExpression, index: number, level: number): number {
	const callee = unwrap(call.callee);
	const method = callee.type === 'MemberExpression' ? memberKey(callee) : null;
	if (method?.startsWith('reduce')) return index === 0 ? -Infinity : index === 1 ? level + 1 : level;
	return index === 0 || method === 'toSorted' ? level + 1 : level;
}

function patternBindings(pattern: Node | undefined, module: ModuleSemantics): Binding[] {
	return patternIdentifiers(pattern).flatMap((name) => module.bindingOf(name) ?? []);
}

function declaredBindings(left: Node, module: ModuleSemantics): Binding[] {
	if (left.type !== 'VariableDeclaration') return patternBindings(left, module);
	return left.declarations.flatMap((declarator) => patternBindings(declarator.id, module));
}

function usesArguments(fn: Node, module: ModuleSemantics): boolean {
	if (fn.type === 'ArrowFunctionExpression') return false;
	const { start, end } = fn;
	return module.references.some(
		(reference) =>
			reference.binding === null &&
			reference.name === 'arguments' &&
			reference.node.start >= start &&
			reference.node.end <= end,
	);
}

function isGlobalReadingCall(callee: MemberExpression, module: ModuleSemantics): boolean {
	const object = unwrap(callee.object);
	const property = memberKey(callee);
	if (object.type !== 'Identifier' || property === null) return false;
	if (module.referenceOf(object)?.binding) return false;
	return READING_GLOBAL_CALLS.has(`${object.name}.${property}`);
}

// A reduce hands its seed to the callback, which may change it.
// Builtin array and string readers whose names user objects rarely reuse for methods that change an argument.
const ARGUMENT_READING_METHODS = new Set([
	'at',
	'charAt',
	'charCodeAt',
	'codePointAt',
	'endsWith',
	'includes',
	'indexOf',
	'join',
	'lastIndexOf',
	'localeCompare',
	'padEnd',
	'padStart',
	'repeat',
	'slice',
	'split',
	'startsWith',
	'substring',
	'toFixed',
	'toPrecision',
]);

function readsItsArguments(method: string | null): boolean {
	return method !== null && ARGUMENT_READING_METHODS.has(method);
}

/** A cast, parentheses or an optional chain, which leave what they hold the same value. */
const isValueWrapper = (node: Node | null): node is Wrapper | ChainExpression =>
	is.Wrapper(node) || node?.type === 'ChainExpression';

function unwrap(node: Node): Node {
	let current = node;
	while (isValueWrapper(current)) current = current.expression;
	return current;
}
