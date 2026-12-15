import { analyzeModule, testProvesGlobalDefined, type AnalyzedModule } from '../../js-ast.ts';
import {
	CLASSES,
	closureKey,
	FUNCTIONS,
	isGlobal,
	MEMBER_HOLDERS,
	childrenOf,
	globalMethodOf,
	keyName,
	parentOf,
	unwrap,
	type Ast,
	type Binding,
} from './call-reach-ast.ts';
import { hostReadKind, isEngineMathMethod } from './call-reach-host-reads.ts';
import type {
	CallReachHostRead,
	CallReachImportUse,
	CallReachMember,
	CallReachModuleRead,
	CallReachModuleWrite,
	CallReachTarget,
	CallReachUnfollowable,
	CallReachUnit,
	CallReachUse,
	CallReachLoopTrips,
	CallReachTripValue,
	CallReachWork,
	CallReachWorkSite,
	ModuleCallReach,
	PlainShape,
} from './call-reach-types.ts';
import { unfollowableCall } from './call-reach-unfollowable.ts';
import { isNumberExpression } from './number-expressions.ts';
import { HeldUsesAnalysis, type HeldValueUse } from './held-uses.ts';
import { functionOfBinding, isPrimitiveType } from './parameter-writes.ts';
import { forgetAt, holdsOnlyNumbers, plainShapeAt, plainShapeOf, useKeepsLiteral } from './plain-values.ts';
import { workerMessageFacts } from './worker-messages.ts';

const UNPARSED: ModuleCallReach = {
	units: [],
	changing: [],
	changingExports: [],
	workSites: [],
	imports: [],
	exports: {},
	starExports: [],
	members: [],
	unparsed: true,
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
		return UNPARSED;
	}
	if (module.diagnostics.some((diagnostic) => diagnostic.severity === 'error')) return UNPARSED;
	return new ModuleReader(module).read();
}

type UnitDraft = {
	readonly kind: CallReachUnit['kind'];
	readonly name: string;
	readonly offset: number;
	readonly end: number;
	readonly hostReads: CallReachHostRead[];
	engineMath: number;
	readonly uses: CallReachUse[];
	readonly members: Set<string>;
	anyMember: boolean;
	indexMember: boolean;
	readonly moduleWrites: CallReachModuleWrite[];
	readonly moduleReads: CallReachModuleRead[];
	readonly unfollowable: CallReachUnfollowable[];
	superClass?: CallReachTarget;
	readonly work: WorkDraft;
};

type WorkDraft = {
	sites: number;
	calls: number;
	readonly loops: { trips: CallReachLoopTrips | null; work: WorkDraft; callback?: number }[];
};

const newWork = (): WorkDraft => ({ sites: 0, calls: 0, loops: [] });

type ImportRecord = ModuleCallReach['imports'][number];

const TOP_LEVEL = 0;
const LOOPS = new Set([
	'ForStatement',
	'ForInStatement',
	'ForOfStatement',
	'WhileStatement',
	'DoWhileStatement',
]);
const ALLOCATIONS = new Set(['NewExpression', 'ObjectExpression', 'ArrayExpression']);
const CALLS = new Set(['CallExpression', 'NewExpression', 'TaggedTemplateExpression']);
// Array methods that run their first argument at most once per element and keep no reference to it.
const PER_ELEMENT_METHODS = new Set([
	'map',
	'forEach',
	'filter',
	'some',
	'every',
	'find',
	'findIndex',
	'findLast',
	'findLastIndex',
	'flatMap',
	'reduce',
	'reduceRight',
]);
// An allocation is counted around these: `[1] as const` with the count inside would assert on a call, not a literal.
const VALUE_WRAPPERS = new Set([
	'ParenthesizedExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSTypeAssertion',
	'TSNonNullExpression',
]);
// A glob pattern holding one of these matches files by wildcard.
const GLOB_CHARS = new Set(['*', '?', '[', ']', '{', '}', '!']);
// A computed read off one of these can reach any global.
const GLOBAL_OBJECTS = new Set(['globalThis', 'window', 'self', 'global']);

class ModuleReader {
	readonly #module: AnalyzedModule;
	readonly #units: UnitDraft[] = [];
	readonly #unitByNode = new Map<Ast, number>();
	readonly #members: CallReachMember[] = [];
	readonly #changing = new Set<string>();
	readonly #workSites: CallReachWorkSite[] = [];
	// Per unit, the loop bodies the walk is inside, innermost last.
	readonly #loopStacks = new Map<number, WorkDraft[]>();
	readonly #unitNodes: Ast[] = [];
	readonly #imports: ImportRecord[] = [];
	readonly #staticImportBySpecifier = new Map<string, number>();
	readonly #dynamicImportsByUnit = new Map<number, Map<string, number>>();
	// Module `const`s holding a literal: whether they change is decided from every use of them at once.
	readonly #plain = new Map<Binding, PlainShape | null>();
	// Module values a literal or a primitive above was computed from while the module loaded.
	readonly #fixedFrom = new Map<Binding, Set<Binding>>();
	readonly #fixedConstants = new Map<Binding, boolean>();
	readonly #returnShapes = new Map<Ast, PlainShape | undefined>();
	// Literals written out inside another by name or spread, with the shape they had then.
	readonly #embedded = new Map<Binding, Map<Binding, PlainShape>>();
	// Literals handed to imported functions, whose uses of them are judged where those functions are known.
	readonly #passes = new Map<Binding, HeldValueUse[]>();
	readonly #importUses: CallReachImportUse[] = [];
	readonly #dynamicNames: { readonly name: string; readonly binding: Binding; readonly index: number }[] = [];
	readonly #opaqueImports: number[] = [];
	readonly #heldUses = new Map<Binding, readonly HeldValueUse[]>();
	// Method calls on a literal or an import, decided once every use of the value is known.
	readonly #methodCalls: { readonly unit: number; readonly binding: Binding; readonly offset: number; readonly call: number }[] = [];
	// Functions that run only while the module loads: called only from its top level or from other such functions.
	#loadOnly = new Set<Ast>();
	// Literals some of whose uses are known harmless only from what the literal holds.
	readonly #shaped = new Set<Binding>();
	// Values a value was stored into while loading, and whether always inside them under some key.
	readonly #holders = new Map<Binding, Map<Binding, boolean>>();

	constructor(module: AnalyzedModule) {
		this.#module = module;
	}

	read(): ModuleCallReach {
		const program = this.#module.program as unknown as Ast;
		this.#unit(program, 'module', '(top level)');
		this.#registerStaticImports();
		this.#findLoadOnly();
		this.#findPlainValues();
		this.#visit(program, TOP_LEVEL, []);
		const { exports, starExports } = this.#exports();
		const flags = this.#module.moduleFlags;
		if (flags.usesExports || flags.usesModule)
			this.#units[TOP_LEVEL]!.unfollowable.push({ reason: 'commonjs-exports', offset: 0 });
		const held = new HeldUsesAnalysis(this.#module);
		this.#judgePlainValues(held);
		this.#readImportUses(held);
		this.#judgeMethodCalls();
		this.#judgeFixedFrom();
		const changingExports = this.#changingExports();
		const plainExports = this.#plainExports();
		const workerStarts = [...new Set(workerMessageFacts(this.#module).starts.map((start) => start.specifier))];
		return {
			units: this.#units.map(finishUnit),
			changing: [...this.#changing].sort(),
			changingExports,
			...(Object.keys(plainExports).length > 0 ? { plainExports } : {}),
			...this.#fixedFromFacts(),
			...this.#passFacts(held),
			...(this.#importUses.length > 0 ? { importUses: this.#importUses } : {}),
			...(this.#opaqueImports.length > 0 ? { opaqueImports: this.#opaqueImports } : {}),
			...(workerStarts.length > 0 ? { workerStarts } : {}),
			workSites: this.#workSites,
			imports: this.#imports,
			exports,
			starExports,
			members: this.#members,
		};
	}

	// In source order, so a value is known before the values computed from it.
	#findPlainValues() {
		const bindings = this.#module.bindings
			.filter((binding) => !binding.import && binding.scope.kind === 'module' && binding.declarations.length === 1)
			.toSorted((a, b) => (a.declarations[0] as unknown as Ast).start - (b.declarations[0] as unknown as Ast).start);
		for (const binding of bindings) {
			const declarator = parentOf(this.#module, binding.declarations[0] as unknown as Ast);
			const statement = declarator ? parentOf(this.#module, declarator) : null;
			if (declarator?.type !== 'VariableDeclarator' || statement?.kind !== 'const' || !declarator.init) continue;
			if ((declarator.id as Ast).type !== 'Identifier' || this.#holdsPrimitive(binding)) continue;
			const init = unwrap(declarator.init as Ast);
			if (FUNCTIONS.has(init.type) || CLASSES.has(init.type)) continue;
			const from = new Set<Binding>();
			const embedded = new Map<Binding, PlainShape>();
			const fixed = (expression: Ast) => this.#fixedPrimitive(expression, from, false);
			const spread = (argument: Ast): PlainShape | undefined => {
				if (argument.type === 'CallExpression') return this.#returnShape(argument);
				const source = argument.type === 'Identifier' ? this.#module.referenceOf(argument as never)?.binding : null;
				const known = source && !source.import ? this.#plain.get(source) : undefined;
				if (!known || typeof known !== 'object') return undefined;
				from.add(source!);
				embedded.set(source!, known);
				return known;
			};
			let shape = plainShapeOf(this.#module, declarator.init as Ast, fixed, spread);
			// Built at load by code (calls, spreads): what it holds is what that code made from the values it read.
			if (shape === undefined) {
				if (!this.#readsOf(declarator.init as Ast, binding, from, new Set())) continue;
				shape = plainShapeOf(this.#module, declarator.init as Ast, fixed, spread, true)!;
			}
			this.#plain.set(binding, shape);
			if (embedded.size > 0) this.#embedded.set(binding, embedded);
			if (from.size > 0) this.#fixedFrom.set(binding, from);
		}
	}

	// What a call of the module's own function returns, when that is one literal of primitives it is handed or computes.
	#returnShape(call: Ast): PlainShape | undefined {
		const callee = unwrap(call.callee as Ast);
		const binding = callee.type === 'Identifier' ? this.#module.referenceOf(callee as never)?.binding : null;
		const fn = binding && !binding.import ? (functionOfBinding(binding, this.#module) as Ast | null) : null;
		if (!fn) return undefined;
		if (this.#returnShapes.has(fn)) return this.#returnShapes.get(fn);
		this.#returnShapes.set(fn, undefined);
		const body = fn.body as Ast;
		let returned: Ast | null = body.type === 'BlockStatement' ? null : body;
		if (!returned) {
			const returns: Ast[] = [];
			const visit = (node: Ast) => {
				if (node !== fn && (FUNCTIONS.has(node.type) || CLASSES.has(node.type))) return;
				if (node.type === 'ReturnStatement') returns.push(node);
				for (const child of childrenOf(node)) visit(child);
			};
			visit(body);
			returned = returns.length === 1 && returns[0] === (body.body as Ast[]).at(-1) ? ((returns[0]!.argument as Ast | null) ?? null) : null;
		}
		const params = new Set(
			((fn.params as Ast[]) ?? []).flatMap((param) =>
				param.type === 'Identifier' && isPrimitiveType(param.typeAnnotation as never)
					? [this.#module.bindingOf(param as never)]
					: [],
			),
		);
		const primitive = (expression: Ast): boolean => {
			const node = unwrap(expression);
			switch (node.type) {
				case 'Literal':
					return !node.regex;
				case 'TemplateLiteral':
				case 'BinaryExpression':
				case 'UnaryExpression':
					return true;
				case 'ConditionalExpression':
					return primitive(node.consequent as Ast) && primitive(node.alternate as Ast);
				case 'LogicalExpression':
					return primitive(node.left as Ast) && primitive(node.right as Ast);
				case 'Identifier': {
					const local = this.#module.referenceOf(node as never)?.binding;
					return (local !== undefined && local !== null && params.has(local)) || this.#fixedPrimitive(node, new Set(), false);
				}
				default:
					return this.#fixedPrimitive(node, new Set(), false);
			}
		};
		const shape = returned ? plainShapeOf(this.#module, returned, primitive) : undefined;
		this.#returnShapes.set(fn, shape);
		return shape;
	}

	// The module values an expression can read, through the module's own functions it calls; false on a namespace import.
	#readsOf(node: Ast, self: Binding, from: Set<Binding>, entered: Set<Ast>): boolean {
		if (node.type === 'Identifier') {
			const binding = this.#module.referenceOf(node as never)?.binding;
			if (!binding || binding === self || (!binding.import && binding.scope.kind !== 'module')) return true;
			if (binding.import) {
				if (binding.import.typeOnly) return true;
				if (binding.import.kind === 'namespace' || binding.import.kind === 'dynamic') return false;
				from.add(binding);
				return true;
			}
			const declaration = binding.declarations[0] as unknown as Ast | undefined;
			const parent = declaration ? parentOf(this.#module, declaration) : null;
			const body =
				(functionOfBinding(binding, this.#module) as Ast | null) ??
				(parent && CLASSES.has(parent.type) && parent.id === declaration ? parent : null);
			if (!body) {
				from.add(binding);
				return true;
			}
			if (entered.has(body)) return true;
			entered.add(body);
			return this.#readsOf(body, self, from, entered);
		}
		return childrenOf(node).every((child) => this.#readsOf(child, self, from, entered));
	}

	/**
	 * Whether an expression yields a primitive that is fixed once the module loads, given the module values it reads
	 * (added to `from`) are. `coerced`: the value is consumed by an operator, so an import read there need not be one.
	 */
	#fixedPrimitive(expression: Ast, from: Set<Binding>, coerced: boolean): boolean {
		const node = unwrap(expression);
		switch (node.type) {
			case 'Literal':
				return !node.regex;
			case 'TemplateLiteral':
				return (node.expressions as Ast[]).every((inner) => this.#fixedPrimitive(inner, from, true));
			case 'UnaryExpression':
				return node.operator !== 'delete' && this.#fixedPrimitive(node.argument as Ast, from, true);
			case 'BinaryExpression':
				return (
					this.#fixedPrimitive(node.left as Ast, from, true) &&
					this.#fixedPrimitive(node.right as Ast, from, true)
				);
			case 'LogicalExpression':
				return (
					this.#fixedPrimitive(node.left as Ast, from, coerced) &&
					this.#fixedPrimitive(node.right as Ast, from, coerced)
				);
			case 'ConditionalExpression':
				return (
					this.#fixedPrimitive(node.test as Ast, from, true) &&
					this.#fixedPrimitive(node.consequent as Ast, from, coerced) &&
					this.#fixedPrimitive(node.alternate as Ast, from, coerced)
				);
			case 'CallExpression': {
				const read = globalMethodOf(this.#module, unwrap(node.callee as Ast));
				return (
					read?.global === 'Math' &&
					read.method !== 'random' &&
					(node.arguments as Ast[]).every(
						(arg) => arg.type !== 'SpreadElement' && this.#fixedPrimitive(arg, from, true),
					)
				);
			}
			case 'Identifier': {
				const binding = this.#module.referenceOf(node as never)?.binding;
				if (!binding) return ['undefined', 'NaN', 'Infinity'].includes(String(node.name));
				if (binding.import) {
					if (!coerced || binding.import.kind === 'namespace') return false;
					from.add(binding);
					return true;
				}
				if (binding.scope.kind !== 'module') return false;
				if (this.#plain.get(binding) === 0) {
					from.add(binding);
					return true;
				}
				return this.#holdsPrimitive(binding);
			}
			case 'MemberExpression': {
				if (isNumberExpression(this.#module, node)) return true;
				const path: string[] = [];
				let current: Ast = node;
				while (current.type === 'MemberExpression') {
					const property = unwrap(current.property as Ast);
					const key = !current.computed ? keyName(property) : property.type === 'Literal' ? keyName(property) : null;
					if (key === null) return false;
					path.unshift(key);
					current = unwrap(current.object as Ast);
				}
				if (current.type !== 'Identifier') return false;
				const root = this.#module.referenceOf(current as never)?.binding;
				if (!root) return false;
				if (root.import) {
					if (!coerced || root.import.kind === 'namespace') return false;
					from.add(root);
					return true;
				}
				if (root.scope.kind !== 'module' || !this.#plain.has(root)) return false;
				if (plainShapeAt(this.#plain.get(root)!, path) !== 0) return false;
				from.add(root);
				return true;
			}
			default:
				return false;
		}
	}

	// A value computed from another, or held by another, changes with it.
	#judgeFixedFrom() {
		for (let changed = true; changed; ) {
			changed = false;
			for (const [binding, from] of this.#fixedFrom)
				if (!this.#changing.has(binding.name) && [...from].some((source) => !source.import && this.#changing.has(source.name))) {
					this.#changing.add(binding.name);
					changed = true;
				}
		}
	}

	#passFacts(held: HeldUsesAnalysis): Pick<ModuleCallReach, 'plainPasses' | 'parameterUses'> {
		const plainPasses: Record<string, { shape: PlainShape | null; uses: HeldValueUse[]; shaped?: true }> = {};
		for (const [binding, uses] of this.#passes)
			if (!this.#changing.has(binding.name))
				plainPasses[binding.name] = {
					shape: this.#plain.get(binding)!,
					uses,
					...(this.#shaped.has(binding) ? { shaped: true as const } : {}),
				};
		const parameterUses: Record<string, (HeldValueUse[] | null)[]> = {};
		for (const record of this.#module.exports) {
			if (record.typeOnly || !record.name || !record.local) continue;
			const fn = functionOfBinding(record.local, this.#module);
			const uses = fn ? held.parameterUses(fn) : null;
			if (uses) parameterUses[record.name] = uses;
		}
		return {
			...(Object.keys(plainPasses).length > 0 ? { plainPasses } : {}),
			...(Object.keys(parameterUses).length > 0 ? { parameterUses } : {}),
		};
	}

	#fixedFromFacts(): Pick<ModuleCallReach, 'fixedFrom'> {
		const fixedFrom: Record<string, NonNullable<ModuleCallReach['fixedFrom']>[string]> = {};
		for (const [binding, from] of this.#fixedFrom) {
			if (this.#changing.has(binding.name)) continue;
			const holders = this.#holders.get(binding);
			const shaped = this.#shaped.has(binding) ? holders : undefined;
			fixedFrom[binding.name] = [...from].map((source) => ({
				...(holders?.has(source) ? { held: true as const } : {}),
				...(source.import
					? { import: this.#staticImport(source.import.specifier), name: source.import.name ?? 'default' }
					: { local: source.name }),
				...(shaped?.has(source) ? { shaped: true as const, ...(shaped.get(source) ? { inside: true as const } : {}) } : {}),
			}));
		}
		return Object.keys(fixedFrom).length > 0 ? { fixedFrom } : {};
	}

	// What a value holds once its module has loaded is what loading put there: writes while it loads, and storing it into
	// another module value (which then decides for both), leave it fixed. A write after load, or handing it to code that
	// may keep it, lets it change.
	#judgePlainValues(held: HeldUsesAnalysis) {
		for (const [binding, literal] of this.#plain) {
			// A literal written inside this one that its own module changed while loading leaves this one's shape unknown.
			const stale = [...(this.#embedded.get(binding) ?? [])].some(([inner, shape]) => this.#plain.get(inner) !== shape);
			const written = stale ? '?' : literal;
			const uses = held.heldUses(binding);
			this.#heldUses.set(binding, uses);
			let shape = written;
			if (!holdsOnlyNumbers(written))
				for (const use of uses)
					if (use.how === 'write' && !this.#afterLoad(use.offset) && !useKeepsLiteral(written, use))
						shape = forgetAt(shape, use.path);
			this.#plain.set(binding, shape);
			const passes: HeldValueUse[] = [];
			for (const use of uses) {
				if (useKeepsLiteral(shape, use)) {
					if (!useKeepsLiteral(null, use)) this.#shaped.add(binding);
					continue;
				}
				const later = this.#afterLoad(use.offset);
				if (use.into) passes.push(later ? use : { ...use, atLoad: true });
				else if (!later && use.how === 'write') continue;
				else if (!later && use.holder) this.#holdBy(binding, use.holder, use.inside === true);
				else this.#changing.add(binding.name);
			}
			if (passes.length > 0) this.#passes.set(binding, passes);
		}
	}

	#holdBy(binding: Binding, holder: NonNullable<HeldValueUse['holder']>, inside: boolean) {
		const source = this.#module.bindings.find((candidate) =>
			'local' in holder
				? !candidate.import && candidate.scope.kind === 'module' && candidate.name === holder.local
				: candidate.import?.specifier === holder.specifier && (candidate.import.name ?? 'default') === holder.name,
		);
		if (!source) {
			this.#changing.add(binding.name);
			return;
		}
		if (source === binding) return;
		const from = this.#fixedFrom.get(binding) ?? new Set<Binding>();
		this.#fixedFrom.set(binding, from.add(source));
		const holders = this.#holders.get(binding) ?? new Map<Binding, boolean>();
		this.#holders.set(binding, holders.set(source, (holders.get(source) ?? true) && inside));
	}

	// Inside a function that can run after the module has loaded.
	#afterLoad(offset: number): boolean {
		let inner: number | null = null;
		this.#units.forEach((unit, index) => {
			if (index === TOP_LEVEL || unit.offset > offset || offset >= unit.end) return;
			if (inner === null || unit.offset >= this.#units[inner]!.offset) inner = index;
		});
		return inner !== null && !this.#atLoad(inner);
	}

	#atLoad(unit: number): boolean {
		return unit === TOP_LEVEL || this.#loadOnly.has(this.#unitNodes[unit]!);
	}

	// A function the module does not export, every use of which calls it from the top level or from another such
	// function, or the callback of a per-element method called there.
	#findLoadOnly() {
		const exported = new Set(this.#module.exports.flatMap((record) => (record.local ? [record.local] : [])));
		const sites = new Map<Ast, Ast[]>();
		for (const binding of this.#module.bindings) {
			if (binding.import || exported.has(binding)) continue;
			const fn = functionOfBinding(binding, this.#module) as Ast | null;
			if (!fn) continue;
			const calls: Ast[] = [];
			for (const reference of binding.references) {
				if (reference.inTypePosition) continue;
				const node = reference.node as unknown as Ast;
				const call = parentOf(this.#module, node);
				if (call?.type !== 'CallExpression' || call.callee !== node) {
					calls.length = 0;
					calls.push(fn);
					break;
				}
				calls.push(call);
			}
			sites.set(fn, calls);
		}
		const visitCallbacks = (node: Ast) => {
			if (node.type === 'CallExpression') {
				const callee = unwrap(node.callee as Ast);
				const first = (node.arguments as Ast[])[0];
				if (
					callee.type === 'MemberExpression' &&
					PER_ELEMENT_METHODS.has(keyName(callee.property as Ast) ?? '') &&
					first &&
					FUNCTIONS.has(first.type)
				)
					sites.set(first, [node]);
			}
			for (const child of childrenOf(node)) visitCallbacks(child);
		};
		visitCallbacks(this.#module.program as unknown as Ast);
		const loadOnly = new Set(sites.keys());
		const enclosing = (node: Ast): Ast | null => {
			for (let current = parentOf(this.#module, node); current; current = parentOf(this.#module, current))
				if (FUNCTIONS.has(current.type) || CLASSES.has(current.type)) return current;
			return null;
		};
		for (let changed = true; changed; ) {
			changed = false;
			for (const fn of loadOnly) {
				const ok = sites.get(fn)!.every((call) => {
					if (call === fn) return false;
					const site = enclosing(call);
					return site === null || loadOnly.has(site);
				});
				if (!ok) {
					loadOnly.delete(fn);
					changed = true;
				}
			}
		}
		this.#loadOnly = loadOnly;
	}

	#readImportUses(held: HeldUsesAnalysis) {
		for (const { name, binding, index } of this.#dynamicNames)
			for (const found of held.heldUses(binding))
				this.#importUses.push({ ...found, ...(this.#afterLoad(found.offset) ? {} : { atLoad: true as const }), import: index, name });
		for (const binding of this.#module.bindings) {
			const record = binding.import;
			if (!record || record.typeOnly || record.kind === 'augmentation' || record.kind === 'dynamic') continue;
			const index = this.#staticImport(record.specifier);
			const namespace = record.kind === 'namespace';
			const uses = held.heldUses(binding);
			this.#heldUses.set(binding, uses);
			for (const found of uses) {
				const use = this.#afterLoad(found.offset) ? found : { ...found, atLoad: true as const };
				if (!namespace) {
					this.#importUses.push({ ...use, import: index, name: record.name ?? 'default' });
					continue;
				}
				const [name, ...path] = use.path;
				this.#importUses.push(
					name === undefined
						? { ...use, import: index, name: '*' }
						: { ...use, path, exact: use.exact, import: index, name },
				);
			}
		}
	}

	// A built-in that only reads (an array's `includes`, a string's `slice`) changes nothing; a function a literal holds
	// runs with no way back to it; an imported one is judged where its module's literal is known.
	#judgeMethodCalls() {
		for (const { unit, binding, offset, call } of this.#methodCalls) {
			const uses = (this.#heldUses.get(binding) ?? []).filter(
				(use) => use.offset === call && use.how !== 'escape',
			);
			if (uses.length === 0) continue;
			const own = this.#plain.has(binding);
			const kept = own && uses.every((use) => useKeepsLiteral(this.#plain.get(binding)!, use));
			if (kept) continue;
			const called = uses.find((use) => use.how === 'call');
			const record = binding.import;
			const through =
				!own && record && uses.every((use) => use.how === 'call') && called
					? { import: this.#staticImport(record.specifier), name: record.name ?? 'default', path: called.path, exact: called.exact }
					: undefined;
			this.#units[unit]!.moduleWrites.push({ name: binding.name, how: 'method-call', offset, ...(through ? { through } : {}) });
			if (own) this.#changing.add(binding.name);
		}
	}

	#plainExports(): NonNullable<ModuleCallReach['plainExports']> {
		const plain: Record<string, { local: string; shape: PlainShape | null; shaped?: true }> = {};
		for (const record of this.#module.exports) {
			if (record.typeOnly || !record.name || !record.local) continue;
			const binding = record.local;
			if (!this.#plain.has(binding) || this.#changing.has(binding.name)) continue;
			plain[record.name] = {
				local: binding.name,
				shape: this.#plain.get(binding)!,
				...(this.#shaped.has(binding) ? { shaped: true as const } : {}),
			};
		}
		return plain;
	}

	#registerStaticImports() {
		for (const record of this.#module.imports) {
			if (record.typeOnly || record.kind === 'augmentation' || record.kind === 'dynamic')
				continue;
			this.#staticImport(record.specifier);
		}
		for (const record of this.#module.exports) {
			if (record.specifier && !record.typeOnly) this.#staticImport(record.specifier);
		}
	}

	#staticImport(specifier: string): number {
		const known = this.#staticImportBySpecifier.get(specifier);
		if (known !== undefined) return known;
		const index = this.#imports.push({ specifier }) - 1;
		this.#staticImportBySpecifier.set(specifier, index);
		return index;
	}

	#dynamicImport(specifier: string, unit: number) {
		let byUnit = this.#dynamicImportsByUnit.get(unit);
		if (!byUnit) this.#dynamicImportsByUnit.set(unit, (byUnit = new Map()));
		if (byUnit.has(specifier)) return;
		byUnit.set(specifier, this.#imports.push({ specifier, dynamic: true, unit }) - 1);
	}

	#exports(): Pick<ModuleCallReach, 'exports' | 'starExports'> {
		const exports: Record<string, CallReachTarget> = {};
		const starExports: number[] = [];
		for (const record of this.#module.exports) {
			if (record.typeOnly) continue;
			if (record.kind === 'star' && record.specifier) {
				starExports.push(this.#staticImport(record.specifier));
				continue;
			}
			if (!record.name) continue;
			if ((record.kind === 'reExport' || record.kind === 'namespace') && record.specifier) {
				const name = record.kind === 'namespace' ? '*' : (record.fromName ?? record.name);
				exports[record.name] = { import: this.#staticImport(record.specifier), name };
				continue;
			}
			const target = record.local
				? this.#targetOf(record.local)
				: this.#defaultExportTarget(record);
			if (target) exports[record.name] = target;
		}
		return { exports, starExports };
	}

	#defaultExportTarget(record: AnalyzedModule['exports'][number]): CallReachTarget | null {
		if (record.name !== 'default') return null;
		const declaration = (record.node as unknown as Ast).declaration as Ast | undefined;
		if (!declaration) return { unit: TOP_LEVEL };
		const value = unwrap(declaration);
		if (FUNCTIONS.has(value.type)) return { unit: this.#unit(value, 'function', 'default') };
		if (CLASSES.has(value.type)) return { unit: this.#unit(value, 'class', 'default') };
		return { unit: TOP_LEVEL };
	}

	#unit(node: Ast, kind: CallReachUnit['kind'], name: string): number {
		const known = this.#unitByNode.get(node);
		if (known !== undefined) return known;
		const index = this.#units.push({
			kind,
			name,
			offset: node.start,
			end: node.end,
			hostReads: [],
			engineMath: 0,
			uses: [],
			members: new Set(),
			anyMember: false,
			indexMember: false,
			moduleWrites: [],
			moduleReads: [],
			unfollowable: [],
			work: newWork(),
		});
		this.#unitByNode.set(node, index - 1);
		this.#unitNodes[index - 1] = node;
		return index - 1;
	}

	#functionUnit(node: Ast): number {
		return this.#unit(node, 'function', this.#nameOf(node));
	}

	#classUnit(node: Ast): number {
		return this.#unit(node, 'class', this.#nameOf(node));
	}

	#nameOf(node: Ast): string {
		const own = keyName(node.id as Ast | null | undefined);
		if (own) return own;
		const parent = parentOf(this.#module, node);
		if (parent && MEMBER_HOLDERS.has(parent.type))
			return keyName(parent.key as Ast) ?? 'anonymous';
		if (parent?.type === 'VariableDeclarator') return keyName(parent.id as Ast) ?? 'anonymous';
		return 'anonymous';
	}

	// The unit a declared name's value is: its function, its class, or the module top level that sets it.
	#targetOf(binding: Binding): CallReachTarget | null {
		const record = binding.import;
		if (record) {
			if (record.typeOnly) return null;
			const name = record.kind === 'namespace' ? '*' : (record.name ?? 'default');
			return { import: this.#staticImport(record.specifier), name };
		}
		const declaration = binding.declarations[0] as unknown as Ast | undefined;
		const parent = declaration ? parentOf(this.#module, declaration) : null;
		if (parent && FUNCTIONS.has(parent.type) && parent.id === declaration)
			return { unit: this.#functionUnit(parent) };
		if (parent && CLASSES.has(parent.type) && parent.id === declaration)
			return { unit: this.#classUnit(parent) };
		if (parent?.type === 'VariableDeclarator' && parent.id === declaration && parent.init) {
			const init = unwrap(parent.init as Ast);
			if (FUNCTIONS.has(init.type)) return { unit: this.#functionUnit(init) };
			if (CLASSES.has(init.type)) return { unit: this.#classUnit(init) };
		}
		return binding.scope.kind === 'module' ? { unit: TOP_LEVEL } : null;
	}

	// A value that outlives a call: an imported binding, or a module variable that is not a function or class.
	#isModuleValue(binding: Binding): boolean {
		if (binding.import) return binding.import.kind !== 'namespace';
		if (binding.scope.kind !== 'module') return false;
		const target = this.#targetOf(binding);
		return !(target && 'unit' in target && target.unit !== TOP_LEVEL);
	}

	#rootBinding(node: Ast): Binding | null {
		let current = unwrap(node);
		while (current.type === 'MemberExpression') current = unwrap(current.object as Ast);
		if (current.type !== 'Identifier') return null;
		return this.#module.referenceOf(current as never)?.binding ?? null;
	}

	#visit(node: Ast, unit: number, guards: readonly string[]) {
		const parent = parentOf(this.#module, node);
		let inner = unit;
		if (FUNCTIONS.has(node.type)) inner = this.#enterFunction(node, parent, unit);
		if (CLASSES.has(node.type)) this.#enterClass(node, parent, unit);
		const loop = LOOPS.has(node.type) ? this.#enterLoop(node, inner) : null;
		this.#readWork(node, parent, inner);
		this.#read(node, parent, inner, guards);
		if (!this.#visitBranches(node, inner, guards))
			for (const child of childrenOf(node))
				this.#visit(child, this.#unitOfChild(node, child, inner), guards);
		if (loop) this.#loopStacks.get(inner)!.pop();
	}

	#workOf(unit: number): WorkDraft {
		return this.#loopStacks.get(unit)?.at(-1) ?? this.#units[unit]!.work;
	}

	#enterLoop(node: Ast, unit: number): WorkDraft {
		const loop = { trips: this.#tripsOf(node, unit), work: newWork() };
		this.#workOf(unit).loops.push(loop);
		let stack = this.#loopStacks.get(unit);
		if (!stack) this.#loopStacks.set(unit, (stack = []));
		stack.push(loop.work);
		return loop.work;
	}

	// `for (let i = from; i < to; i += step)` whose counter nothing else assigns, or `for (const x of list)`.
	#tripsOf(node: Ast, unit: number): CallReachLoopTrips | null {
		if (node.type === 'ForOfStatement') {
			const over = this.#tripValue(node.right as Ast, unit, true);
			return over ? { over } : null;
		}
		if (node.type !== 'ForStatement') return null;
		const init = node.init as Ast | null;
		const declarators = init?.type === 'VariableDeclaration' ? (init.declarations as Ast[]) : [];
		const declarator = declarators.length === 1 ? declarators[0]! : null;
		const id = declarator?.id as Ast | undefined;
		if (!declarator?.init || id?.type !== 'Identifier') return null;
		const test = node.test ? unwrap(node.test as Ast) : null;
		if (test?.type !== 'BinaryExpression') return null;
		const left = unwrap(test.left as Ast);
		const counter = left.type === 'Identifier' ? this.#module.referenceOf(left as never)?.binding : null;
		if (!counter || (counter.declarations[0] as unknown as Ast) !== id) return null;
		const operator = String(test.operator);
		if (!['<', '<=', '>', '>='].includes(operator)) return null;
		const step = this.#stepOf(node.update as Ast | null, counter, unit);
		const update = node.update as Ast | null;
		const writesElsewhere = counter.references.some(
			(reference) =>
				reference.isWrite &&
				!(update && (reference.node as unknown as Ast).start >= update.start && (reference.node as unknown as Ast).end <= update.end) &&
				(reference.node as unknown as Ast) !== id,
		);
		const from = this.#tripValue(declarator.init as Ast, unit, false);
		const to = this.#tripValue(test.right as Ast, unit, false);
		if (!step || writesElsewhere || !from || !to) return null;
		const down = operator === '>' || operator === '>=';
		if (down !== step.down) return null;
		return { from, to, step: step.by, inclusive: operator.endsWith('='), down };
	}

	#stepOf(
		update: Ast | null,
		counter: Binding,
		unit: number,
	): { by: CallReachTripValue; down: boolean } | null {
		const node = update ? unwrap(update) : null;
		if (node?.type !== 'UpdateExpression' && node?.type !== 'AssignmentExpression') return null;
		const target = unwrap((node.type === 'UpdateExpression' ? node.argument : node.left) as Ast);
		if (target?.type !== 'Identifier' || this.#module.referenceOf(target as never)?.binding !== counter) return null;
		if (node.type === 'UpdateExpression') return { by: { number: 1 }, down: node.operator === '--' };
		if (node.type !== 'AssignmentExpression' || (node.operator !== '+=' && node.operator !== '-=')) return null;
		const by = this.#tripValue(node.right as Ast, unit, false);
		return by ? { by, down: node.operator === '-=' } : null;
	}

	// A number or list length the code states: a literal, a literal table, or one of the function's own arguments.
	#tripValue(expression: Ast, unit: number, list: boolean): CallReachTripValue | null {
		const node = unwrap(expression);
		if (!list && node.type === 'Literal' && typeof node.value === 'number') return { number: node.value };
		if (!list && node.type === 'UnaryExpression' && node.operator === '-') {
			const value = unwrap(node.argument as Ast);
			if (value.type === 'Literal' && typeof value.value === 'number') return { number: -value.value };
		}
		if (list && node.type === 'ArrayExpression') {
			const elements = node.elements as (Ast | null)[];
			return elements.every((element) => element && element.type !== 'SpreadElement')
				? { number: elements.length }
				: null;
		}
		if (!list && node.type === 'MemberExpression' && !node.computed && keyName(node.property as Ast) === 'length') {
			const own = this.#ownParameter(unwrap(node.object as Ast), unit, true);
			return own && !own.rest ? { length: own.index } : null;
		}
		if (node.type !== 'Identifier') return null;
		const binding = this.#module.referenceOf(node as never)?.binding;
		if (list && binding && this.#holdsLiteralTable(binding)) {
			const declarator = parentOf(this.#module, binding.declarations[0] as unknown as Ast)!;
			return { number: ((unwrap(declarator.init as Ast).elements as unknown[]) ?? []).length };
		}
		const own = this.#ownParameter(node, unit, list);
		if (!own) return null;
		if (own.rest) return list ? { rest: own.index } : null;
		return list ? { length: own.index } : { param: own.index };
	}

	// Every use only reads it: its length, an element, or a per-element method that keeps nothing of it.
	#readOnlyList(binding: Binding): boolean {
		return binding.references.every((reference) => {
			if (reference.isWrite) return false;
			const node = reference.node as unknown as Ast;
			const parent = parentOf(this.#module, node);
			if (parent?.type === 'ForOfStatement' && parent.right === node) return true;
			if (parent?.type !== 'MemberExpression' || parent.object !== node) return false;
			const outer = parentOf(this.#module, parent);
			const name = parent.computed ? null : keyName(parent.property as Ast);
			if (outer?.type === 'CallExpression' && outer.callee === parent) return PER_ELEMENT_METHODS.has(name ?? '');
			if (outer?.type === 'AssignmentExpression' && outer.left === parent) return false;
			if (outer?.type === 'UpdateExpression' || (outer?.type === 'UnaryExpression' && outer.operator === 'delete'))
				return false;
			return true;
		});
	}

	// A parameter of the unit's own function that no code assigns: its position, and whether it gathers the rest.
	#ownParameter(node: Ast, unit: number, list: boolean): { index: number; rest: boolean } | null {
		if (node.type !== 'Identifier' || unit === TOP_LEVEL) return null;
		const binding = this.#module.referenceOf(node as never)?.binding;
		const fn = this.#unitNodes[unit];
		if (!binding || !fn || !FUNCTIONS.has(fn.type)) return null;
		if (list ? !this.#readOnlyList(binding) : binding.references.some((reference) => reference.isWrite))
			return null;
		const declaration = binding.declarations[0] as unknown as Ast | undefined;
		const params = (fn.params as Ast[]) ?? [];
		for (const [index, param] of params.entries()) {
			if (param === declaration) return { index, rest: false };
			if (param.type === 'RestElement' && param.argument === declaration) return { index, rest: true };
		}
		return null;
	}

	// Instance field initialisers run as part of constructing their class.
	#unitOfChild(node: Ast, child: Ast, unit: number): number {
		if (node.type !== 'PropertyDefinition' || node.static || child !== node.value) return unit;
		const classNode = parentOf(this.#module, parentOf(this.#module, node)!);
		return classNode && CLASSES.has(classNode.type) ? this.#classUnit(classNode) : unit;
	}

	#visitBranches(node: Ast, unit: number, guards: readonly string[]): boolean {
		if (node.type === 'IfStatement' || node.type === 'ConditionalExpression') {
			const test = node.test as Ast;
			this.#visit(test, unit, guards);
			this.#visit(node.consequent as Ast, unit, this.#guardsAfter(test, true, guards));
			if (node.alternate)
				this.#visit(node.alternate as Ast, unit, this.#guardsAfter(test, false, guards));
			return true;
		}
		if (node.type === 'LogicalExpression' && node.operator !== '??') {
			const test = node.left as Ast;
			this.#visit(test, unit, guards);
			this.#visit(
				node.right as Ast,
				unit,
				this.#guardsAfter(test, node.operator === '&&', guards),
			);
			return true;
		}
		return false;
	}

	// The globals a branch may assume exist, once `test` came out `outcome`.
	#guardsAfter(test: Ast, outcome: boolean, guards: readonly string[]): readonly string[] {
		const proven = testedGlobals(test).filter((name) =>
			testProvesGlobalDefined(this.#module, test as never, name, outcome),
		);
		return proven.length === 0 ? guards : [...guards, ...proven];
	}

	#enterFunction(node: Ast, parent: Ast | null, outer: number): number {
		const unit = this.#functionUnit(node);
		if (parent && MEMBER_HOLDERS.has(parent.type)) {
			this.#registerMethod(parent, unit, outer);
			return unit;
		}
		const assignedTo =
			parent?.type === 'AssignmentExpression' && parent.right === node
				? (parent.left as Ast)
				: null;
		if (
			assignedTo?.type === 'MemberExpression' &&
			!assignedTo.computed &&
			keyName(assignedTo.property as Ast)
		) {
			this.#members.push({
				name: keyName(assignedTo.property as Ast)!,
				unit,
				owner: { unit: outer },
			});
			return unit;
		}
		const declared =
			node.type === 'FunctionDeclaration' ||
			(parent?.type === 'VariableDeclarator' && parent.init === node);
		if (declared) return unit;
		const perElement = this.#perElementTrips(node, parent, outer);
		if (perElement) {
			this.#workOf(outer).loops.push({ trips: { over: perElement }, work: newWork(), callback: unit });
			this.#units[outer]!.uses.push({ target: { unit }, how: 'escape', perElement: true });
			return unit;
		}
		const returned =
			parent?.type === 'ReturnStatement' ||
			(parent?.type === 'ArrowFunctionExpression' && parent.body === node);
		this.#units[outer]!.uses.push(
			returned ? { target: { unit }, how: 'escape', returned: true } : { target: { unit }, how: 'escape' },
		);
		return unit;
	}

	// `list.map((x) => ...)` over a list argument: the built-in runs the callback once per element of a real array.
	#perElementTrips(node: Ast, parent: Ast | null, outer: number): CallReachTripValue | null {
		if (parent?.type !== 'CallExpression' || (parent.arguments as Ast[])[0] !== node) return null;
		const callee = unwrap(parent.callee as Ast);
		if (callee.type !== 'MemberExpression' || callee.computed) return null;
		if (!PER_ELEMENT_METHODS.has(keyName(callee.property as Ast) ?? '')) return null;
		const own = this.#ownParameter(unwrap(callee.object as Ast), outer, true);
		if (!own) return null;
		return own.rest ? { rest: own.index } : { length: own.index };
	}

	// A method, accessor or property function, reached by its name; one under a computed name is assumed to run.
	#registerMethod(holder: Ast, unit: number, outer: number) {
		const name = holder.computed ? null : keyName(holder.key as Ast);
		if (!name) {
			this.#units[outer]!.uses.push({ target: { unit }, how: 'escape' });
			return;
		}
		const classNode =
			holder.type === 'Property'
				? null
				: parentOf(this.#module, parentOf(this.#module, holder)!);
		const owner =
			classNode && CLASSES.has(classNode.type) && !holder.static
				? { class: this.#classUnit(classNode) }
				: { unit: outer };
		const accessor = holder.kind === 'get' || holder.kind === 'set';
		this.#members.push(
			accessor ? { name, unit, owner, accessor: true } : { name, unit, owner },
		);
	}

	#enterClass(node: Ast, parent: Ast | null, outer: number) {
		const unit = this.#classUnit(node);
		for (const element of (node.body as Ast).body as Ast[]) {
			if (element.type === 'MethodDefinition' && element.kind === 'constructor')
				this.#units[unit]!.uses.push({
					target: { unit: this.#unit(element.value as Ast, 'function', 'constructor') },
					how: 'call',
				});
			if (
				element.type === 'StaticBlock' ||
				(element.type === 'PropertyDefinition' && element.static)
			)
				this.#units[outer]!.uses.push({
					target: { unit },
					how: 'member',
					member: '(static initialiser)',
				});
		}
		if (node.superClass) this.#readSuperClass(node.superClass as Ast, unit);
		const declared =
			node.type === 'ClassDeclaration' ||
			(parent?.type === 'VariableDeclarator' && parent.init === node);
		if (!declared) this.#units[outer]!.uses.push({ target: { unit }, how: 'escape' });
	}

	#readSuperClass(expression: Ast, unit: number) {
		const superClass = unwrap(expression);
		const binding =
			superClass.type === 'Identifier'
				? this.#module.referenceOf(superClass as never)?.binding
				: null;
		const target = binding ? this.#targetOf(binding) : null;
		if (target) this.#units[unit]!.superClass = target;
		else
			this.#units[unit]!.unfollowable.push({
				reason: 'reflection',
				offset: superClass.start,
			});
	}

	#readWork(node: Ast, parent: Ast | null, unit: number) {
		const work = this.#workOf(unit);
		const count = this.#workSites.length;
		this.#readWorkSite(node, parent);
		work.sites += this.#workSites.length - count;
		if (CALLS.has(node.type)) work.calls++;
	}

	#readWorkSite(node: Ast, parent: Ast | null) {
		if (FUNCTIONS.has(node.type)) {
			const body = node.body as Ast | null;
			if (!body) return;
			if (body.type !== 'BlockStatement') {
				this.#workSites.push({ start: body.start, end: body.end });
				return;
			}
			const directives = (body.body as Ast[]).filter((statement) => statement.directive);
			this.#workSites.push({ at: directives.at(-1)?.end ?? body.start + 1 });
		} else if (LOOPS.has(node.type)) {
			const body = node.body as Ast;
			if (body.type === 'BlockStatement') this.#workSites.push({ at: body.start + 1 });
			else this.#workSites.push({ start: body.start, end: body.end, statement: true });
		} else if (ALLOCATIONS.has(node.type)) {
			let outer = node;
			let around = parent;
			while (around && VALUE_WRAPPERS.has(around.type) && around.expression === outer) {
				outer = around;
				around = parentOf(this.#module, around);
			}
			// `new new X()` would construct the counter's call instead.
			if (around?.type === 'NewExpression' && around.callee === outer) return;
			this.#workSites.push({ start: outer.start, end: outer.end });
		}
	}

	#read(node: Ast, parent: Ast | null, unit: number, guards: readonly string[]) {
		const facts = this.#units[unit]!;
		switch (node.type) {
			case 'MetaProperty':
				if ((node.meta as Ast).name === 'import') {
					facts.unfollowable.push({ reason: 'import-meta', offset: node.start });
					if (parent?.type === 'MemberExpression' && parent.object === node && !parent.computed && (keyName(parent.property as Ast) ?? '').startsWith('glob'))
						this.#readGlob(parent, unit);
				}
				return;
			case 'WithStatement':
				facts.unfollowable.push({ reason: 'with', offset: node.start });
				return;
			case 'ImportExpression':
				return this.#readDynamicImport(node, unit);
			case 'BinaryExpression':
				if (node.operator === '**') facts.engineMath++;
				return;
			case 'AssignmentExpression':
				if (node.operator === '**=') facts.engineMath++;
				return this.#readPropertyWrite(node.left as Ast, unit);
			case 'UpdateExpression':
				return this.#readPropertyWrite(node.argument as Ast, unit);
			case 'UnaryExpression':
				if (node.operator === 'delete') this.#readPropertyWrite(node.argument as Ast, unit);
				return;
			case 'Super':
				if (
					parent?.type === 'MemberExpression' &&
					!parent.computed &&
					keyName(parent.property as Ast)
				)
					facts.members.add(keyName(parent.property as Ast)!);
				return;
			case 'MemberExpression':
				return this.#readMember(node, parent, unit);
			case 'Identifier':
				return this.#readName(node, parent, unit, guards);
			case 'CallExpression':
			case 'NewExpression':
				return this.#readCall(node, unit);
		}
	}

	#readDynamicImport(node: Ast, unit: number) {
		const source = unwrap(node.source as Ast);
		const quasis =
			source.type === 'TemplateLiteral' && (source.expressions as unknown[]).length === 0
				? (source.quasis as Ast[])
				: null;
		const specifier =
			source.type === 'Literal' && typeof source.value === 'string'
				? source.value
				: quasis
					? String((quasis[0]!.value as { cooked: string }).cooked)
					: null;
		if (specifier === null) {
			this.#opaqueImports.push(node.start);
			this.#units[unit]!.unfollowable.push({ reason: 'dynamic-import', offset: node.start });
			return;
		}
		this.#dynamicImport(specifier, unit);
		const index = this.#dynamicImportsByUnit.get(unit)!.get(specifier)!;
		// `const { a } = await import(...)` takes only `a`; otherwise the namespace object goes wherever the promise goes.
		const taken = this.#destructuredNames(node);
		if (taken) this.#dynamicNames.push(...taken.map((name) => ({ ...name, index })));
		else this.#importUses.push({ how: 'escape', path: [], exact: true, offset: node.start, import: index, name: '*' });
	}

	#destructuredNames(node: Ast): { readonly name: string; readonly binding: Binding }[] | null {
		let top = node;
		let parent = parentOf(this.#module, top);
		while (parent && (VALUE_WRAPPERS.has(parent.type) || parent.type === 'AwaitExpression')) {
			top = parent;
			parent = parentOf(this.#module, top);
		}
		const pattern = parent?.type === 'VariableDeclarator' && parent.init === top ? (parent.id as Ast) : null;
		if (pattern?.type !== 'ObjectPattern') return null;
		const names: { name: string; binding: Binding }[] = [];
		for (const property of pattern.properties as Ast[]) {
			const value = property.type === 'Property' && !property.computed ? (property.value as Ast) : null;
			const name = value ? keyName(property.key as Ast) : null;
			const binding = value?.type === 'Identifier' ? this.#module.bindingOf(value as never) : null;
			if (!name || !binding) return null;
			names.push({ name, binding });
		}
		return names;
	}

	// `import.meta.glob('./a.ts')`: literal paths with no wildcard name their modules, whose namespaces it hands out; a
	// raw or URL query imports no module. Anything else may reach any module.
	#readGlob(member: Ast, unit: number) {
		const call = parentOf(this.#module, member);
		const [first, options] = (call?.type === 'CallExpression' && call.callee === member ? call.arguments : []) as Ast[];
		const listed = first ? unwrap(first) : null;
		const patterns = (listed?.type === 'ArrayExpression' ? (listed.elements as Ast[]) : listed ? [listed] : []).map(
			(element) => (element?.type === 'Literal' && typeof element.value === 'string' ? element.value : null),
		);
		if (patterns.length === 0 || patterns.some((pattern) => pattern === null || [...pattern].some((char) => GLOB_CHARS.has(char)))) {
			this.#opaqueImports.push(member.start);
			return;
		}
		const option = (name: string) => {
			const object = options ? unwrap(options) : null;
			const found = object?.type === 'ObjectExpression'
				? (object.properties as Ast[]).find((property) => property.type === 'Property' && keyName(property.key as Ast) === name)
				: undefined;
			const value = found ? unwrap(found.value as Ast) : null;
			return value?.type === 'Literal' ? value.value : found ? undefined : null;
		};
		const query = option('query');
		if (query === '?raw' || query === '?url' || option('as') === 'raw' || option('as') === 'url') return;
		for (const pattern of patterns as string[]) {
			this.#dynamicImport(pattern, unit);
			const index = this.#dynamicImportsByUnit.get(unit)!.get(pattern)!;
			this.#importUses.push({ how: 'escape', path: [], exact: true, offset: member.start, import: index, name: '*' });
		}
	}

	#readCall(node: Ast, unit: number) {
		const facts = this.#units[unit]!;
		if (node.type === 'CallExpression' && isGlobal(this.#module, unwrap(node.callee as Ast), 'require'))
			this.#opaqueImports.push(node.start);
		const reason = unfollowableCall(this.#module, node);
		if (reason) facts.unfollowable.push({ reason, offset: node.start });
		const method = globalMethodOf(this.#module, unwrap(node.callee as Ast));
		if (method?.global === 'Math' && isEngineMathMethod(method.method)) facts.engineMath++;
	}

	#readMember(node: Ast, parent: Ast | null, unit: number) {
		const object = unwrap(node.object as Ast);
		if (
			object.type === 'Identifier' &&
			this.#module.referenceOf(object as never)?.binding === null
		) {
			if (
				GLOBAL_OBJECTS.has(String(object.name)) &&
				node.computed &&
				unwrap(node.property as Ast).type !== 'Literal'
			)
				this.#units[unit]!.unfollowable.push({ reason: 'reflection', offset: node.start });
			return;
		}
		const facts = this.#units[unit]!;
		this.#readMemberName(node, facts);
		const called = parent?.type === 'CallExpression' && parent.callee === node;
		if (!called || this.#atLoad(unit)) return;
		const root = this.#rootBinding(object);
		if (root) this.#closureWrite(root, unit, 'method-call', node.start);
		if (root && this.#isModuleValue(root)) {
			if (this.#plain.has(root) || root.import) {
				this.#methodCalls.push({ unit, binding: root, offset: node.start, call: parent!.start });
				return;
			}
			facts.moduleWrites.push({ name: root.name, how: 'method-call', offset: node.start });
			this.#changes(root);
		}
	}

	#readMemberName(node: Ast, facts: UnitDraft) {
		if (!node.computed) {
			const name = keyName(node.property as Ast);
			if (name) facts.members.add(name);
			return;
		}
		const key = unwrap(node.property as Ast);
		if (key.type === 'Literal') facts.members.add(String(key.value));
		else if (isNumberExpression(this.#module, key)) facts.indexMember = true;
		else facts.anyMember = true;
	}

	#readPropertyWrite(target: Ast, unit: number) {
		const node = unwrap(target);
		if (node.type !== 'MemberExpression' || this.#atLoad(unit)) return;
		const root = this.#rootBinding(node);
		if (root) this.#closureWrite(root, unit, 'property', node.start);
		if (root && !this.#isModuleValue(root)) this.#changes(root);
		if (root && this.#isModuleValue(root)) {
			this.#units[unit]!.moduleWrites.push({
				name: root.name,
				how: 'property',
				offset: node.start,
			});
			this.#changes(root);
		}
	}

	#readName(node: Ast, parent: Ast | null, unit: number, guards: readonly string[]) {
		const reference = this.#module.referenceOf(node as never);
		if (!reference || reference.inTypePosition) return;
		if (reference.binding === null) return this.#readGlobal(node, parent, unit, guards);
		if (reference.isWrite) {
			if (!this.#atLoad(unit) && reference.binding.scope.kind === 'module') {
				this.#units[unit]!.moduleWrites.push({
					name: reference.binding.name,
					how: 'assign',
					offset: node.start,
				});
				this.#changes(reference.binding);
			}
			this.#closureWrite(reference.binding, unit, 'assign', node.start);
			return;
		}
		this.#readModuleValue(node, parent, unit, reference.binding);
		const target = this.#targetOf(reference.binding);
		if (!target || ('unit' in target && target.unit === unit)) return;
		this.#readUse(node, parent, unit, target);
	}

	// A read of one of this module's own values: what a call that reads it sees depends on when it runs, if anything
	// changes the value after the module loads. Handing an object on (an argument, an alias, a return) lets other code
	// change it.
	#readModuleValue(node: Ast, parent: Ast | null, unit: number, binding: Binding) {
		const closure = this.#closureDeclaration(binding, unit);
		if (closure !== null) {
			this.#units[unit]!.moduleReads.push({ name: binding.name, offset: node.start, closure });
			if (!this.#holdsPrimitive(binding) && !this.#readAsPlainValue(node, binding))
				this.#changing.add(closureKey(binding.name, closure));
			return;
		}
		if (binding.import || binding.scope.kind !== 'module') return;
		const value = this.#isModuleValue(binding);
		const staticMember = parent?.type === 'MemberExpression' && parent.object === node;
		if (!value && !staticMember) return;
		if (!this.#atLoad(unit)) this.#units[unit]!.moduleReads.push({ name: binding.name, offset: node.start });
		if (value && !this.#plain.has(binding) && !this.#holdsPrimitive(binding) && !this.#readAsPlainValue(node, binding))
			this.#changes(binding);
	}

	// `table.rows[i].x < 3`: a member chain off the value, consumed where no object can be kept or changed.
	#readAsPlainValue(node: Ast, binding: Binding): boolean {
		const parentOfNode = parentOf(this.#module, node);
		// Iterating or spreading a table of literals hands out only primitives.
		if (
			this.#holdsLiteralTable(binding) &&
			((parentOfNode?.type === 'ForOfStatement' && parentOfNode.right === node) ||
				(parentOfNode?.type === 'SpreadElement' &&
					parentOf(this.#module, parentOfNode)?.type === 'ArrayExpression'))
		)
			return true;
		let current = node;
		let parent = parentOf(this.#module, current);
		while (parent?.type === 'MemberExpression' && parent.object === current) {
			current = parent;
			parent = parentOf(this.#module, current);
		}
		if (!parent) return false;
		if (parent.type === 'CallExpression' && parent.callee === current) return current === node;
		switch (parent.type) {
			case 'BinaryExpression':
			case 'TemplateLiteral':
				return true;
			case 'UnaryExpression':
				return parent.operator !== 'delete';
			case 'MemberExpression':
				return parent.property === current && Boolean(parent.computed);
			case 'ConditionalExpression':
			case 'IfStatement':
			case 'WhileStatement':
			case 'DoWhileStatement':
			case 'ForStatement':
				return parent.test === current;
			case 'SwitchStatement':
				return parent.discriminant === current;
			default:
				return false;
		}
	}

	// A `const` whose value is a literal can never change, wherever it is handed.
	#holdsPrimitive(binding: Binding): boolean {
		const declaration = binding.declarations[0] as unknown as Ast | undefined;
		const declarator = declaration ? parentOf(this.#module, declaration) : null;
		const statement = declarator ? parentOf(this.#module, declarator) : null;
		if (declarator?.type !== 'VariableDeclarator' || statement?.kind !== 'const') return false;
		const init = declarator.init ? unwrap(declarator.init as Ast) : null;
		if (!init) return false;
		if (init.type === 'Literal') return !init.regex;
		if (binding.scope.kind === 'module') {
			// Read from other module values, it is fixed only while they are: see `#fixedPrimitive`.
			const known = this.#fixedConstants.get(binding);
			if (known !== undefined) return known;
			this.#fixedConstants.set(binding, false);
			const from = new Set<Binding>();
			const fixed = this.#fixedPrimitive(init, from, false) && from.size === 0;
			this.#fixedConstants.set(binding, fixed);
			return fixed;
		}
		if (isNumberExpression(this.#module, init)) return true;
		if (init.type === 'TemplateLiteral') return (init.expressions as unknown[]).length === 0;
		return init.type === 'UnaryExpression' && unwrap(init.argument as Ast).type === 'Literal';
	}

	// A `const` array whose every element is a literal.
	#holdsLiteralTable(binding: Binding): boolean {
		const declaration = binding.declarations[0] as unknown as Ast | undefined;
		const declarator = declaration ? parentOf(this.#module, declaration) : null;
		const statement = declarator ? parentOf(this.#module, declarator) : null;
		if (declarator?.type !== 'VariableDeclarator' || statement?.kind !== 'const') return false;
		const init = declarator.init ? unwrap(declarator.init as Ast) : null;
		if (init?.type !== 'ArrayExpression') return false;
		return (init.elements as (Ast | null)[]).every((element) => {
			const value = element ? unwrap(element) : null;
			return (
				value !== null &&
				(value.type === 'Literal' ||
					(value.type === 'UnaryExpression' && unwrap(value.argument as Ast).type === 'Literal'))
			);
		});
	}

	// A value a function keeps between its calls: declared in a function around it (`const next = (() => { let n = 0;
	// return () => ++n; })()`), not a function or class. Where it is declared, or null.
	#closureDeclaration(binding: Binding, unit: number): number | null {
		if (unit === TOP_LEVEL || binding.import || binding.scope.kind === 'module') return null;
		const declaration = binding.declarations[0] as unknown as Ast | undefined;
		if (!declaration) return null;
		const own = this.#units[unit]!;
		if (declaration.start >= own.offset && declaration.start < own.end) return null;
		const parent = parentOf(this.#module, declaration);
		if (parent && (FUNCTIONS.has(parent.type) || CLASSES.has(parent.type)) && parent.id === declaration)
			return null;
		if (parent?.type === 'VariableDeclarator' && parent.init) {
			const init = unwrap(parent.init as Ast);
			if (FUNCTIONS.has(init.type) || CLASSES.has(init.type)) return null;
		}
		return declaration.start;
	}

	#closureWrite(binding: Binding, unit: number, how: CallReachModuleWrite['how'], offset: number) {
		const closure = this.#closureDeclaration(binding, unit);
		if (closure === null) return;
		this.#units[unit]!.moduleWrites.push({ name: binding.name, how, offset, closure });
		this.#changing.add(closureKey(binding.name, closure));
	}

	#changes(binding: Binding) {
		if (!binding.import && binding.scope.kind === 'module') this.#changing.add(binding.name);
	}

	// Importers can change an exported object too: only a literal's importers are judged, across the whole app.
	#changingExports(): string[] {
		const names: string[] = [];
		for (const record of this.#module.exports) {
			if (record.typeOnly || !record.name || !record.local) continue;
			const binding = record.local;
			const changes =
				this.#changing.has(binding.name) ||
				(this.#isModuleValue(binding) && !this.#holdsPrimitive(binding) && !this.#plain.has(binding));
			if (changes) {
				this.#changes(binding);
				names.push(record.name);
			}
		}
		return names.sort();
	}

	#readGlobal(node: Ast, parent: Ast | null, unit: number, guards: readonly string[]) {
		if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof') return;
		const name = String(node.name);
		const property = memberPropertyOf(node, parent);
		const kind = hostReadKind(name, property, isCalledGlobal(node, parent));
		if (!kind) return;
		const onlyWhere =
			guards.find((guard) => guard === name || guard === property) ?? guards.at(-1);
		const read: CallReachHostRead = {
			kind,
			name: property ? `${name}.${property}` : name,
			offset: node.start,
		};
		this.#units[unit]!.hostReads.push(onlyWhere ? { ...read, onlyWhere } : read);
	}

	#readUse(node: Ast, parent: Ast | null, unit: number, target: CallReachTarget) {
		const uses = this.#units[unit]!.uses;
		if ('unit' in target && target.unit === TOP_LEVEL) {
			uses.push({ target, how: 'call' });
			return;
		}
		if ('import' in target && target.name === '*') {
			const property = memberPropertyOf(node, parent);
			if (!property) uses.push({ target, how: 'escape' });
			else
				uses.push({
					target: { import: target.import, name: property },
					how: howUsed(parent!, parentOf(this.#module, parent!)),
				});
			return;
		}
		if (parent?.type === 'MemberExpression' && parent.object === node) {
			const member = parent.computed ? null : keyName(parent.property as Ast);
			uses.push(member ? { target, how: 'member', member } : { target, how: 'escape' });
			return;
		}
		if (parent?.type === 'ExportSpecifier') return;
		if (parent && CLASSES.has(parent.type) && parent.superClass === node) return;
		const key =
			parent?.type === 'Property' && parent.value === node && !parent.computed
				? keyName(parent.key as Ast)
				: null;
		if (key && 'unit' in target) {
			this.#members.push({ name: key, unit: target.unit, owner: { unit } });
			return;
		}
		uses.push({ target, how: howUsed(node, parent) });
	}
}

function finishUnit(unit: UnitDraft): CallReachUnit {
	return {
		kind: unit.kind,
		name: unit.name,
		offset: unit.offset,
		end: unit.end,
		hostReads: unit.hostReads,
		engineMath: unit.engineMath,
		uses: unit.uses,
		members: [...unit.members].sort(),
		...(unit.anyMember ? { anyMember: true as const } : {}),
		...(unit.indexMember && !unit.anyMember ? { indexMember: true as const } : {}),
		moduleWrites: unit.moduleWrites,
		moduleReads: unit.moduleReads,
		unfollowable: unit.unfollowable,
		...(unit.superClass ? { superClass: unit.superClass } : {}),
		work: finishWork(unit.work),
	};
}

function finishWork(work: WorkDraft): CallReachWork {
	return {
		sites: work.sites,
		calls: work.calls,
		...(work.loops.length > 0
			? {
					loops: work.loops.map((loop) => ({
						trips: loop.trips,
						work: finishWork(loop.work),
						...(loop.callback === undefined ? {} : { callback: loop.callback }),
					})),
				}
			: {}),
	};
}

function memberPropertyOf(node: Ast, parent: Ast | null): string | null {
	if (parent?.type !== 'MemberExpression' || parent.object !== node || parent.computed)
		return null;
	return keyName(parent.property as Ast);
}

function isCalledGlobal(node: Ast, parent: Ast | null): boolean {
	if (parent?.type === 'CallExpression') return parent.callee === node;
	return (
		parent?.type === 'NewExpression' &&
		parent.callee === node &&
		(parent.arguments as unknown[]).length === 0
	);
}

function howUsed(node: Ast, parent: Ast | null): CallReachUse['how'] {
	if (parent?.type === 'CallExpression' && parent.callee === node) return 'call';
	if (parent?.type === 'NewExpression' && parent.callee === node) return 'construct';
	return 'escape';
}

function testedGlobals(test: Ast): string[] {
	const names: string[] = [];
	const collect = (node: Ast) => {
		if (node.type === 'UnaryExpression' && node.operator === 'typeof') {
			const argument = unwrap(node.argument as Ast);
			if (argument.type === 'Identifier') names.push(String(argument.name));
			else if (argument.type === 'MemberExpression' && keyName(argument.property as Ast))
				names.push(keyName(argument.property as Ast)!);
		}
		if (
			node.type === 'BinaryExpression' &&
			node.operator === 'in' &&
			(node.left as Ast).type === 'Literal'
		)
			names.push(String((node.left as Ast).value));
		for (const child of childrenOf(node)) collect(child);
	};
	collect(test);
	return names;
}
