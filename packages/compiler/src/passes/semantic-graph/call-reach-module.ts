import { analyzeModule, testProvesGlobalDefined, type AnalyzedModule } from '../../js-ast.ts';
import {
	CLASSES,
	closureKey,
	FUNCTIONS,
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
	CallReachMember,
	CallReachModuleRead,
	CallReachModuleWrite,
	CallReachTarget,
	CallReachUnfollowable,
	CallReachUnit,
	CallReachUse,
	ModuleCallReach,
} from './call-reach-types.ts';
import { unfollowableCall } from './call-reach-unfollowable.ts';
import { isNumberExpression } from './number-expressions.ts';

const UNPARSED: ModuleCallReach = {
	units: [],
	changing: [],
	changingExports: [],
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
};

type ImportRecord = ModuleCallReach['imports'][number];

const TOP_LEVEL = 0;
// A computed read off one of these can reach any global.
const GLOBAL_OBJECTS = new Set(['globalThis', 'window', 'self', 'global']);

class ModuleReader {
	readonly #module: AnalyzedModule;
	readonly #units: UnitDraft[] = [];
	readonly #unitByNode = new Map<Ast, number>();
	readonly #members: CallReachMember[] = [];
	readonly #changing = new Set<string>();
	readonly #imports: ImportRecord[] = [];
	readonly #staticImportBySpecifier = new Map<string, number>();
	readonly #dynamicImportsByUnit = new Map<number, Map<string, number>>();

	constructor(module: AnalyzedModule) {
		this.#module = module;
	}

	read(): ModuleCallReach {
		const program = this.#module.program as unknown as Ast;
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
		});
		this.#unitByNode.set(node, index - 1);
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
		this.#read(node, parent, inner, guards);
		if (this.#visitBranches(node, inner, guards)) return;
		for (const child of childrenOf(node))
			this.#visit(child, this.#unitOfChild(node, child, inner), guards);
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
		if (!declared) this.#units[outer]!.uses.push({ target: { unit }, how: 'escape' });
		return unit;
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

	#read(node: Ast, parent: Ast | null, unit: number, guards: readonly string[]) {
		const facts = this.#units[unit]!;
		switch (node.type) {
			case 'MetaProperty':
				if ((node.meta as Ast).name === 'import')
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
		if (source.type === 'Literal' && typeof source.value === 'string')
			return this.#dynamicImport(source.value, unit);
		const quasis =
			source.type === 'TemplateLiteral' && (source.expressions as unknown[]).length === 0
				? (source.quasis as Ast[])
				: null;
		if (quasis)
			return this.#dynamicImport(
				String((quasis[0]!.value as { cooked: string }).cooked),
				unit,
			);
		this.#units[unit]!.unfollowable.push({ reason: 'dynamic-import', offset: node.start });
	}

	#readCall(node: Ast, unit: number) {
		const facts = this.#units[unit]!;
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
		if (!called || unit === TOP_LEVEL) return;
		const root = this.#rootBinding(object);
		if (root) this.#closureWrite(root, unit, 'method-call', node.start);
		if (root && this.#isModuleValue(root)) {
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

	#readName(node: Ast, parent: Ast | null, unit: number, guards: readonly string[]) {
		const reference = this.#module.referenceOf(node as never);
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
		if (unit !== TOP_LEVEL) this.#units[unit]!.moduleReads.push({ name: binding.name, offset: node.start });
		if (value && !this.#holdsPrimitive(binding) && !this.#readAsPlainValue(node, binding)) this.#changes(binding);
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
		if (init.type === 'Literal' || isNumberExpression(this.#module, init)) return true;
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
