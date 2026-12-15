import type { AnyNode } from '../../ast/nodes.ts';
import type { FunctionParameterWrites, ParameterWrite } from '../../artifacts.ts';
import { isMutatingCollectionMethod } from './collect-expressions.ts';
import {
	argumentWrites,
	declaredBindings,
	ELEMENT_RESULT_METHODS,
	functionOfBinding,
	isFunctionNode,
	isGlobalReadingCall,
	isPrimitiveType,
	parentOf,
	patternBindings,
	READING_GLOBAL_CALLS,
	READING_METHODS,
	READING_PARENTS,
	readsItsArguments,
	staticKey,
	unwrap,
	usesArguments,
	VALUE_WRAPPERS,
	WHOLE_ASSUMED,
} from './parameter-writes.ts';
import { PATH_END } from './plain-values.ts';
import type { ModuleSemantics } from './shared-ast.ts';
import { ELEMENT_CALLBACK_METHODS } from './write-through-locals.ts';

// Kept apart from `parameter-writes.ts`, which the compiler ships everywhere; only the build-time call reach needs this.

type Binding = ModuleSemantics['bindings'][number];
type Path = ReadonlyArray<string>;

/**
 * One way code uses a value it holds: `write` changes it (or may), `escape` hands it to code the analysis does not
 * follow, `call` calls the function stored at the path with its holder as `this`. An exact path is the value's own;
 * otherwise the value is at or below it.
 */
export type HeldValueUse = {
	readonly how: 'write' | 'escape' | 'call';
	readonly path: ReadonlyArray<string>;
	readonly exact: boolean;
	readonly offset: number;
	/** For a value handed to an imported function: that function and the argument position, decided where it is known. */
	readonly into?: HeldInto;
	/** For a value stored into a module value (an export holding it, `TABLE.k = value`, `Object.assign(TABLE, value)`): that value. */
	readonly holder?: HeldHolder;
	/** The use runs only while its module loads. */
	readonly atLoad?: true;
	/** A write that sets one key (the last of its path), so it changes nothing inside what was there. */
	readonly key?: true;
	/** For a value stored into another: it is stored inside it, under some key, not as the other value itself. */
	readonly inside?: true;
};

/** `spread`: the elements of the value go to the parameters from `arg` on. */
export type HeldInto = { readonly specifier: string; readonly name: string; readonly arg: number; readonly spread?: true };
export type HeldHolder = { readonly local: string } | { readonly specifier: string; readonly name: string };

type Site = Omit<HeldValueUse, 'path'>;
const at = (how: Site['how'], exact: boolean, node: AnyNode): Site => ({
	how,
	exact,
	offset: node.start as number,
});

const TEST_CALLBACK_METHODS = new Set(['every', 'filter', 'find', 'findIndex', 'findLast', 'findLastIndex', 'some']);

// Where a held value leaves for code its holder cannot see: a return, a throw, an arrow's expression body.
const HANDING_PARENTS = new Set(['ReturnStatement', 'ThrowStatement', 'ArrowFunctionExpression']);

/**
 * Whether a value is ever changed, not only during one call: the write-through walk of `FunctionWritesAnalysis` where
 * handing the value on counts, a computed key is any one key (`*`) and each use keeps its site.
 */
export class HeldUsesAnalysis {
	readonly #module: ModuleSemantics;
	readonly #memo = new Map<object, FunctionParameterWrites>();
	readonly #visiting = new Set<object>();
	// The same facts for a function whose caller follows what it returns: a return of its own is no hand-on.
	readonly #followedMemo = new Map<object, Followed>();
	readonly #visitingFollowed = new Set<object>();
	#followed: AnyNode | null = null;
	// While a followed function's parameter is tracked: where in it what the function returns comes from.
	#returning: { path: Path; exact: boolean }[] = [];
	readonly #exported: ReadonlySet<Binding>;
	// The path each name was tracked at: a name holding values at two paths (`node = node.next`) holds something at or
	// below their common prefix, so it is tracked again there with the path no longer known.
	#heldPaths: Map<number, { readonly path: Path; readonly exact: boolean }> | null = null;

	constructor(module: ModuleSemantics) {
		this.#module = module;
		this.#exported = new Set(module.exports.flatMap((record) => (record.local ? [record.local] : [])));
	}

	/** Every use, anywhere in the module, that writes, hands on or calls into the value `binding` holds. */
	heldUses(binding: Binding): HeldValueUse[] {
		const out = new HeldSet();
		this.#heldPaths = new Map();
		this.#track(binding, [], true, out, new Set(), undefined, true);
		this.#heldPaths = null;
		return out.uses;
	}

	/**
	 * What a function does with each value it is handed, as uses relative to that value; a rest parameter is null.
	 * Null when it reads `arguments`.
	 */
	parameterUses(fn: AnyNode): (HeldValueUse[] | null)[] | null {
		if (usesArguments(fn, this.#module)) return null;
		return ((fn.params as AnyNode[] | undefined) ?? []).map((param) => {
			if (param.type === 'RestElement') return null;
			const target = param.type === 'AssignmentPattern' ? (param.left as AnyNode) : param;
			if (isPrimitiveType(target.typeAnnotation as AnyNode | undefined)) return [];
			const out = new HeldSet();
			this.#heldPaths = new Map();
			this.#trackPattern(target, [], true, out, new Set());
			this.#heldPaths = null;
			return out.uses;
		});
	}

	ofBinding(binding: Binding): FunctionParameterWrites | null {
		const fn = functionOfBinding(binding, this.#module);
		return fn ? this.#ofFunction(fn) : null;
	}

	#ofFunction(fn: AnyNode): FunctionParameterWrites {
		const known = this.#memo.get(fn);
		if (known) return known;
		if (this.#visiting.has(fn)) return { parameters: [], rest: WHOLE_ASSUMED };
		this.#visiting.add(fn);
		const outer = this.#followed;
		this.#followed = null;
		try {
			const facts = this.#analyze(fn);
			this.#memo.set(fn, facts);
			return facts;
		} finally {
			this.#visiting.delete(fn);
			this.#followed = outer;
		}
	}

	/**
	 * What a module's own function does with each value it is handed, when its caller follows what it returns: its uses
	 * of the value (a return of its own is none), and where in the value what it returns comes from. Null when unknown.
	 */
	#followedUses(fn: AnyNode): Followed | null {
		if (this.#followedMemo.has(fn)) return this.#followedMemo.get(fn)!;
		if (this.#visitingFollowed.has(fn) || usesArguments(fn, this.#module)) return null;
		this.#visitingFollowed.add(fn);
		const outer = { followed: this.#followed, returning: this.#returning, heldPaths: this.#heldPaths };
		this.#followed = fn;
		try {
			const uses: (HeldValueUse[] | null)[] = [];
			const returns: { path: Path; exact: boolean }[][] = [];
			for (const param of (fn.params as AnyNode[] | undefined) ?? []) {
				this.#returning = [];
				this.#heldPaths = new Map();
				if (param.type === 'RestElement') {
					uses.push(null);
					returns.push([]);
					continue;
				}
				const target = param.type === 'AssignmentPattern' ? (param.left as AnyNode) : param;
				const out = new HeldSet();
				if (!isPrimitiveType(target.typeAnnotation as AnyNode | undefined))
					this.#trackPattern(target, [], target.type === 'Identifier', out, new Set());
				uses.push(out.uses);
				returns.push(this.#returning);
			}
			const facts = { uses, returns };
			this.#followedMemo.set(fn, facts);
			return facts;
		} finally {
			this.#visitingFollowed.delete(fn);
			this.#followed = outer.followed;
			this.#returning = outer.returning;
			this.#heldPaths = outer.heldPaths;
		}
	}

	#analyze(fn: AnyNode): FunctionParameterWrites {
		const params = (fn.params as AnyNode[] | undefined) ?? [];
		if (usesArguments(fn, this.#module)) {
			return { parameters: params.map(() => WHOLE_ASSUMED), rest: WHOLE_ASSUMED };
		}
		const parameters: ParameterWrite[][] = [];
		let rest: ParameterWrite[] | undefined;
		for (const param of params) {
			const out = new HeldSet();
			if (param.type === 'RestElement') {
				for (const binding of patternBindings(param.argument as AnyNode, this.#module))
					this.#track(binding, [], false, out, new Set());
				rest = out.list().length > 0 ? [...WHOLE_ASSUMED] : [];
				continue;
			}
			const target = param.type === 'AssignmentPattern' ? (param.left as AnyNode) : param;
			if (isPrimitiveType(target.typeAnnotation as AnyNode | undefined)) {
				parameters.push([]);
				continue;
			}
			const plain = target.type === 'Identifier';
			for (const binding of patternBindings(target, this.#module))
				this.#track(binding, [], plain, out, new Set());
			parameters.push(out.list());
		}
		return rest ? { parameters, rest } : { parameters };
	}

	#heldPath(binding: Binding, base: Path, exact: boolean): { path: Path; exact: boolean } | null {
		const prior = this.#heldPaths?.get(binding.id);
		if (!this.#heldPaths) return { path: base, exact };
		if (!prior) {
			this.#heldPaths.set(binding.id, { path: base, exact });
			return { path: base, exact };
		}
		if (prior.exact === exact && JSON.stringify(prior.path) === JSON.stringify(base)) return null;
		if (
			(prior.path.includes(PATH_END) || base.includes(PATH_END)) &&
			(prior.path.length !== base.length || prior.path.indexOf(PATH_END) !== base.indexOf(PATH_END))
		) {
			const known = (keys: Path) => {
				const cut = keys.findIndex((key) => key.startsWith('*') || key === PATH_END);
				return cut === -1 ? keys : keys.slice(0, cut);
			};
			const [a, b] = [known(prior.path), known(base)];
			let common = 0;
			while (common < a.length && common < b.length && a[common] === b[common]) common++;
			const path = a.slice(0, common);
			if (!prior.exact && JSON.stringify(prior.path) === JSON.stringify(path)) return null;
			this.#heldPaths.set(binding.id, { path, exact: false });
			return { path, exact: false };
		}
		// Paths of one length that differ in keys hold something at any one key there (`*`); otherwise at their common prefix.
		let path: Path;
		if (prior.path.length === base.length) path = base.map((key, index) => (key === prior.path[index] ? key : '*'));
		else {
			let common = 0;
			while (
				common < prior.path.length &&
				common < base.length &&
				prior.path[common] === base[common] &&
				!base[common]!.startsWith('*')
			)
				common++;
			path = base.slice(0, common);
		}
		if (!prior.exact && JSON.stringify(prior.path) === JSON.stringify(path)) return null;
		this.#heldPaths.set(binding.id, { path, exact: false });
		return { path, exact: false };
	}

	#track(
		binding: Binding,
		base: Path,
		exact: boolean,
		out: HeldSet,
		seen: Set<string>,
		skip?: object,
		root = false,
		shallow: string | false = false,
	): void {
		const held = this.#heldPath(binding, base, exact);
		if (!held) return;
		const key = `${binding.id}:${held.exact}:${shallow}:${JSON.stringify(held.path)}`;
		if (seen.has(key)) return;
		seen.add(key);
		const node = binding.declarations[0] as unknown as AnyNode | undefined;
		if (!root && this.#exported.has(binding) && node)
			out.add(held.path, true, {
				...at('escape', held.exact, node),
				holder: { local: binding.name },
				...(held.exact || held.path.length > 0 ? {} : { inside: true as const }),
			});
		for (const reference of binding.references) {
			if (reference.inTypePosition || reference.isWrite || reference.node === skip) continue;
			this.#use(reference.node as unknown as AnyNode, held.path, held.exact, out, seen, shallow);
		}
	}

	// `shallow`: `node` is a copy made by spreading the value (`{ ...value }`): its own keys hold the value's members, so
	// a key of it is the value's key, setting one of its keys changes nothing of the value, and it as a whole holds the
	// value's members, not the value.
	#use(node: AnyNode, base: Path, exactBase: boolean, out: HeldSet, seen: Set<string>, shallow: string | false = false): void {
		const module = this.#module;
		const path = [...base];
		let exact = exactBase;
		let receiver: Path = path.slice();
		let method: string | null = null;
		let top = node;
		let member = false;
		let steps = 0;
		let copy = shallow;
		let ownKey = false;
		for (;;) {
			const parent = parentOf(module, top);
			if (!parent) return;
			if (
				(VALUE_WRAPPERS.has(parent.type ?? '') && parent.expression === top) ||
				(parent.type === 'AwaitExpression' && parent.argument === top)
			) {
				top = parent;
				continue;
			}
			if (parent.type === 'MemberExpression' && parent.object === top) {
				receiver = path.slice();
				method = staticKey(parent);
				ownKey = copy !== false;
				if (copy) {
					// A key written after the spread is the copy's own.
					if (method !== null && copy.split('!').slice(1).includes(method)) return;
					if (!path.includes(PATH_END)) path.push(method ?? copy);
					exact = false;
					copy = false;
				} else if (exact && method !== null) path.push(method);
				// A computed key is any one key (`*`), and the keys after it stay known.
				else if ((exact || path.includes('*')) && !path.includes(PATH_END)) {
					path.push(method ?? '*');
					exact = false;
				} else exact = false;
				member = true;
				steps++;
				top = parent;
				continue;
			}
			if (
				(parent.type === 'ConditionalExpression' && parent.test !== top) ||
				parent.type === 'LogicalExpression' ||
				(parent.type === 'SequenceExpression' &&
					(parent.expressions as AnyNode[]).at(-1) === top)
			) {
				top = parent;
				continue;
			}
			const holder = parentOf(module, parent);
			if (
				(parent.type === 'Property' &&
					parent.value === top &&
					holder?.type === 'ObjectExpression') ||
				parent.type === 'ArrayExpression' ||
				(parent.type === 'SpreadElement' &&
					(holder?.type === 'ObjectExpression' || holder?.type === 'ArrayExpression'))
			) {
				// A copy put into another value is followed as what is at some key of the value, and no further down.
				if (copy && !path.includes(PATH_END)) path.push(copy, PATH_END);
				copy = parent.type === 'SpreadElement' && holder?.type === 'ObjectExpression' ? copiedKeys(holder, parent) : false;
				// Spread into a list, its elements are the list's.
				if (parent.type === 'SpreadElement' && holder?.type === 'ArrayExpression' && !path.includes(PATH_END))
					path.push('*', PATH_END);
				ownKey = false;
				top = parent.type === 'ArrayExpression' ? parent : holder!;
				exact = false;
				member = false;
				steps = 0;
				method = null;
				receiver = path.slice();
				continue;
			}
			if (ownKey && steps === 1 && isWriteOf(parent, top)) return;
			if (copy && this.#shallowAlias(parent, top, path, out, seen, copy)) return;
			if (copy) {
				if (!path.includes(PATH_END)) path.push(copy, PATH_END);
				exact = false;
			}
			this.#decide(parent, top, { path, exact, receiver, method, member, steps }, out, seen);
			return;
		}
	}

	#decide(
		parent: AnyNode,
		top: AnyNode,
		use: {
			readonly path: Path;
			readonly exact: boolean;
			readonly receiver: Path;
			readonly method: string | null;
			readonly member: boolean;
			readonly steps: number;
		},
		out: HeldSet,
		seen: Set<string>,
	): void {
		const { path, exact, receiver, method, member, steps } = use;
		switch (parent.type) {
			// Exporting it hands it to importers, whose uses are their own.
			case 'ExportSpecifier':
				return;
			case 'AssignmentExpression':
				if (parent.left === top) {
					if (member) out.add(path, false, { ...at('write', exact, parent), ...(steps === 1 ? { key: true as const } : {}) });
					return;
				}
				if ((parent.left as AnyNode).type !== 'MemberExpression') {
					for (const alias of patternBindings(parent.left as AnyNode, this.#module))
						this.#track(alias, path, false, out, seen);
					return;
				}
				out.add(path, true, { ...this.#heldBy(at('escape', false, parent.left as AnyNode), parent.left as AnyNode), inside: true });
				return;
			case 'UpdateExpression':
				if (member) out.add(path, false, at('write', exact, parent));
				return;
			case 'UnaryExpression':
				if (parent.operator === 'delete' && member) out.add(path, false, at('write', exact, parent));
				return;
			case 'ConditionalExpression':
				return;
			case 'VariableDeclarator':
				if (parent.init !== top) return;
				return this.#trackPattern(parent.id as AnyNode, path, exact, out, seen);
			case 'AssignmentPattern':
				if (parent.right !== top) return;
				for (const alias of patternBindings(parent.left as AnyNode, this.#module))
					this.#track(
						alias,
						path,
						exact && (parent.left as AnyNode).type === 'Identifier',
						out,
						seen,
					);
				return;
			case 'ForOfStatement':
			case 'ForInStatement':
				if (parent.left === top) {
					if (member) out.add(path, false, at('write', exact, parent));
					return;
				}
				if (parent.type === 'ForInStatement' || parent.right !== top) return;
				{
					const left = parent.left as AnyNode;
					const declarators = left.type === 'VariableDeclaration' ? (left.declarations as AnyNode[]) : [];
					if (declarators.length === 1) return this.#trackPattern(declarators[0]!.id as AnyNode, [...path, '*'], false, out, seen);
				}
				for (const alias of declaredBindings(parent.left as AnyNode, this.#module))
					this.#track(alias, [...path, '*'], false, out, seen);
				return;
			case 'CallExpression':
				if (parent.callee === top) {
					if (member) this.#methodCall(parent, receiver, method, exact, out, seen);
					return;
				}
				if ((parent.arguments as AnyNode[]).includes(top)) {
					const into = this.#argument(
						parent,
						(parent.arguments as AnyNode[]).indexOf(top),
						path,
						exact,
						out,
					);
					// What the call returns may hold the value it was handed; an imported function's return is its use.
					if (into) return;
					const returns = this.#returnsOf(parent, (parent.arguments as AnyNode[]).indexOf(top));
					if (returns !== null) {
						for (const held of returns) this.#use(parent, exact ? [...path, ...held.path] : path, exact && held.exact, out, seen);
						return;
					}
					const returned = this.#returned(parent, path);
					if (returned) this.#use(parent, returned, false, out, seen);
				}
				return;
			case 'MemberExpression':
			case 'Property':
				if (parent.type === 'MemberExpression' && parent.property === top) return;
				if (parent.type === 'Property' && parent.key === top && parent.computed === true)
					return;
				out.add(path, true, at('escape', exact, top));
				return;
			case 'SpreadElement': {
				const call = parentOf(this.#module, parent);
				if (call?.type === 'CallExpression' && call.callee !== parent) {
					if (this.#mathCall(call)) return;
					// Its elements go to the function's parameters from this position on.
					const index = (call.arguments as AnyNode[]).indexOf(parent);
					if (this.#spreadInto(call, index, [...path, '*'], out)) return;
				}
				out.add(path, true, at('escape', exact, top));
				return;
			}
			default:
				if (parent.type === 'ArrowFunctionExpression' && this.#isTestCallback(parent)) return;
				if (this.#returnFollowed(parent, top, path, exact, out, seen)) return;
				if (!READING_PARENTS.has(parent.type ?? '') || HANDING_PARENTS.has(parent.type ?? ''))
					out.add(path, true, at('escape', exact, top));
		}
	}

	#methodCall(
		call: AnyNode,
		receiver: Path,
		method: string | null,
		exact: boolean,
		out: HeldSet,
		seen: Set<string>,
	): void {
		if (method === null) {
			out.add(receiver, true, at('write', false, call));
			return;
		}
		if (isMutatingCollectionMethod(method)) {
			out.add(receiver, false, at('write', exact, call));
			return;
		}
		if (!READING_METHODS.has(method)) {
			out.add([...receiver, method], true, at('call', exact, call));
			return;
		}
		const args = (call.arguments as AnyNode[] | undefined) ?? [];
		if (method.startsWith('reduce'))
			// A reduce with no seed starts its accumulator at the first element.
			this.#callback(call, receiver, args.length < 2 ? [0, 1, 3] : [1, 3], out, seen);
		else if (method === 'toSorted') {
			if (args.length > 0) this.#callback(call, receiver, [0, 1], out, seen);
		} else if (ELEMENT_CALLBACK_METHODS.has(method))
			this.#callback(call, receiver, [0, 2], out, seen);
		// What a written-out `map` or `flatMap` callback returns is followed from its return.
		const mapped = (method === 'map' || method === 'flatMap') && isFunctionNode(unwrap((args[0] ?? call) as AnyNode));
		if (ELEMENT_RESULT_METHODS.has(method) && !mapped) this.#use(call, [...receiver, '*'], false, out, seen);
	}

	// `indexes` are the callback parameters handed an element or, the last one listed, the array itself.
	#callback(
		call: AnyNode,
		receiver: Path,
		indexes: ReadonlyArray<number>,
		out: HeldSet,
		seen: Set<string>,
	): void {
		const args = (call.arguments as AnyNode[] | undefined) ?? [];
		const callback = unwrap((args[0] ?? call) as AnyNode);
		if (isFunctionNode(callback)) {
			const params = (callback.params as AnyNode[]) ?? [];
			for (const index of indexes)
				for (const alias of patternBindings(params[index], this.#module))
					this.#track(
						alias,
						index === indexes.at(-1) ? receiver : [...receiver, '*'],
						false,
						out,
						seen,
					);
			return;
		}
		const binding =
			callback.type === 'Identifier'
				? (this.#module.referenceOf(callback as never)?.binding ?? null)
				: null;
		const facts = binding ? this.ofBinding(binding) : null;
		if (!facts) {
			out.add(receiver, true, at('escape', false, call));
			return;
		}
		for (const index of indexes)
			for (const write of argumentWrites(facts, index))
				out.add(receiver, write.assumed === true, at(write.assumed ? 'escape' : 'write', false, call));
	}

	// What a module's own function returns goes where its calls go: followed there when every use of the function calls it.
	#returnFollowed(parent: AnyNode, top: AnyNode, path: Path, exact: boolean, out: HeldSet, seen: Set<string>): boolean {
		const fn =
			parent.type === 'ReturnStatement'
				? this.#innermostFunction(parent)
				: parent.type === 'ArrowFunctionExpression' && parent.body === top
					? parent
					: null;
		if (!fn) return false;
		if (fn === this.#followed) {
			this.#returning.push({ path, exact });
			return true;
		}
		const calls = this.#directCalls(fn) ?? this.#mappedBy(fn);
		if (!calls) return false;
		const kept = exact && calls.every((call) => unwrap(call.callee as AnyNode).type === 'Identifier');
		const key = `return:${fn.start as number}:${kept}:${JSON.stringify(path)}`;
		if (seen.has(key)) return true;
		seen.add(key);
		for (const call of calls) this.#use(call, path, kept, out, seen);
		return true;
	}

	// A callback whose results `map` or `flatMap` collect: what it returns is held by the list the call makes.
	#mappedBy(fn: AnyNode): AnyNode[] | null {
		const call = parentOf(this.#module, fn);
		if (call?.type !== 'CallExpression' || (call.arguments as AnyNode[])[0] !== fn) return null;
		const callee = unwrap(call.callee as AnyNode);
		const method = callee.type === 'MemberExpression' ? staticKey(callee) : null;
		return method === 'map' || method === 'flatMap' ? [call] : null;
	}

	#innermostFunction(node: AnyNode): AnyNode | null {
		for (let current = parentOf(this.#module, node); current; current = parentOf(this.#module, current))
			if (FUNCTION_TYPES.has(current.type ?? '')) return current;
		return null;
	}

	// Every place a function the module does not export is used, when each is a call of it; otherwise null.
	#directCalls(fn: AnyNode): AnyNode[] | null {
		const parent = parentOf(this.#module, fn);
		const id =
			fn.type === 'FunctionDeclaration'
				? (fn.id as AnyNode | null)
				: parent?.type === 'VariableDeclarator' && parent.init === fn
					? (parent.id as AnyNode)
					: null;
		const binding = id?.type === 'Identifier' ? this.#module.bindingOf(id as never) : null;
		if (!binding || this.#exported.has(binding)) return null;
		const calls: AnyNode[] = [];
		for (const reference of binding.references) {
			if (reference.inTypePosition) continue;
			const node = reference.node as unknown as AnyNode;
			const call = parentOf(this.#module, node);
			if (reference.isWrite || call?.type !== 'CallExpression' || call.callee !== node) return null;
			calls.push(call);
		}
		return calls;
	}

	// A name given a spread copy holds the copy.
	#shallowAlias(parent: AnyNode, top: AnyNode, path: Path, out: HeldSet, seen: Set<string>, copy: string): boolean {
		const target =
			parent.type === 'VariableDeclarator' && parent.init === top
				? (parent.id as AnyNode)
				: parent.type === 'AssignmentExpression' && parent.right === top
					? (parent.left as AnyNode)
					: null;
		if (target?.type !== 'Identifier') return false;
		const binding =
			parent.type === 'VariableDeclarator'
				? this.#module.bindingOf(target as never)
				: (this.#module.referenceOf(target as never)?.binding ?? null);
		if (!binding) return false;
		this.#track(binding, path, false, out, seen, undefined, false, copy);
		return true;
	}

	// Where in the argument at `index` what a call returns comes from, for a deep copy (nowhere) or a module's own
	// function; null when not known.
	#returnsOf(call: AnyNode, index: number): { path: Path; exact: boolean }[] | null {
		const callee = unwrap(call.callee as AnyNode);
		if (isGlobalCall(callee, this.#module, 'structuredClone')) return [];
		const binding = callee.type === 'Identifier' ? this.#module.referenceOf(callee as never)?.binding : null;
		const fn = binding && !binding.import ? functionOfBinding(binding, this.#module) : null;
		const facts = fn ? this.#followedUses(fn) : null;
		if (!facts || index >= facts.uses.length || facts.uses.includes(null)) return null;
		return facts.returns[index]!;
	}

	#spreadInto(call: AnyNode, index: number, elements: Path, out: HeldSet): boolean {
		const args = call.arguments as AnyNode[];
		if (args.slice(0, index).some((arg) => arg.type === 'SpreadElement')) return false;
		const callee = unwrap(call.callee as AnyNode);
		const binding = callee.type === 'Identifier' ? this.#module.referenceOf(callee as never)?.binding : null;
		const record = binding?.import;
		if (record && !record.typeOnly && record.kind !== 'namespace' && record.kind !== 'dynamic' && record.kind !== 'augmentation') {
			const into = { specifier: record.specifier, name: record.name ?? 'default', arg: index, spread: true as const };
			out.add(elements, true, { ...at('escape', false, call), into });
			return true;
		}
		const fn = binding ? functionOfBinding(binding, this.#module) : null;
		const facts = fn ? this.#followedUses(fn) : null;
		if (!facts || facts.uses.slice(index).includes(null) || facts.returns.slice(index).some((held) => held.length > 0)) return false;
		for (const use of facts.uses.slice(index).flatMap((uses) => uses ?? []))
			out.add(elements, use.how !== 'write', { ...use, exact: false, offset: call.start as number });
		return true;
	}

	// `Math`'s functions read numbers from their arguments and return a number.
	#mathCall(call: AnyNode): boolean {
		const callee = unwrap(call.callee as AnyNode);
		if (callee.type !== 'MemberExpression') return false;
		const object = unwrap(callee.object as AnyNode);
		return object.type === 'Identifier' && object.name === 'Math' && !this.#module.referenceOf(object as never)?.binding;
	}

	#heldBy(site: Site, target: AnyNode): Site {
		let root = unwrap(target);
		while (root.type === 'MemberExpression') root = unwrap(root.object as AnyNode);
		const binding = root.type === 'Identifier' ? this.#module.referenceOf(root as never)?.binding : null;
		if (!binding || (binding.scope.kind !== 'module' && !binding.import)) return site;
		const record = binding.import;
		if (!record) return functionOfBinding(binding, this.#module) ? site : { ...site, holder: { local: binding.name } };
		if (record.typeOnly || record.kind === 'namespace' || record.kind === 'dynamic' || record.kind === 'augmentation') return site;
		return { ...site, holder: { specifier: record.specifier, name: record.name ?? 'default' } };
	}

	// True when the value goes to an imported function, whose use of it is judged where that function is known.
	#argument(call: AnyNode, index: number, path: Path, exact: boolean, out: HeldSet): boolean {
		const callee = unwrap(call.callee as AnyNode);
		if (this.#mathCall(call)) return false;
		// A deep copy shares nothing with what it copies; entries made into an object are held by it, which the call returns.
		if (isGlobalCall(callee, this.#module, 'structuredClone')) return false;
		if (callee.type === 'MemberExpression' && isGlobalMethod(callee, this.#module, 'Object', 'fromEntries')) return false;
		if (callee.type === 'MemberExpression' && isGlobalMethod(callee, this.#module, 'Object', 'assign')) {
			if (index === 0) {
				out.add([...path, '*'], false, { ...at('write', false, call), key: true });
				return false;
			}
			const target = (call.arguments as AnyNode[])[0];
			out.add(path, true, target ? { ...this.#heldBy(at('escape', exact, call), target), inside: true } : at('escape', exact, call));
			return true;
		}
		// A spread before the value moves it to a parameter position no fact names.
		if (
			(call.arguments as AnyNode[])
				.slice(0, index)
				.some((arg) => arg.type === 'SpreadElement')
		) {
			out.add(path, true, at('escape', exact, call));
			return false;
		}
		if (callee.type === 'Identifier') {
			const binding = this.#module.referenceOf(callee as never)?.binding ?? null;
			if (!binding && READING_GLOBAL_CALLS.has(String(callee.name))) return false;
			const record = binding?.import;
			if (record && !record.typeOnly && record.kind !== 'namespace' && record.kind !== 'dynamic' && record.kind !== 'augmentation') {
				const into = { specifier: record.specifier, name: record.name ?? 'default', arg: index };
				out.add(path, true, { ...at('escape', exact, call), into });
				return true;
			}
			const fn = binding ? functionOfBinding(binding, this.#module) : null;
			const facts = fn ? this.#followedUses(fn) : null;
			if (facts) {
				const inner = index < facts.uses.length ? facts.uses[index] : facts.uses.includes(null) ? null : [];
				if (inner === null) out.add(path, true, at('escape', exact, call));
				for (const use of inner ?? [])
					out.add(exact ? [...path, ...use.path] : path, use.how !== 'write', {
						...use,
						exact: exact && use.exact,
						offset: call.start as number,
					});
				return false;
			}
		} else if (callee.type === 'MemberExpression' && readsItsArguments(staticKey(callee))) {
			return false;
		} else if (callee.type === 'MemberExpression' && isGlobalReadingCall(callee, this.#module)) {
			return false;
		}
		out.add(path, true, at('escape', exact, call));
		return false;
	}

	// An arrow whose result an array method only tests for truth (`list.filter((x) => TABLE[x])`) hands nothing on.
	#isTestCallback(arrow: AnyNode): boolean {
		const call = parentOf(this.#module, arrow);
		if (call?.type !== 'CallExpression' || (call.arguments as AnyNode[])[0] !== arrow) return false;
		const callee = unwrap(call.callee as AnyNode);
		return callee.type === 'MemberExpression' && TEST_CALLBACK_METHODS.has(staticKey(callee) ?? '');
	}

	// A platform reader that makes keys, flags or text from its argument returns none of it.
	#returned(call: AnyNode, path: Path): Path | null {
		if (this.#mathCall(call)) return null;
		const callee = unwrap(call.callee as AnyNode);
		const name =
			callee.type === 'Identifier' && !this.#module.referenceOf(callee as never)?.binding
				? String(callee.name)
				: callee.type === 'MemberExpression' && isGlobalReadingCall(callee, this.#module)
					? `${String(unwrap(callee.object as AnyNode).name)}.${staticKey(callee)}`
					: null;
		if (name === null || !READING_GLOBAL_CALLS.has(name)) return path;
		return name === 'Object.values' || name === 'Object.entries' ? path : null;
	}

	// `const { a, b: [c] } = value`: each name holds the value at its key path, exactly while the keys are static.
	#trackPattern(pattern: AnyNode, path: Path, exact: boolean, out: HeldSet, seen: Set<string>): void {
		switch (pattern.type) {
			case 'Identifier': {
				const binding = this.#module.bindingOf(pattern as never);
				if (binding) this.#track(binding, path, exact, out, seen);
				return;
			}
			case 'AssignmentPattern':
				return this.#trackPattern(pattern.left as AnyNode, path, exact, out, seen);
			case 'ObjectPattern':
				for (const property of (pattern.properties as AnyNode[]) ?? []) {
					if (property.type === 'RestElement') {
						this.#trackPattern(property.argument as AnyNode, path, false, out, seen);
						continue;
					}
					const key = property.computed === true ? null : keyOf(property.key as AnyNode);
					this.#trackPattern(
						property.value as AnyNode,
						key === null ? path : [...path, key],
						exact && key !== null,
						out,
						seen,
					);
				}
				return;
			case 'ArrayPattern':
				((pattern.elements as Array<AnyNode | null>) ?? []).forEach((element, index) => {
					if (!element) return;
					const rest = element.type === 'RestElement';
					this.#trackPattern(
						rest ? (element.argument as AnyNode) : element,
						rest ? path : [...path, String(index)],
						exact && !rest,
						out,
						seen,
					);
				});
				return;
			default:
				for (const binding of patternBindings(pattern, this.#module))
					this.#track(binding, path, false, out, seen);
		}
	}
}

function keyOf(key: AnyNode | undefined): string | null {
	if (!key) return null;
	if (key.type === 'Identifier') return String(key.name);
	return key.type === 'Literal' && (typeof key.value === 'string' || typeof key.value === 'number')
		? String(key.value)
		: null;
}

const FUNCTION_TYPES = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);

// Any key of a spread copy that a key written after the spread does not replace: `*` and `!key` for each such key.
function copiedKeys(object: AnyNode, spread: AnyNode): string {
	const properties = object.properties as AnyNode[];
	const after = properties.slice(properties.indexOf(spread) + 1);
	const own = after.flatMap((property) =>
		property.type === 'Property' && property.computed !== true ? [keyOf(property.key as AnyNode)] : [],
	);
	return own.some((key) => key === null || key.includes('!')) ? '*' : ['*', ...own].join('!');
}

function isWriteOf(parent: AnyNode, top: AnyNode): boolean {
	return (
		(parent.type === 'AssignmentExpression' && parent.left === top) ||
		parent.type === 'UpdateExpression' ||
		(parent.type === 'UnaryExpression' && parent.operator === 'delete')
	);
}

function isGlobalMethod(callee: AnyNode, module: ModuleSemantics, global: string, method: string): boolean {
	const object = unwrap(callee.object as AnyNode);
	return (
		object.type === 'Identifier' &&
		object.name === global &&
		staticKey(callee) === method &&
		!module.referenceOf(object as never)?.binding
	);
}

function isGlobalCall(callee: AnyNode, module: ModuleSemantics, name: string): boolean {
	return callee.type === 'Identifier' && callee.name === name && !module.referenceOf(callee as never)?.binding;
}

type Followed = { readonly uses: (HeldValueUse[] | null)[]; readonly returns: { path: Path; exact: boolean }[][] };

class HeldSet {
	readonly #writes = new Map<string, ParameterWrite>();
	readonly uses: HeldValueUse[] = [];

	add(path: Path, assumed: boolean, site: Site): void {
		this.uses.push({ ...site, path: [...path] });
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
