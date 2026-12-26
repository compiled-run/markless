import {
	walk,
	type Binding,
	type CallExpression,
	type Class,
	type Expression,
	type Identifier,
	type ImportExpression,
	type MemberExpression,
	type NewExpression,
	type Node,
	type NodeOfType,
} from '@markless/yuku/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import { isFunctionNode, type FunctionNode } from '../../ast/nodes.ts';
import { analyzeModule, testProvesGlobalDefined, type AnalyzedModule } from '../../js-ast.ts';
import { childrenOf, closureKey, globalMethodOf, keyName } from './call-reach-ast.ts';
import { hostReadKind, isEngineMathMethod } from './call-reach-host-reads.ts';
import type {
	CallReachHostRead,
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
} from './call-reach-types.ts';
import { unfollowableCall } from './call-reach-unfollowable.ts';
import { takenBranch } from './client-env.ts';
import { isNumberExpression } from './number-expressions.ts';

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
	return callReachOfModule(module);
}

/** The same facts, from an analysis the caller already holds. */
export function callReachOfModule(module: AnalyzedModule): ModuleCallReach {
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
	readonly calledValues: Set<string>;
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
const LOOPS = [
	'ForStatement',
	'ForInStatement',
	'ForOfStatement',
	'WhileStatement',
	'DoWhileStatement',
] as const;
type Loop = NodeOfType<(typeof LOOPS)[number]>;
const MEMBER_HOLDERS = ['MethodDefinition', 'Property', 'PropertyDefinition'] as const;
type MemberHolder = NodeOfType<(typeof MEMBER_HOLDERS)[number]>;
const ALLOCATIONS = ['NewExpression', 'ObjectExpression', 'ArrayExpression'] as const;
const CALLS = ['CallExpression', 'NewExpression', 'TaggedTemplateExpression'] as const;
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
// A computed read off one of these can reach any global.
const GLOBAL_OBJECTS = new Set(['globalThis', 'window', 'self', 'global']);

class ModuleReader {
	readonly #module: AnalyzedModule;
	readonly #units: UnitDraft[] = [];
	readonly #unitByNode = new Map<Node, number>();
	readonly #members: CallReachMember[] = [];
	readonly #changing = new Set<string>();
	readonly #workSites: CallReachWorkSite[] = [];
	// Per unit, the loop bodies the walk is inside, innermost last.
	readonly #loopStacks = new Map<number, WorkDraft[]>();
	readonly #unitNodes: Node[] = [];
	readonly #imports: ImportRecord[] = [];
	readonly #staticImportBySpecifier = new Map<string, number>();
	readonly #dynamicImportsByUnit = new Map<number, Map<string, number>>();

	constructor(module: AnalyzedModule) {
		this.#module = module;
	}

	read(): ModuleCallReach {
		const program = this.#module.program;
		this.#unit(program, 'module', '(top level)');
		this.#registerStaticImports();
		this.#visit(program, TOP_LEVEL, []);
		const { exports, starExports } = this.#exports();
		const flags = this.#module.moduleFlags;
		if (flags.usesExports || flags.usesModule)
			this.#units[TOP_LEVEL]!.unfollowable.push({ reason: 'commonjs-exports', offset: 0 });
		const changingExports = this.#changingExports();
		return {
			units: this.#units.map(finishUnit),
			changing: [...this.#changing].sort(),
			changingExports,
			workSites: this.#workSites,
			imports: this.#imports,
			exports,
			starExports,
			members: this.#members,
		};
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
		if (record.node.type !== 'ExportDefaultDeclaration') return { unit: TOP_LEVEL };
		const value = unwrap(record.node.declaration);
		if (isFunctionNode(value)) return { unit: this.#unit(value, 'function', 'default') };
		if (is.Class(value)) return { unit: this.#unit(value, 'class', 'default') };
		return { unit: TOP_LEVEL };
	}

	#unit(node: Node, kind: CallReachUnit['kind'], name: string): number {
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
			calledValues: new Set(),
			work: newWork(),
		});
		this.#unitByNode.set(node, index - 1);
		this.#unitNodes[index - 1] = node;
		return index - 1;
	}

	#functionUnit(node: FunctionNode): number {
		return this.#unit(node, 'function', this.#nameOf(node));
	}

	#classUnit(node: Class): number {
		return this.#unit(node, 'class', this.#nameOf(node));
	}

	#nameOf(node: FunctionNode | Class): string {
		const own = node.type === 'ArrowFunctionExpression' ? null : node.id;
		if (own) return own.name;
		const parent = this.#module.parentOf(node);
		const holder = is.oneOf(parent, MEMBER_HOLDERS)
			? parent.key
			: parent?.type === 'VariableDeclarator'
				? parent.id
				: null;
		return keyName(holder) ?? 'anonymous';
	}

	// The function or class a name declares, or is declared as.
	#codeNamed(binding: Binding): FunctionNode | Class | null {
		const [declaration] = binding.declarations;
		const parent = declaration ? this.#module.parentOf(declaration) : null;
		const code = parent?.type === 'VariableDeclarator' ? unwrap(parent.init) : parent;
		if (!isFunctionNode(code) && !is.Class(code)) return null;
		return code !== parent || code.id === declaration ? code : null;
	}

	// The value of a `const` that names all of it.
	#constValue(binding: Binding): Expression | null {
		const [declaration] = binding.declarations;
		const declarator = declaration ? this.#module.parentOf(declaration) : null;
		if (declarator?.type !== 'VariableDeclarator') return null;
		const statement = this.#module.parentOf(declarator);
		return statement?.type === 'VariableDeclaration' && statement.kind === 'const'
			? unwrap(declarator.init)
			: null;
	}

	// The unit a declared name's value is: its function, its class, or the module top level that sets it.
	#targetOf(binding: Binding): CallReachTarget | null {
		const record = binding.import;
		if (record) {
			if (record.typeOnly) return null;
			const name = record.kind === 'namespace' ? '*' : (record.name ?? 'default');
			return { import: this.#staticImport(record.specifier), name };
		}
		const code = this.#codeNamed(binding);
		if (code)
			return { unit: is.Class(code) ? this.#classUnit(code) : this.#functionUnit(code) };
		return binding.scope.kind === 'module' ? { unit: TOP_LEVEL } : null;
	}

	// A value that outlives a call: an imported binding, or a module variable that is not a function or class.
	#isModuleValue(binding: Binding): boolean {
		if (binding.import) return binding.import.kind !== 'namespace';
		if (binding.scope.kind !== 'module') return false;
		const target = this.#targetOf(binding);
		return !(target && 'unit' in target && target.unit !== TOP_LEVEL);
	}

	#rootBinding(node: Node): Binding | null {
		let current: Node = unwrap(node);
		while (current.type === 'MemberExpression') current = unwrap(current.object);
		return this.#bindingRead(current);
	}

	#bindingRead(node: Node): Binding | null {
		return node.type === 'Identifier' ? (this.#module.referenceOf(node)?.binding ?? null) : null;
	}

	#visit(node: Node, unit: number, guards: readonly string[]) {
		const parent = this.#module.parentOf(node);
		let inner = unit;
		if (isFunctionNode(node)) inner = this.#enterFunction(node, parent, unit);
		if (is.Class(node)) this.#enterClass(node, parent, unit);
		const loop = is.oneOf(node, LOOPS) ? this.#enterLoop(node, inner) : null;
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

	#enterLoop(node: Loop, unit: number): WorkDraft {
		const loop = { trips: this.#tripsOf(node, unit), work: newWork() };
		this.#workOf(unit).loops.push(loop);
		let stack = this.#loopStacks.get(unit);
		if (!stack) this.#loopStacks.set(unit, (stack = []));
		stack.push(loop.work);
		return loop.work;
	}

	// `for (let i = from; i < to; i += step)` whose counter nothing else assigns, or `for (const x of list)`.
	#tripsOf(node: Loop, unit: number): CallReachLoopTrips | null {
		if (node.type === 'ForOfStatement') {
			const over = this.#tripValue(node.right, unit, true);
			return over ? { over } : null;
		}
		if (node.type !== 'ForStatement') return null;
		const { init, update } = node;
		if (init?.type !== 'VariableDeclaration' || init.declarations.length !== 1) return null;
		const [{ id, init: start }] = init.declarations;
		const test = unwrap(node.test);
		if (!start || id.type !== 'Identifier' || test?.type !== 'BinaryExpression') return null;
		const counter = this.#bindingRead(unwrap(test.left));
		if (!counter || counter.declarations[0] !== id) return null;
		const { operator } = test;
		if (operator !== '<' && operator !== '<=' && operator !== '>' && operator !== '>=')
			return null;
		const step = this.#stepOf(update, counter, unit);
		const writesElsewhere = counter.references.some(
			({ isWrite, node: write }) =>
				isWrite &&
				!(update && write.start >= update.start && write.end <= update.end) &&
				write !== id,
		);
		const from = this.#tripValue(start, unit, false);
		const to = this.#tripValue(test.right, unit, false);
		if (!step || writesElsewhere || !from || !to) return null;
		const down = operator === '>' || operator === '>=';
		if (down !== step.down) return null;
		return { from, to, step: step.by, inclusive: operator === '<=' || operator === '>=', down };
	}

	#stepOf(
		update: Expression | null,
		counter: Binding,
		unit: number,
	): { by: CallReachTripValue; down: boolean } | null {
		const node = unwrap(update);
		if (node?.type === 'UpdateExpression')
			return this.#bindingRead(unwrap(node.argument)) === counter
				? { by: { number: 1 }, down: node.operator === '--' }
				: null;
		if (node?.type !== 'AssignmentExpression') return null;
		if (node.operator !== '+=' && node.operator !== '-=') return null;
		if (this.#bindingRead(unwrap(node.left)) !== counter) return null;
		const by = this.#tripValue(node.right, unit, false);
		return by && { by, down: node.operator === '-=' };
	}

	// A number or list length the code states: a literal, a literal table, or one of the function's own arguments.
	#tripValue(expression: Node, unit: number, list: boolean): CallReachTripValue | null {
		const node = unwrap(expression);
		if (!list && is.NumericLiteral(node)) return { number: node.value };
		if (!list && node.type === 'UnaryExpression' && node.operator === '-') {
			const value = unwrap(node.argument);
			if (is.NumericLiteral(value)) return { number: -value.value };
		}
		if (list && node.type === 'ArrayExpression')
			return node.elements.every((element) => element && element.type !== 'SpreadElement')
				? { number: node.elements.length }
				: null;
		if (!list && node.type === 'MemberExpression' && !node.computed && keyName(node.property) === 'length') {
			const own = this.#ownParameter(unwrap(node.object), unit, true);
			return own && !own.rest ? { length: own.index } : null;
		}
		if (node.type !== 'Identifier') return null;
		const binding = this.#bindingRead(node);
		const table = list && binding ? this.#literalTable(binding) : null;
		if (table) return { number: table.length };
		const own = this.#ownParameter(node, unit, list);
		if (!own) return null;
		if (own.rest) return list ? { rest: own.index } : null;
		return list ? { length: own.index } : { param: own.index };
	}

	// Every use only reads it: its length, an element, or a per-element method that keeps nothing of it.
	#readOnlyList(binding: Binding): boolean {
		return binding.references.every((reference) => {
			if (reference.isWrite) return false;
			const node = reference.node;
			const parent = this.#module.parentOf(node);
			if (parent?.type === 'ForOfStatement' && parent.right === node) return true;
			if (parent?.type !== 'MemberExpression' || parent.object !== node) return false;
			const outer = this.#module.parentOf(parent);
			const name = parent.computed ? null : keyName(parent.property);
			if (outer?.type === 'CallExpression' && outer.callee === parent) return PER_ELEMENT_METHODS.has(name ?? '');
			if (outer?.type === 'AssignmentExpression' && outer.left === parent) return false;
			if (outer?.type === 'UpdateExpression' || (outer?.type === 'UnaryExpression' && outer.operator === 'delete'))
				return false;
			return true;
		});
	}

	// A parameter of the unit's own function that no code assigns: its position, and whether it gathers the rest.
	#ownParameter(node: Node, unit: number, list: boolean): { index: number; rest: boolean } | null {
		const binding = this.#bindingRead(node);
		const fn = this.#unitNodes[unit];
		if (!binding || !isFunctionNode(fn)) return null;
		if (list ? !this.#readOnlyList(binding) : binding.references.some((reference) => reference.isWrite))
			return null;
		const declaration = binding.declarations[0];
		for (const [index, param] of fn.params.entries()) {
			if (param === declaration) return { index, rest: false };
			if (param.type === 'RestElement' && param.argument === declaration) return { index, rest: true };
		}
		return null;
	}

	// Instance field initialisers run as part of constructing their class.
	#unitOfChild(node: Node, child: Node, unit: number): number {
		if (node.type !== 'PropertyDefinition' || node.static || child !== node.value) return unit;
		const owner = this.#classOf(node);
		return owner ? this.#classUnit(owner) : unit;
	}

	#classOf(member: MemberHolder): Class | null {
		const body = this.#module.parentOf(member);
		const owner = body?.type === 'ClassBody' ? this.#module.parentOf(body) : null;
		return is.Class(owner) ? owner : null;
	}

	#visitBranches(node: Node, unit: number, guards: readonly string[]): boolean {
		if (node.type === 'IfStatement' || node.type === 'ConditionalExpression') {
			const test = node.test;
			this.#visit(test, unit, guards);
			// Only the client build runs a call ahead of time, so the arm it drops is never reached.
			const branch = takenBranch(node);
			if (branch) {
				if (branch.taken) this.#visit(branch.taken, unit, guards);
				return true;
			}
			this.#visit(node.consequent, unit, this.#guardsAfter(test, true, guards));
			if (node.alternate)
				this.#visit(node.alternate, unit, this.#guardsAfter(test, false, guards));
			return true;
		}
		if (node.type === 'LogicalExpression' && node.operator !== '??') {
			const test = node.left;
			this.#visit(test, unit, guards);
			this.#visit(
				node.right,
				unit,
				this.#guardsAfter(test, node.operator === '&&', guards),
			);
			return true;
		}
		return false;
	}

	// The globals a branch may assume exist, once `test` came out `outcome`.
	#guardsAfter(test: Node, outcome: boolean, guards: readonly string[]): readonly string[] {
		const proven = testedGlobals(test).filter((name) =>
			testProvesGlobalDefined(this.#module, test, name, outcome),
		);
		return proven.length === 0 ? guards : [...guards, ...proven];
	}

	#enterFunction(node: FunctionNode, parent: Node | null, outer: number): number {
		const unit = this.#functionUnit(node);
		if (is.oneOf(parent, MEMBER_HOLDERS)) {
			this.#registerMethod(parent, unit, outer);
			return unit;
		}
		const assignedTo =
			parent?.type === 'AssignmentExpression' && parent.right === node ? parent.left : null;
		const member = is.StaticMemberExpression(assignedTo) ? keyName(assignedTo.property) : null;
		if (member) {
			this.#members.push({ name: member, unit, owner: { unit: outer } });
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
	#perElementTrips(node: Node, parent: Node | null, outer: number): CallReachTripValue | null {
		if (parent?.type !== 'CallExpression' || parent.arguments[0] !== node) return null;
		const callee = unwrap(parent.callee);
		if (callee.type !== 'MemberExpression' || callee.computed) return null;
		if (!PER_ELEMENT_METHODS.has(keyName(callee.property) ?? '')) return null;
		const own = this.#ownParameter(unwrap(callee.object), outer, true);
		if (!own) return null;
		return own.rest ? { rest: own.index } : { length: own.index };
	}

	// A method, accessor or property function, reached by its name; one under a computed name is assumed to run.
	#registerMethod(holder: MemberHolder, unit: number, outer: number) {
		const name = holder.computed ? null : keyName(holder.key);
		if (!name) {
			this.#units[outer]!.uses.push({ target: { unit }, how: 'escape' });
			return;
		}
		const instanceOf = holder.type === 'Property' || holder.static ? null : this.#classOf(holder);
		const owner = instanceOf ? { class: this.#classUnit(instanceOf) } : { unit: outer };
		const accessor =
			holder.type !== 'PropertyDefinition' && (holder.kind === 'get' || holder.kind === 'set');
		this.#members.push(
			accessor ? { name, unit, owner, accessor: true } : { name, unit, owner },
		);
	}

	#enterClass(node: Class, parent: Node | null, outer: number) {
		const unit = this.#classUnit(node);
		for (const element of node.body.body) {
			if (element.type === 'MethodDefinition' && element.kind === 'constructor')
				this.#units[unit]!.uses.push({
					target: { unit: this.#unit(element.value, 'function', 'constructor') },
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
		if (node.superClass) this.#readSuperClass(node.superClass, unit);
		const declared =
			node.type === 'ClassDeclaration' ||
			(parent?.type === 'VariableDeclarator' && parent.init === node);
		if (!declared) this.#units[outer]!.uses.push({ target: { unit }, how: 'escape' });
	}

	#readSuperClass(expression: Expression, unit: number) {
		const superClass = unwrap(expression);
		const binding = this.#bindingRead(superClass);
		const target = binding ? this.#targetOf(binding) : null;
		if (target) this.#units[unit]!.superClass = target;
		else
			this.#units[unit]!.unfollowable.push({
				reason: 'reflection',
				offset: superClass.start,
			});
	}

	#readWork(node: Node, parent: Node | null, unit: number) {
		const work = this.#workOf(unit);
		const count = this.#workSites.length;
		this.#readWorkSite(node, parent);
		work.sites += this.#workSites.length - count;
		if (is.oneOf(node, CALLS)) work.calls++;
	}

	// A value with the parentheses and type syntax around it, and what holds that.
	#withWrappers(node: Node, parent: Node | null): { outer: Node; around: Node | null } {
		let outer = node;
		let around = parent;
		while (is.Wrapper(around)) {
			outer = around;
			around = this.#module.parentOf(around);
		}
		return { outer, around };
	}

	#readWorkSite(node: Node, parent: Node | null) {
		if (isFunctionNode(node)) {
			const { body } = node;
			if (!body) return;
			if (body.type !== 'BlockStatement') {
				this.#workSites.push({ start: body.start, end: body.end });
				return;
			}
			const directives = body.body.filter(
				(statement) => 'directive' in statement && statement.directive,
			);
			this.#workSites.push({ at: directives.at(-1)?.end ?? body.start + 1 });
		} else if (is.oneOf(node, LOOPS)) {
			const { body } = node;
			if (body.type === 'BlockStatement') this.#workSites.push({ at: body.start + 1 });
			else this.#workSites.push({ start: body.start, end: body.end, statement: true });
		} else if (is.oneOf(node, ALLOCATIONS)) {
			// Counted around the type syntax: `[1] as const` with the count inside would assert on a call, not a literal.
			const { outer, around } = this.#withWrappers(node, parent);
			// `new new X()` would construct the counter's call instead.
			if (around?.type === 'NewExpression' && around.callee === outer) return;
			this.#workSites.push({ start: outer.start, end: outer.end });
		}
	}

	#read(node: Node, parent: Node | null, unit: number, guards: readonly string[]) {
		const facts = this.#units[unit]!;
		switch (node.type) {
			case 'MetaProperty':
				if (node.meta.name === 'import')
					facts.unfollowable.push({ reason: 'import-meta', offset: node.start });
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
				return this.#readPropertyWrite(node.left, unit);
			case 'UpdateExpression':
				return this.#readPropertyWrite(node.argument, unit);
			case 'UnaryExpression':
				if (node.operator === 'delete') this.#readPropertyWrite(node.argument, unit);
				return;
			case 'Super': {
				const member = memberPropertyOf(node, parent);
				if (member) facts.members.add(member);
				return;
			}
			case 'MemberExpression':
				return this.#readMember(node, parent, unit);
			case 'Identifier':
				return this.#readName(node, parent, unit, guards);
			case 'CallExpression':
			case 'NewExpression':
				return this.#readCall(node, unit);
		}
	}

	#readDynamicImport(node: ImportExpression, unit: number) {
		const source = unwrap(node.source);
		if (is.StringLiteral(source)) return this.#dynamicImport(source.value, unit);
		if (source.type === 'TemplateLiteral' && source.expressions.length === 0)
			return this.#dynamicImport(String(source.quasis[0]!.value.cooked), unit);
		this.#units[unit]!.unfollowable.push({ reason: 'dynamic-import', offset: node.start });
	}

	#readCall(node: CallExpression | NewExpression, unit: number) {
		const facts = this.#units[unit]!;
		const reason = unfollowableCall(this.#module, node);
		if (reason) facts.unfollowable.push({ reason, offset: node.start });
		const called = this.#rootBinding(node.callee);
		if (called && !this.#declaredIn(called, unit) && !this.#targetOf(called)) facts.calledValues.add(called.name);
		const method = globalMethodOf(this.#module, unwrap(node.callee));
		if (method?.global === 'Math' && isEngineMathMethod(method.method)) facts.engineMath++;
	}

	#declaredIn(binding: Binding, unit: number): boolean {
		const declaration = binding.declarations[0];
		const owner = this.#units[unit]!;
		return !!declaration && declaration.start >= owner.offset && declaration.end <= owner.end;
	}

	#readMember(node: MemberExpression, parent: Node | null, unit: number) {
		const object = unwrap(node.object);
		if (
			object.type === 'Identifier' &&
			this.#module.referenceOf(object)?.binding === null
		) {
			if (
				GLOBAL_OBJECTS.has(object.name) &&
				node.computed &&
				unwrap(node.property).type !== 'Literal'
			)
				this.#units[unit]!.unfollowable.push({ reason: 'reflection', offset: node.start });
			return;
		}
		const facts = this.#units[unit]!;
		this.#readMemberName(node, facts);
		const called = parent?.type === 'CallExpression' && parent.callee === node;
		if (!called || unit === TOP_LEVEL) return;
		const root = this.#rootBinding(object);
		if (root) this.#closureWrite(root, unit, 'method-call', node.start);
		if (root && this.#isModuleValue(root)) {
			facts.moduleWrites.push({ name: root.name, how: 'method-call', offset: node.start });
			this.#changes(root);
		}
	}

	#readMemberName(node: MemberExpression, facts: UnitDraft) {
		if (!node.computed) {
			const name = keyName(node.property);
			if (name) facts.members.add(name);
			return;
		}
		const key = unwrap(node.property);
		if (key.type === 'Literal') facts.members.add(String(key.value));
		else if (isNumberExpression(this.#module, key)) facts.indexMember = true;
		else facts.anyMember = true;
	}

	#readPropertyWrite(target: Node, unit: number) {
		const node = unwrap(target);
		if (node.type !== 'MemberExpression' || unit === TOP_LEVEL) return;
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

	#readName(node: Identifier, parent: Node | null, unit: number, guards: readonly string[]) {
		const reference = this.#module.referenceOf(node);
		if (!reference || reference.inTypePosition) return;
		if (reference.binding === null) return this.#readGlobal(node, parent, unit, guards);
		if (reference.isWrite) {
			if (unit !== TOP_LEVEL && reference.binding.scope.kind === 'module') {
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
	#readModuleValue(node: Node, parent: Node | null, unit: number, binding: Binding) {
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
		if (unit !== TOP_LEVEL) this.#units[unit]!.moduleReads.push({ name: binding.name, offset: node.start });
		if (value && !this.#holdsPrimitive(binding) && !this.#readAsPlainValue(node, binding)) this.#changes(binding);
	}

	// `table.rows[i].x < 3`: a member chain off the value, consumed where no object can be kept or changed.
	#readAsPlainValue(node: Node, binding: Binding): boolean {
		const parentOfNode = this.#module.parentOf(node);
		// Iterating or spreading a table of literals hands out only primitives.
		if (
			this.#literalTable(binding) &&
			((parentOfNode?.type === 'ForOfStatement' && parentOfNode.right === node) ||
				(parentOfNode?.type === 'SpreadElement' &&
					this.#module.parentOf(parentOfNode)?.type === 'ArrayExpression'))
		)
			return true;
		let current = node;
		let parent = this.#module.parentOf(current);
		while (parent?.type === 'MemberExpression' && parent.object === current) {
			current = parent;
			parent = this.#module.parentOf(current);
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
				return parent.property === current && parent.computed;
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
		const value = this.#constValue(binding);
		if (!value) return false;
		if (value.type === 'TemplateLiteral') return value.expressions.length === 0;
		return isLiteralValue(value) || isNumberExpression(this.#module, value);
	}

	// The elements of a `const` array whose every element is a literal.
	#literalTable(binding: Binding): ReadonlyArray<Node | null> | null {
		const value = this.#constValue(binding);
		return value?.type === 'ArrayExpression' &&
			value.elements.every((element) => element && isLiteralValue(unwrap(element)))
			? value.elements
			: null;
	}

	// A value a function keeps between its calls: declared in a function around it (`const next = (() => { let n = 0;
	// return () => ++n; })()`), not a function or class. Where it is declared, or null.
	#closureDeclaration(binding: Binding, unit: number): number | null {
		if (unit === TOP_LEVEL || binding.import || binding.scope.kind === 'module') return null;
		const declaration = binding.declarations[0];
		if (!declaration) return null;
		const own = this.#units[unit]!;
		if (declaration.start >= own.offset && declaration.start < own.end) return null;
		return this.#codeNamed(binding) ? null : declaration.start;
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

	// Importers can change an exported object too, so only an exported literal `const` is known not to change.
	#changingExports(): string[] {
		const names: string[] = [];
		for (const record of this.#module.exports) {
			if (record.typeOnly || !record.name || !record.local) continue;
			const binding = record.local;
			const changes =
				this.#changing.has(binding.name) ||
				(this.#isModuleValue(binding) && !this.#holdsPrimitive(binding));
			if (changes) {
				this.#changes(binding);
				names.push(record.name);
			}
		}
		return names.sort();
	}

	#readGlobal(node: Identifier, parent: Node | null, unit: number, guards: readonly string[]) {
		if (parent?.type === 'UnaryExpression' && parent.operator === 'typeof') return;
		const { name } = node;
		const property = GLOBAL_OBJECTS.has(name)
			? this.#globalPropertyOf(node, parent)
			: memberPropertyOf(node, parent);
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

	// `(globalThis as Host).fetch` reads the same global as `globalThis.fetch`.
	#globalPropertyOf(node: Node, parent: Node | null): string | null {
		const { outer, around } = this.#withWrappers(node, parent);
		return memberPropertyOf(outer, around);
	}

	#readUse(node: Node, parent: Node | null, unit: number, target: CallReachTarget) {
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
					how: howUsed(parent!, this.#module.parentOf(parent!)),
				});
			return;
		}
		if (parent?.type === 'MemberExpression' && parent.object === node) {
			const member = parent.computed ? null : keyName(parent.property);
			uses.push(member ? { target, how: 'member', member } : { target, how: 'escape' });
			return;
		}
		if (parent?.type === 'ExportSpecifier') return;
		if (is.Class(parent) && parent.superClass === node) return;
		const key =
			parent?.type === 'Property' && parent.value === node && !parent.computed
				? keyName(parent.key)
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
		...(unit.calledValues.size > 0 ? { calledValues: [...unit.calledValues].sort() } : {}),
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

function memberPropertyOf(node: Node, parent: Node | null): string | null {
	if (parent?.type !== 'MemberExpression' || parent.object !== node || parent.computed)
		return null;
	return keyName(parent.property);
}

function isCalledGlobal(node: Node, parent: Node | null): boolean {
	if (parent?.type === 'CallExpression') return parent.callee === node;
	return (
		parent?.type === 'NewExpression' &&
		parent.callee === node &&
		parent.arguments.length === 0
	);
}

function howUsed(node: Node, parent: Node | null): CallReachUse['how'] {
	if (parent?.type === 'CallExpression' && parent.callee === node) return 'call';
	if (parent?.type === 'NewExpression' && parent.callee === node) return 'construct';
	return 'escape';
}

function testedGlobals(test: Node): string[] {
	const names: string[] = [];
	walk(test, {
		UnaryExpression({ operator, argument }) {
			if (operator !== 'typeof') return;
			const tested = unwrap(argument);
			const name =
				tested.type === 'MemberExpression' ? keyName(tested.property) : keyName(tested);
			if (name && tested.type !== 'Literal') names.push(name);
		},
		BinaryExpression({ operator, left }) {
			if (operator === 'in' && left.type === 'Literal') names.push(String(left.value));
		},
	});
	return names;
}

/** A literal, or one with a sign or another unary operator before it. */
const isLiteralValue = (node: Node): boolean =>
	node.type === 'Literal' ||
	(node.type === 'UnaryExpression' && unwrap(node.argument).type === 'Literal');
