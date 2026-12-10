import { analyzeModule, testProvesGlobalDefined, type AnalyzedModule } from '../../js-ast.ts';

type Ast = { readonly type: string; readonly start: number; readonly end: number } & Record<
	string,
	unknown
>;
type Binding = NonNullable<AnalyzedModule['references'][number]['binding']>;

/**
 * What reaching code reads of the place it runs in, beyond its arguments and ECMAScript's own built-ins:
 * `page` (the document, the window, and any other host global), `gpu`, `clock`, `random`, `network`, `worker`,
 * `locale`, `memory` (weak references and finalizers), `code` (source text run as code) and `console`.
 */
export type HostReadKind =
	| 'page'
	| 'gpu'
	| 'clock'
	| 'random'
	| 'network'
	| 'worker'
	| 'locale'
	| 'memory'
	| 'code'
	| 'console';

export type CallReachHostRead = {
	readonly kind: HostReadKind;
	/** The global as read, with the property it reads when there is one (`Math.random`, `location.search`). */
	readonly name: string;
	readonly offset: number;
	/** The read sits in a branch that runs only where this global exists (`typeof document !== 'undefined' ? ... : ...`). */
	readonly onlyWhere?: string;
};

/** Code whose effect the analysis cannot follow: the reach that holds it is incomplete, never guessed. */
export type CallReachUnfollowable = {
	readonly reason:
		| 'code-from-text'
		| 'with'
		| 'proxy'
		| 'reflection'
		| 'property-descriptor'
		| 'dynamic-import'
		| 'commonjs-exports';
	readonly offset: number;
};

/** A write the code makes to a value that outlives the call: a module variable, or a property or method of one. */
export type CallReachModuleWrite = {
	readonly name: string;
	readonly how: 'assign' | 'property' | 'method-call';
	readonly offset: number;
};

type Target = { readonly unit: number } | { readonly import: number; readonly name: string };

export type CallReachUse = {
	readonly target: Target;
	/** `call` runs it, `construct` makes an instance, `member` reads a static member of it, `escape` hands it on. */
	readonly how: 'call' | 'construct' | 'member' | 'escape';
	readonly member?: string;
};

export type CallReachUnit = {
	readonly kind: 'module' | 'function' | 'class';
	readonly name: string;
	readonly offset: number;
	readonly hostReads: ReadonlyArray<CallReachHostRead>;
	/** Calls to `Math` functions whose last bits ECMAScript leaves to each engine (`sin`, `exp`, `pow`, ...), and `**`. */
	readonly engineMath: number;
	readonly uses: ReadonlyArray<CallReachUse>;
	/** Property names it reads, writes or calls; a method or accessor of that name may run. */
	readonly members: ReadonlyArray<string>;
	/** It reads or calls a property whose name is computed, so any method or accessor may run. */
	readonly anyMember?: true;
	/** It reads or calls a property by a computed number, so a method or accessor named by a number may run. */
	readonly indexMember?: true;
	readonly moduleWrites: ReadonlyArray<CallReachModuleWrite>;
	readonly unfollowable: ReadonlyArray<CallReachUnfollowable>;
	/** For a class: the class it extends. */
	readonly superClass?: Target;
};

/** A function stored under a property name: it can run once its owner exists (a class constructed, a unit run). */
export type CallReachMember = {
	readonly name: string;
	readonly unit: number;
	readonly owner: { readonly class: number } | { readonly unit: number };
	readonly accessor?: true;
};

/** One module's call-reach facts, read from its own source: the unit every caller links across the module graph. */
export type ModuleCallReach = {
	readonly units: ReadonlyArray<CallReachUnit>;
	/** Static and literal dynamic imports, type-only ones left out; `dynamic` imports run only when their unit runs. */
	readonly imports: ReadonlyArray<{
		readonly specifier: string;
		readonly dynamic?: true;
		readonly unit?: number;
	}>;
	readonly exports: Readonly<Record<string, Target>>;
	/** `export * from` modules, by import index. */
	readonly starExports: ReadonlyArray<number>;
	readonly members: ReadonlyArray<CallReachMember>;
	/** The source did not parse: nothing it does can be followed. */
	readonly unparsed?: true;
};

const ECMASCRIPT_GLOBALS = new Set([
	'globalThis',
	'Infinity',
	'NaN',
	'undefined',
	'isFinite',
	'isNaN',
	'parseFloat',
	'parseInt',
	'decodeURI',
	'decodeURIComponent',
	'encodeURI',
	'encodeURIComponent',
	'AggregateError',
	'Array',
	'ArrayBuffer',
	'BigInt',
	'BigInt64Array',
	'BigUint64Array',
	'Boolean',
	'DataView',
	'Date',
	'Error',
	'EvalError',
	'Float16Array',
	'Float32Array',
	'Float64Array',
	'Int8Array',
	'Int16Array',
	'Int32Array',
	'Iterator',
	'Map',
	'Number',
	'Object',
	'Promise',
	'RangeError',
	'ReferenceError',
	'RegExp',
	'Set',
	'SharedArrayBuffer',
	'String',
	'Symbol',
	'SyntaxError',
	'TypeError',
	'Uint8Array',
	'Uint8ClampedArray',
	'Uint16Array',
	'Uint32Array',
	'URIError',
	'WeakMap',
	'WeakSet',
	'Atomics',
	'JSON',
	'Math',
	'Proxy',
	'Reflect',
	'arguments',
]);
const ENGINE_MATH = new Set([
	'acos',
	'acosh',
	'asin',
	'asinh',
	'atan',
	'atanh',
	'atan2',
	'cbrt',
	'cos',
	'cosh',
	'exp',
	'expm1',
	'hypot',
	'log',
	'log1p',
	'log10',
	'log2',
	'pow',
	'sin',
	'sinh',
	'tan',
	'tanh',
]);
// Web platform globals that compute from their arguments alone.
const HOST_COMPUTE = new Set([
	'TextEncoder',
	'TextDecoder',
	'URL',
	'URLSearchParams',
	'atob',
	'btoa',
	'structuredClone',
	'queueMicrotask',
	'Blob',
	'Response',
	'DecompressionStream',
	'CompressionStream',
	'ReadableStream',
	'WritableStream',
	'TransformStream',
	'AbortController',
	'AbortSignal',
	'DOMException',
	'Event',
	'EventTarget',
]);
const HOST_KINDS: ReadonlyArray<readonly [HostReadKind, ReadonlySet<string>]> = [
	[
		'clock',
		new Set([
			'performance',
			'setTimeout',
			'setInterval',
			'clearTimeout',
			'clearInterval',
			'requestAnimationFrame',
			'cancelAnimationFrame',
			'requestIdleCallback',
			'cancelIdleCallback',
		]),
	],
	['random', new Set(['crypto'])],
	[
		'network',
		new Set([
			'fetch',
			'XMLHttpRequest',
			'WebSocket',
			'Request',
			'Headers',
			'EventSource',
			'FormData',
			'WebTransport',
		]),
	],
	[
		'gpu',
		new Set([
			'WebGLRenderingContext',
			'WebGL2RenderingContext',
			'GPUBufferUsage',
			'GPUTextureUsage',
			'GPUShaderStage',
			'GPUMapMode',
			'GPUColorWrite',
		]),
	],
	[
		'worker',
		new Set([
			'postMessage',
			'onmessage',
			'importScripts',
			'Worker',
			'SharedWorker',
			'MessageChannel',
			'BroadcastChannel',
		]),
	],
	['memory', new Set(['WeakRef', 'FinalizationRegistry'])],
	['locale', new Set(['Intl'])],
	['code', new Set(['eval', 'Function'])],
	['console', new Set(['console'])],
];

// `called`: the global itself is called (`Date()`), or constructed with no arguments (`new Date()`).
function hostReadKind(name: string, property: string | null, called: boolean): HostReadKind | null {
	if (name === 'Math') return property === 'random' ? 'random' : null;
	if (name === 'Date')
		return property === 'now' || (property === null && called) ? 'clock' : null;
	for (const [kind, names] of HOST_KINDS) if (names.has(name)) return kind;
	if (ECMASCRIPT_GLOBALS.has(name) || HOST_COMPUTE.has(name)) return null;
	return 'page';
}

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const CLASSES = new Set(['ClassDeclaration', 'ClassExpression']);
const MEMBER_HOLDERS = new Set(['MethodDefinition', 'Property', 'PropertyDefinition']);

function keyName(node: Ast | undefined | null): string | null {
	if (!node) return null;
	if (node.type === 'Identifier' || node.type === 'PrivateIdentifier') return String(node.name);
	if (
		node.type === 'Literal' &&
		(typeof node.value === 'string' || typeof node.value === 'number')
	)
		return String(node.value);
	return null;
}

function unparen(node: Ast): Ast {
	let current = node;
	while (
		current.type === 'ParenthesizedExpression' ||
		current.type === 'TSAsExpression' ||
		current.type === 'TSSatisfiesExpression' ||
		current.type === 'TSNonNullExpression'
	)
		current = current.expression as Ast;
	return current;
}

type MutableUnit = {
	kind: CallReachUnit['kind'];
	name: string;
	offset: number;
	hostReads: CallReachHostRead[];
	engineMath: number;
	uses: CallReachUse[];
	members: Set<string>;
	anyMember: boolean;
	indexMember: boolean;
	moduleWrites: CallReachModuleWrite[];
	unfollowable: CallReachUnfollowable[];
	superClass?: Target;
};

/** The call-reach facts of one module, from yuku's analysis of its source alone. */
export function analyzeModuleCallReach(input: {
	readonly filename: string;
	readonly source: string;
}): ModuleCallReach {
	let module: AnalyzedModule;
	try {
		module = analyzeModule(input.source, { path: input.filename });
	} catch {
		return {
			units: [],
			imports: [],
			exports: {},
			starExports: [],
			members: [],
			unparsed: true,
		};
	}
	if (module.diagnostics.some((diagnostic) => diagnostic.severity === 'error'))
		return {
			units: [],
			imports: [],
			exports: {},
			starExports: [],
			members: [],
			unparsed: true,
		};
	return new ModuleReader(module).read();
}

class ModuleReader {
	readonly #module: AnalyzedModule;
	readonly #units: MutableUnit[] = [];
	readonly #unitOf = new Map<Ast, number>();
	readonly #members: CallReachMember[] = [];
	readonly #imports: { specifier: string; dynamic?: true; unit?: number }[] = [];
	readonly #importIndex = new Map<string, number>();

	constructor(module: AnalyzedModule) {
		this.#module = module;
	}

	read(): ModuleCallReach {
		const program = this.#module.program as unknown as Ast;
		this.#unit(program, 'module', '(top level)');
		for (const record of this.#module.imports) {
			if (record.typeOnly || record.kind === 'augmentation' || record.kind === 'dynamic')
				continue;
			this.#importFor(record.specifier);
		}
		for (const record of this.#module.exports)
			if (record.specifier && !record.typeOnly) this.#importFor(record.specifier);
		this.#visit(program, 0, []);
		const exports: Record<string, Target> = {};
		const starExports: number[] = [];
		for (const record of this.#module.exports) {
			if (record.typeOnly) continue;
			if (record.kind === 'star' && record.specifier)
				starExports.push(this.#importFor(record.specifier));
			else if (
				(record.kind === 'reExport' || record.kind === 'namespace') &&
				record.specifier &&
				record.name
			)
				exports[record.name] = {
					import: this.#importFor(record.specifier),
					name: record.kind === 'namespace' ? '*' : (record.fromName ?? record.name),
				};
			else if (record.name && record.local) {
				const target = this.#targetOfBinding(record.local);
				if (target) exports[record.name] = target;
			} else if (record.name === 'default') {
				const declaration = (record.node as unknown as Ast).declaration as Ast | undefined;
				const value = declaration && unparen(declaration);
				exports.default =
					value && FUNCTIONS.has(value.type)
						? { unit: this.#unit(value, 'function', 'default') }
						: value && CLASSES.has(value.type)
							? { unit: this.#unit(value, 'class', 'default') }
							: { unit: 0 };
			}
		}
		const flags = this.#module.moduleFlags;
		if (flags.usesExports || flags.usesModule)
			this.#units[0]!.unfollowable.push({ reason: 'commonjs-exports', offset: 0 });
		return {
			units: this.#units.map((unit) => ({
				kind: unit.kind,
				name: unit.name,
				offset: unit.offset,
				hostReads: unit.hostReads,
				engineMath: unit.engineMath,
				uses: unit.uses,
				members: [...unit.members].sort(),
				...(unit.anyMember ? { anyMember: true as const } : {}),
				...(unit.indexMember && !unit.anyMember ? { indexMember: true as const } : {}),
				moduleWrites: unit.moduleWrites,
				unfollowable: unit.unfollowable,
				...(unit.superClass ? { superClass: unit.superClass } : {}),
			})),
			imports: this.#imports,
			exports,
			starExports,
			members: this.#members,
		};
	}

	#importFor(specifier: string, dynamicUnit?: number): number {
		const key = dynamicUnit === undefined ? specifier : `${specifier}\0${dynamicUnit}`;
		const known = this.#importIndex.get(key);
		if (known !== undefined) return known;
		this.#imports.push(
			dynamicUnit === undefined
				? { specifier }
				: { specifier, dynamic: true, unit: dynamicUnit },
		);
		this.#importIndex.set(key, this.#imports.length - 1);
		return this.#imports.length - 1;
	}

	#unit(node: Ast, kind: CallReachUnit['kind'], name: string): number {
		const known = this.#unitOf.get(node);
		if (known !== undefined) return known;
		this.#units.push({
			kind,
			name,
			offset: node.start,
			hostReads: [],
			engineMath: 0,
			uses: [],
			members: new Set(),
			anyMember: false,
			indexMember: false,
			moduleWrites: [],
			unfollowable: [],
		});
		this.#unitOf.set(node, this.#units.length - 1);
		return this.#units.length - 1;
	}

	#nameOf(node: Ast): string {
		const id = node.id as Ast | null | undefined;
		if (id && keyName(id)) return keyName(id)!;
		const parent = this.#module.parentOf(node as never) as unknown as Ast | null;
		if (parent && MEMBER_HOLDERS.has(parent.type))
			return keyName(parent.key as Ast) ?? 'anonymous';
		if (parent?.type === 'VariableDeclarator') return keyName(parent.id as Ast) ?? 'anonymous';
		return 'anonymous';
	}

	// The unit a declared name's value is: its function, its class, or the module top level that sets it.
	#targetOfBinding(binding: Binding): Target | null {
		const record = binding.import;
		if (record) {
			if (record.typeOnly) return null;
			const index = this.#importFor(record.specifier);
			return {
				import: index,
				name: record.kind === 'namespace' ? '*' : (record.name ?? 'default'),
			};
		}
		const declaration = binding.declarations[0] as unknown as Ast | undefined;
		if (!declaration) return null;
		const parent = this.#module.parentOf(declaration as never) as unknown as Ast | null;
		if (parent && FUNCTIONS.has(parent.type) && parent.id === declaration)
			return { unit: this.#unit(parent, 'function', this.#nameOf(parent)) };
		if (parent && CLASSES.has(parent.type) && parent.id === declaration)
			return { unit: this.#unit(parent, 'class', this.#nameOf(parent)) };
		if (parent?.type === 'VariableDeclarator' && parent.id === declaration && parent.init) {
			const init = unparen(parent.init as Ast);
			if (FUNCTIONS.has(init.type))
				return { unit: this.#unit(init, 'function', this.#nameOf(init)) };
			if (CLASSES.has(init.type))
				return { unit: this.#unit(init, 'class', this.#nameOf(init)) };
		}
		return binding.scope.kind === 'module' ? { unit: 0 } : null;
	}

	#isModuleValue(binding: Binding | null): boolean {
		if (!binding) return false;
		if (binding.import) return binding.import.kind !== 'namespace';
		if (binding.scope.kind !== 'module') return false;
		const target = this.#targetOfBinding(binding);
		return !(target && 'unit' in target && target.unit !== 0);
	}

	// The name a member chain starts from (`list` in `list.items[0].push`), when it is a plain name.
	#rootReference(node: Ast) {
		let current = unparen(node);
		while (current.type === 'MemberExpression') current = unparen(current.object as Ast);
		return current.type === 'Identifier' ? this.#module.referenceOf(current as never) : null;
	}

	#guardsFor(test: Ast, outcome: boolean, guards: readonly string[]): readonly string[] {
		const names: string[] = [];
		const collect = (node: Ast) => {
			if (node.type === 'UnaryExpression' && node.operator === 'typeof') {
				const argument = unparen(node.argument as Ast);
				const name =
					argument.type === 'Identifier'
						? String(argument.name)
						: argument.type === 'MemberExpression'
							? keyName(argument.property as Ast)
							: null;
				if (name) names.push(name);
			}
			if (
				node.type === 'BinaryExpression' &&
				node.operator === 'in' &&
				(node.left as Ast).type === 'Literal'
			)
				names.push(String((node.left as Ast).value));
			for (const key in node) {
				const value = node[key];
				if (Array.isArray(value))
					for (const child of value)
						if (child && typeof child === 'object' && 'type' in child)
							collect(child as Ast);
				if (value && typeof value === 'object' && 'type' in value) collect(value as Ast);
			}
		};
		collect(test);
		const proven = names.filter((name) =>
			testProvesGlobalDefined(this.#module, test as never, name, outcome),
		);
		return proven.length ? [...guards, ...proven] : guards;
	}

	#visit(node: Ast, unit: number, guards: readonly string[]): void {
		const module = this.#module;
		const parent = module.parentOf(node as never) as unknown as Ast | null;
		let inner = unit;
		if (FUNCTIONS.has(node.type)) {
			inner = this.#unit(node, 'function', this.#nameOf(node));
			if (
				parent &&
				MEMBER_HOLDERS.has(parent.type) &&
				!parent.computed &&
				keyName(parent.key as Ast)
			) {
				const name = keyName(parent.key as Ast)!;
				const accessor = parent.kind === 'get' || parent.kind === 'set';
				const holder =
					parent.type === 'Property'
						? null
						: (module.parentOf(
								module.parentOf(parent as never)!,
							) as unknown as Ast | null);
				const owner =
					holder && CLASSES.has(holder.type) && !parent.static
						? { class: this.#unit(holder, 'class', this.#nameOf(holder)) }
						: { unit };
				this.#members.push({
					name,
					unit: inner,
					owner,
					...(accessor ? { accessor: true as const } : {}),
				});
			} else if (
				parent?.type === 'AssignmentExpression' &&
				parent.right === node &&
				(parent.left as Ast).type === 'MemberExpression' &&
				keyName((parent.left as Ast).property as Ast) &&
				!(parent.left as Ast).computed
			) {
				this.#members.push({
					name: keyName((parent.left as Ast).property as Ast)!,
					unit: inner,
					owner: { unit },
				});
			} else if (
				node.type !== 'FunctionDeclaration' &&
				!(parent?.type === 'VariableDeclarator' && parent.init === node) &&
				!(parent && MEMBER_HOLDERS.has(parent.type))
			) {
				this.#units[unit]!.uses.push({ target: { unit: inner }, how: 'escape' });
			}
		}
		if (CLASSES.has(node.type)) {
			const self = this.#unit(node, 'class', this.#nameOf(node));
			const body = (node.body as Ast).body as Ast[];
			for (const element of body) {
				if (element.type === 'MethodDefinition' && element.kind === 'constructor')
					this.#units[self]!.uses.push({
						target: {
							unit: this.#unit(element.value as Ast, 'function', 'constructor'),
						},
						how: 'call',
					});
				if (
					element.type === 'StaticBlock' ||
					(element.type === 'PropertyDefinition' && element.static)
				)
					this.#units[unit]!.uses.push({
						target: { unit: self },
						how: 'member',
						member: '(static initialiser)',
					});
			}
			if (node.superClass) {
				const superClass = unparen(node.superClass as Ast);
				const reference =
					superClass.type === 'Identifier'
						? module.referenceOf(superClass as never)
						: null;
				const target = reference?.binding ? this.#targetOfBinding(reference.binding) : null;
				if (target) this.#units[self]!.superClass = target;
				else
					this.#units[self]!.unfollowable.push({
						reason: 'reflection',
						offset: superClass.start,
					});
			}
			if (
				node.type === 'ClassExpression' &&
				!(parent?.type === 'VariableDeclarator' && parent.init === node)
			)
				this.#units[unit]!.uses.push({ target: { unit: self }, how: 'escape' });
		}
		this.#read(node, parent, inner, guards);
		// Instance field initialisers run as part of constructing the class.
		const childUnit = (child: Ast) =>
			node.type === 'PropertyDefinition' && !node.static && child === node.value
				? (this.#classOfField(node) ?? inner)
				: inner;
		const branch = (test: Ast, consequent: Ast | null, alternate: Ast | null) => {
			this.#visit(test, inner, guards);
			if (consequent) this.#visit(consequent, inner, this.#guardsFor(test, true, guards));
			if (alternate) this.#visit(alternate, inner, this.#guardsFor(test, false, guards));
		};
		if (node.type === 'IfStatement' || node.type === 'ConditionalExpression')
			return branch(
				node.test as Ast,
				node.consequent as Ast,
				(node.alternate as Ast | null) ?? null,
			);
		if (node.type === 'LogicalExpression' && node.operator !== '??')
			return branch(
				node.left as Ast,
				node.operator === '&&' ? (node.right as Ast) : null,
				node.operator === '||' ? (node.right as Ast) : null,
			);
		for (const key in node) {
			if (
				key === 'type' ||
				key === 'start' ||
				key === 'end' ||
				key === 'typeAnnotation' ||
				key === 'returnType' ||
				key === 'typeParameters' ||
				key === 'typeArguments'
			)
				continue;
			const value = node[key];
			if (Array.isArray(value)) {
				for (const child of value)
					if (
						child &&
						typeof child === 'object' &&
						typeof (child as Ast).type === 'string'
					)
						this.#visit(child as Ast, childUnit(child as Ast), guards);
			} else if (
				value &&
				typeof value === 'object' &&
				typeof (value as Ast).type === 'string'
			)
				this.#visit(value as Ast, childUnit(value as Ast), guards);
		}
	}

	#classOfField(field: Ast): number | null {
		const holder = this.#module.parentOf(
			this.#module.parentOf(field as never)!,
		) as unknown as Ast | null;
		return holder && CLASSES.has(holder.type)
			? this.#unit(holder, 'class', this.#nameOf(holder))
			: null;
	}

	#read(node: Ast, parent: Ast | null, unitIndex: number, guards: readonly string[]): void {
		const module = this.#module;
		const unit = this.#units[unitIndex]!;
		switch (node.type) {
			case 'WithStatement':
				unit.unfollowable.push({ reason: 'with', offset: node.start });
				return;
			case 'ImportExpression': {
				const source = unparen(node.source as Ast);
				if (source.type === 'Literal' && typeof source.value === 'string')
					this.#importFor(source.value, unitIndex);
				else if (
					source.type === 'TemplateLiteral' &&
					(source.expressions as unknown[]).length === 0
				)
					this.#importFor(
						String(((source.quasis as Ast[])[0]!.value as { cooked: string }).cooked),
						unitIndex,
					);
				else unit.unfollowable.push({ reason: 'dynamic-import', offset: node.start });
				return;
			}
			case 'BinaryExpression':
				if (node.operator === '**') unit.engineMath++;
				return;
			case 'AssignmentExpression':
				if (node.operator === '**=') unit.engineMath++;
				this.#write(node.left as Ast, unitIndex, 'property');
				return;
			case 'UpdateExpression':
				this.#write(node.argument as Ast, unitIndex, 'property');
				return;
			case 'UnaryExpression':
				if (node.operator === 'delete')
					this.#write(node.argument as Ast, unitIndex, 'property');
				return;
			case 'Super': {
				if (
					parent?.type === 'MemberExpression' &&
					!parent.computed &&
					keyName(parent.property as Ast)
				)
					unit.members.add(keyName(parent.property as Ast)!);
				return;
			}
			case 'MemberExpression': {
				const object = unparen(node.object as Ast);
				const freeObject =
					object.type === 'Identifier' &&
					module.referenceOf(object as never)?.binding === null;
				if (freeObject) return;
				if (!node.computed) {
					const name = keyName(node.property as Ast);
					if (name) unit.members.add(name);
				} else {
					const key = unparen(node.property as Ast);
					if (key.type === 'Literal') unit.members.add(String(key.value));
					else if (this.#isNumber(key, new Set())) unit.indexMember = true;
					else unit.anyMember = true;
				}
				if (
					parent?.type === 'CallExpression' &&
					parent.callee === node &&
					node !== object
				) {
					const root = this.#rootReference(object);
					if (root?.binding && this.#isModuleValue(root.binding) && unitIndex !== 0)
						unit.moduleWrites.push({
							name: root.binding.name,
							how: 'method-call',
							offset: node.start,
						});
				}
				return;
			}
			case 'Identifier':
				this.#reference(node, parent, unitIndex, guards);
				return;
			case 'NewExpression':
			case 'CallExpression': {
				const callee = unparen(node.callee as Ast);
				const freeCallee =
					callee.type === 'Identifier' &&
					module.referenceOf(callee as never)?.binding === null;
				if (freeCallee && callee.name === 'Proxy')
					unit.unfollowable.push({ reason: 'proxy', offset: node.start });
				if (freeCallee && (callee.name === 'eval' || callee.name === 'Function'))
					unit.unfollowable.push({ reason: 'code-from-text', offset: node.start });
				if (callee.type === 'MemberExpression' && !callee.computed) {
					const object = unparen(callee.object as Ast);
					const free =
						object.type === 'Identifier' &&
						module.referenceOf(object as never)?.binding === null;
					const method = keyName(callee.property as Ast);
					if (free && object.name === 'Reflect')
						unit.unfollowable.push({ reason: 'reflection', offset: node.start });
					if (
						free &&
						object.name === 'Object' &&
						method &&
						['defineProperty', 'defineProperties', 'create', 'setPrototypeOf'].includes(
							method,
						) &&
						this.#descriptorsRunCode(node)
					)
						unit.unfollowable.push({
							reason: 'property-descriptor',
							offset: node.start,
						});
					if (free && object.name === 'Math' && method && ENGINE_MATH.has(method))
						unit.engineMath++;
				}
				return;
			}
		}
	}

	// Whether an expression always yields a number: arithmetic, a counter, or a local only ever set to numbers.
	#isNumber(expression: Ast, seen: Set<Binding>): boolean {
		const node = unparen(expression);
		switch (node.type) {
			case 'Literal':
				return typeof node.value === 'number';
			case 'UpdateExpression':
				return true;
			case 'UnaryExpression':
				return node.operator === '-' || node.operator === '+' || node.operator === '~';
			case 'BinaryExpression':
				if (node.operator === '+')
					return (
						this.#isNumber(node.left as Ast, seen) &&
						this.#isNumber(node.right as Ast, seen)
					);
				return ['-', '*', '/', '%', '**', '|', '&', '^', '<<', '>>', '>>>'].includes(
					String(node.operator),
				);
			case 'ConditionalExpression':
				return (
					this.#isNumber(node.consequent as Ast, seen) &&
					this.#isNumber(node.alternate as Ast, seen)
				);
			case 'CallExpression': {
				const callee = unparen(node.callee as Ast);
				if (callee.type !== 'MemberExpression' || callee.computed) return false;
				const object = unparen(callee.object as Ast);
				return (
					object.type === 'Identifier' &&
					object.name === 'Math' &&
					this.#module.referenceOf(object as never)?.binding === null
				);
			}
			case 'Identifier': {
				const binding = this.#module.referenceOf(node as never)?.binding;
				if (!binding) return false;
				if (seen.has(binding)) return true;
				if (binding.import || binding.scope.kind === 'module') return false;
				seen.add(binding);
				for (const declaration of binding.declarations) {
					const parent = this.#module.parentOf(
						declaration as never,
					) as unknown as Ast | null;
					if (
						parent?.type !== 'VariableDeclarator' ||
						parent.id !== declaration ||
						!parent.init ||
						!this.#isNumber(parent.init as Ast, seen)
					)
						return false;
				}
				for (const reference of binding.references) {
					if (!reference.isWrite) continue;
					const write = this.#module.parentOf(reference.node) as unknown as Ast | null;
					if (write?.type === 'UpdateExpression') continue;
					if (
						write?.type !== 'AssignmentExpression' ||
						write.left !== (reference.node as unknown)
					)
						return false;
					if (write.operator !== '=' && write.operator !== '+=') continue;
					if (!this.#isNumber(write.right as Ast, seen)) return false;
				}
				return true;
			}
		}
		return false;
	}

	// Descriptors that can run code (`get`, `set`, a computed or non-literal descriptor), or a prototype changed.
	#descriptorsRunCode(call: Ast): boolean {
		const callee = unparen(call.callee as Ast);
		const method = keyName(callee.property as Ast);
		if (method === 'setPrototypeOf') return true;
		const args = call.arguments as Ast[];
		const descriptorArgs =
			method === 'defineProperty'
				? [args[2]]
				: method === 'defineProperties' || method === 'create'
					? [args[1]]
					: [];
		const runsCode = (descriptor: Ast | undefined): boolean => {
			if (!descriptor) return false;
			const node = unparen(descriptor);
			if (node.type !== 'ObjectExpression') return true;
			return (node.properties as Ast[]).some(
				(property) =>
					property.type !== 'Property' ||
					property.computed ||
					['get', 'set'].includes(keyName(property.key as Ast) ?? ''),
			);
		};
		if (method === 'defineProperty') return runsCode(descriptorArgs[0]);
		const map = descriptorArgs[0] && unparen(descriptorArgs[0]);
		if (!map) return false;
		if (map.type !== 'ObjectExpression') return true;
		return (map.properties as Ast[]).some(
			(property) =>
				property.type !== 'Property' ||
				property.computed ||
				runsCode(property.value as Ast),
		);
	}

	#write(target: Ast, unitIndex: number, how: 'property'): void {
		const node = unparen(target);
		if (node.type !== 'MemberExpression' || unitIndex === 0) return;
		const root = this.#rootReference(node);
		if (root?.binding && this.#isModuleValue(root.binding))
			this.#units[unitIndex]!.moduleWrites.push({
				name: root.binding.name,
				how,
				offset: node.start,
			});
	}

	#reference(node: Ast, parent: Ast | null, unitIndex: number, guards: readonly string[]): void {
		const module = this.#module;
		const reference = module.referenceOf(node as never);
		if (!reference || reference.inTypePosition) return;
		const unit = this.#units[unitIndex]!;
		if (reference.binding === null) {
			if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof') return;
			const name = String(node.name);
			const property =
				parent?.type === 'MemberExpression' && parent.object === node && !parent.computed
					? keyName(parent.property as Ast)
					: null;
			const called =
				(parent?.type === 'CallExpression' && parent.callee === node) ||
				(parent?.type === 'NewExpression' &&
					parent.callee === node &&
					(parent.arguments as unknown[]).length === 0);
			const kind = hostReadKind(name, property, called);
			if (!kind) return;
			const onlyWhere =
				guards.find((guard) => guard === name || guard === property) ?? guards.at(-1);
			unit.hostReads.push({
				kind,
				name: property ? `${name}.${property}` : name,
				offset: node.start,
				...(onlyWhere ? { onlyWhere } : {}),
			});
			return;
		}
		const binding = reference.binding;
		if (reference.isWrite) {
			if (unitIndex !== 0 && binding.scope.kind === 'module')
				unit.moduleWrites.push({ name: binding.name, how: 'assign', offset: node.start });
			return;
		}
		const target = this.#targetOfBinding(binding);
		if (!target || ('unit' in target && target.unit === unitIndex)) return;
		if ('unit' in target && target.unit === 0) {
			unit.uses.push({ target, how: 'call' });
			return;
		}
		if ('import' in target && target.name === '*') {
			const property =
				parent?.type === 'MemberExpression' && parent.object === node && !parent.computed
					? keyName(parent.property as Ast)
					: null;
			if (!property) {
				unit.uses.push({ target, how: 'escape' });
				return;
			}
			const resolved = { import: target.import, name: property };
			const grand = module.parentOf(parent as never) as unknown as Ast | null;
			unit.uses.push({ target: resolved, how: this.#howUsed(parent!, grand) });
			return;
		}
		if (parent?.type === 'MemberExpression' && parent.object === node) {
			const member = parent.computed
				? undefined
				: (keyName(parent.property as Ast) ?? undefined);
			unit.uses.push(member ? { target, how: 'member', member } : { target, how: 'escape' });
			return;
		}
		if (parent?.type === 'ExportSpecifier') return;
		if (
			(parent?.type === 'ClassDeclaration' || parent?.type === 'ClassExpression') &&
			parent.superClass === node
		)
			return;
		if (
			parent?.type === 'Property' &&
			parent.value === node &&
			!parent.computed &&
			keyName(parent.key as Ast) &&
			'unit' in target
		) {
			this.#members.push({
				name: keyName(parent.key as Ast)!,
				unit: target.unit,
				owner: { unit: unitIndex },
			});
			return;
		}
		unit.uses.push({ target, how: this.#howUsed(node, parent) });
	}

	#howUsed(node: Ast, parent: Ast | null): CallReachUse['how'] {
		if (parent?.type === 'CallExpression' && parent.callee === node) return 'call';
		if (parent?.type === 'NewExpression' && parent.callee === node) return 'construct';
		return 'escape';
	}
}

/** Where a reached read or write sits: the module and offset, and the chain of units from the call that reached it. */
export type CallReachSite<T> = T & {
	readonly module: string;
	readonly via: ReadonlyArray<{
		readonly module: string;
		readonly name: string;
		readonly offset: number;
	}>;
};

export type CallReachResult = {
	/** Every module the call's import graph evaluates, in the order they were reached. */
	readonly modules: ReadonlyArray<string>;
	readonly unitsReached: number;
	readonly hostReads: ReadonlyArray<
		CallReachSite<CallReachHostRead & { readonly atImport: boolean }>
	>;
	readonly moduleWrites: ReadonlyArray<CallReachSite<CallReachModuleWrite>>;
	readonly engineMath: number;
	/** Everything the walk could not follow: when any is present the reach is incomplete. */
	readonly unfollowable: ReadonlyArray<
		CallReachSite<{
			readonly reason:
				| CallReachUnfollowable['reason']
				| 'unresolved-import'
				| 'unparsed-module'
				| 'missing-export';
			readonly detail?: string;
			readonly offset: number;
		}>
	>;
};

export type CallReachGraph = {
	/** The module's facts; undefined when the module cannot be read. */
	readonly moduleReach: (moduleId: string) => ModuleCallReach | undefined;
	/** The module an import resolves to; null when it does not resolve. */
	readonly resolve: (specifier: string, importer: string) => string | null;
};

type UnitKey = `${string}\0${number}`;

/**
 * Every function a call to `exportName` of `moduleId` can run, across the module graph and into dependency code, and
 * what those functions read of the host. A method or accessor is reached by its property name once its owner exists:
 * its class was constructed, or the code that made its object ran. A computed property name reaches every method and
 * accessor whose owner exists. What cannot be followed is reported, never assumed away.
 */
export function linkCallReach(
	graph: CallReachGraph,
	moduleId: string,
	exportName: string,
): CallReachResult {
	const modules = new Map<string, ModuleCallReach | undefined>();
	const order: string[] = [];
	const reached = new Map<UnitKey, UnitKey | null>();
	const queue: UnitKey[] = [];
	const constructed = new Set<UnitKey>();
	const names = new Set<string>();
	let anyMember = false;
	let indexMember = false;
	const isIndexName = (name: string) => name !== '' && String(Number(name)) === name;
	const unfollowable: CallReachResult['unfollowable'][number][] = [];
	const resolved = new Map<string, string | null>();
	const unresolvedSeen = new Set<string>();
	const key = (module: string, unit: number): UnitKey => `${module}\0${unit}`;
	const split = (unitKey: UnitKey): [string, number] => {
		const at = unitKey.lastIndexOf('\0');
		return [unitKey.slice(0, at), Number(unitKey.slice(at + 1))];
	};
	const via = (unitKey: UnitKey | null) => {
		const chain: { module: string; name: string; offset: number }[] = [];
		for (let current = unitKey; current; current = reached.get(current) ?? null) {
			const [module, unit] = split(current);
			const facts = modules.get(module)!.units[unit]!;
			chain.unshift({ module, name: facts.name, offset: facts.offset });
			if (chain.length > 64) break;
		}
		return chain;
	};
	const load = (module: string): ModuleCallReach | undefined => {
		if (modules.has(module)) return modules.get(module);
		const facts = graph.moduleReach(module);
		modules.set(module, facts);
		order.push(module);
		for (const member of facts?.members ?? []) {
			const entry = { module, member };
			const named = byName.get(member.name) ?? [];
			if (named.length === 0) byName.set(member.name, named);
			named.push(entry);
			const owner = ownerKey(module, member);
			const owned = byOwner.get(owner) ?? [];
			if (owned.length === 0) byOwner.set(owner, owned);
			owned.push(entry);
		}
		if (!facts || facts.unparsed)
			unfollowable.push({ reason: 'unparsed-module', offset: 0, module, via: [] });
		return facts;
	};
	const importTarget = (module: string, index: number, from: UnitKey | null): string | null => {
		const facts = modules.get(module)!;
		const record = facts.imports[index]!;
		const cacheKey = `${module}\0${index}`;
		if (!resolved.has(cacheKey))
			resolved.set(cacheKey, graph.resolve(record.specifier, module));
		const target = resolved.get(cacheKey)!;
		if (target === null && !unresolvedSeen.has(cacheKey)) {
			unresolvedSeen.add(cacheKey);
			unfollowable.push({
				reason: 'unresolved-import',
				detail: record.specifier,
				offset: 0,
				module,
				via: via(from),
			});
		}
		return target;
	};
	// Methods and accessors by name and by owner, so each is entered the moment both its name is asked and its owner exists.
	type Indexed = { readonly module: string; readonly member: CallReachMember };
	const byName = new Map<string, Indexed[]>();
	const byOwner = new Map<string, Indexed[]>();
	const ownerKey = (module: string, member: CallReachMember) =>
		'class' in member.owner
			? `class\0${key(module, member.owner.class)}`
			: `unit\0${key(module, member.owner.unit)}`;
	const ownerExists = (module: string, member: CallReachMember) =>
		'class' in member.owner
			? constructed.has(key(module, member.owner.class))
			: reached.has(key(module, member.owner.unit));
	const enterMember = ({ module, member }: Indexed) => {
		if (!anyMember && !names.has(member.name) && !(indexMember && isIndexName(member.name)))
			return;
		if (!ownerExists(module, member)) return;
		enter(
			key(module, member.unit),
			'class' in member.owner
				? key(module, member.owner.class)
				: key(module, member.owner.unit),
		);
	};
	const askName = (name: string) => {
		if (names.has(name)) return;
		names.add(name);
		for (const entry of byName.get(name) ?? []) enterMember(entry);
	};
	const askAnyMember = () => {
		if (anyMember) return;
		anyMember = true;
		for (const list of byName.values()) for (const entry of list) enterMember(entry);
	};
	const askIndexMember = () => {
		if (indexMember) return;
		indexMember = true;
		for (const [name, list] of byName)
			if (isIndexName(name)) for (const entry of list) enterMember(entry);
	};
	const ownerAppeared = (owner: string) => {
		for (const entry of byOwner.get(owner) ?? []) enterMember(entry);
	};
	const enter = (unitKey: UnitKey, from: UnitKey | null) => {
		if (reached.has(unitKey)) return;
		reached.set(unitKey, from);
		queue.push(unitKey);
		ownerAppeared(`unit\0${unitKey}`);
	};
	// Importing a module runs its top level, and the top level of everything it statically imports.
	const evaluate = (module: string, from: UnitKey | null) => {
		if (reached.has(key(module, 0))) return;
		const facts = load(module);
		if (!facts || facts.unparsed) return;
		enter(key(module, 0), from);
		facts.imports.forEach((record, index) => {
			if (record.dynamic) return;
			const target = importTarget(module, index, from);
			if (target) evaluate(target, key(module, 0));
		});
	};
	const exportUnit = (
		module: string,
		name: string,
		seen = new Set<string>(),
		from: UnitKey | null = null,
	): UnitKey | null => {
		if (seen.has(`${module}\0${name}`)) return null;
		seen.add(`${module}\0${name}`);
		const facts = load(module);
		if (!facts || facts.unparsed) return null;
		const target = facts.exports[name];
		if (target) return targetUnit(module, target, seen, from);
		for (const star of facts.starExports) {
			const next = importTarget(module, star, from);
			if (!next) continue;
			evaluate(next, from);
			const found = exportUnit(next, name, seen, from);
			if (found) return found;
		}
		return null;
	};
	const targetUnit = (
		module: string,
		target: Target,
		seen = new Set<string>(),
		from: UnitKey | null = null,
	): UnitKey | null => {
		if ('unit' in target) return key(module, target.unit);
		const next = importTarget(module, target.import, from);
		if (!next) return null;
		evaluate(next, from);
		if (target.name === '*') return key(next, 0);
		const found = exportUnit(next, target.name, seen, from);
		if (!found)
			unfollowable.push({
				reason: 'missing-export',
				detail: target.name,
				offset: 0,
				module: next,
				via: via(from),
			});
		return found;
	};
	const construct = (unitKey: UnitKey, from: UnitKey) => {
		if (constructed.has(unitKey)) return;
		constructed.add(unitKey);
		enter(unitKey, from);
		ownerAppeared(`class\0${unitKey}`);
		const [module, unit] = split(unitKey);
		const facts = modules.get(module)!.units[unit]!;
		if (facts.superClass) {
			const parent = targetUnit(module, facts.superClass, new Set(), unitKey);
			if (parent) construct(parent, unitKey);
		}
	};
	evaluate(moduleId, null);
	const start = exportUnit(moduleId, exportName);
	if (!start)
		unfollowable.push({
			reason: 'missing-export',
			detail: exportName,
			offset: 0,
			module: moduleId,
			via: [],
		});
	else {
		const [module, unit] = split(start);
		if (modules.get(module)!.units[unit]!.kind === 'class') construct(start, start);
		else enter(start, null);
	}
	{
		for (let next = 0; next < queue.length; next++) {
			const current = queue[next]!;
			const [module, unit] = split(current);
			const facts = modules.get(module)!;
			const unitFacts = facts.units[unit]!;
			for (const name of unitFacts.members) askName(name);
			if (unitFacts.anyMember) askAnyMember();
			if (unitFacts.indexMember) askIndexMember();
			facts.imports.forEach((record, index) => {
				if (!record.dynamic || record.unit !== unit) return;
				const target = importTarget(module, index, current);
				if (target) evaluate(target, current);
			});
			for (const use of unitFacts.uses) {
				const target = targetUnit(module, use.target, new Set(), current);
				if (!target) continue;
				const [targetModule, targetIndex] = split(target);
				const targetFacts = modules.get(targetModule)!.units[targetIndex]!;
				if (targetFacts.kind === 'class') {
					// A static member is reached by its name, as every member is; a static initialiser runs with the class.
					if (use.how === 'member') {
						if (use.member === '(static initialiser)') enter(target, current);
						continue;
					}
					construct(target, current);
				} else enter(target, current);
			}
		}
	}

	const hostReads: CallReachResult['hostReads'][number][] = [];
	const moduleWrites: CallReachResult['moduleWrites'][number][] = [];
	let engineMath = 0;
	for (const unitKey of reached.keys()) {
		const [module, unit] = split(unitKey);
		const facts = modules.get(module)!.units[unit]!;
		engineMath += facts.engineMath;
		for (const read of facts.hostReads)
			hostReads.push({
				...read,
				atImport: facts.kind === 'module',
				module,
				via: via(unitKey),
			});
		for (const write of facts.moduleWrites)
			moduleWrites.push({ ...write, module, via: via(unitKey) });
		for (const entry of facts.unfollowable)
			unfollowable.push({ ...entry, module, via: via(unitKey) });
	}
	return {
		modules: order.filter((module) => modules.get(module)),
		unitsReached: reached.size,
		hostReads,
		moduleWrites,
		engineMath,
		unfollowable,
	};
}
