import { findAll, type AnalyzedModule } from '@markless/compiler';

type Ast = { readonly type: string; readonly start: number; readonly end: number } & Record<
	string,
	unknown
>;
type Binding = NonNullable<ReturnType<AnalyzedModule['bindingOf']>>;
type Reference = AnalyzedModule['references'][number];

/** The name the module the build runs gives the function a call names. */
export const BUILD_CALL_EXPORT = '__marklessBuildCall';

/** Where a call sits, and whether it runs while its module loads (at the top level) or later, from a function. */
export type CallSite = { readonly start: number; readonly end: number; readonly atLoad: boolean };

/** What deciding the run's module reads: the analysis, the call, and the module's plain-data constants. */
type Scan = {
	readonly module: AnalyzedModule;
	readonly site: CallSite;
	readonly constants: () => Readonly<Record<string, unknown>>;
	readonly carried: readonly Ast[];
};

const FUNCTIONS = new Set(['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']);
const WRAPPERS = new Set([
	'ParenthesizedExpression',
	'ChainExpression',
	'TSAsExpression',
	'TSSatisfiesExpression',
	'TSNonNullExpression',
	'TSTypeAssertion',
]);
// Places that read a value and hand nothing on.
const READS = new Set([
	'BinaryExpression',
	'TemplateLiteral',
	'ExpressionStatement',
	'IfStatement',
	'WhileStatement',
	'DoWhileStatement',
	'ForStatement',
	'SwitchStatement',
	'SwitchCase',
	// Importers are trusted not to change it, as they are for every imported call.
	'ExportSpecifier',
]);
const EFFECTS = [
	'CallExpression',
	'NewExpression',
	'TaggedTemplateExpression',
	'AwaitExpression',
	'AssignmentExpression',
	'UpdateExpression',
	'UnaryExpression',
] as const;

/**
 * The module the build runs for a call to a function of the same module, the way handlers are moved into their own
 * modules: the function, the imports and constants it names, and nothing else of its module. Refused when code it
 * leaves out can change what the function reads before the call runs.
 */
export function localFunctionModule(
	module: AnalyzedModule,
	source: string,
	local: { readonly name: string; readonly offset: number; readonly binding: Binding },
	site: CallSite,
	constants: () => Readonly<Record<string, unknown>>,
): { readonly source: string } | { readonly refusal: string } {
	const statements = (module.program as unknown as { body: Ast[] }).body;
	const first = statements.find((statement) => encloses(statement, local.offset));
	if (!first) return { refusal: `${local.name} is not declared at the top level` };
	const included = new Set([first]);
	const named = new Map<number, Binding>();
	const pending = [first];
	for (let statement = pending.pop(); statement; statement = pending.pop()) {
		for (const binding of topLevelBindingsNamedIn(module, statement)) {
			named.set(binding.id, binding);
			if (binding.import) continue;
			const declaring = statements.find((candidate) =>
				encloses(candidate, (binding.declarations[0] as unknown as Ast).start),
			);
			if (!declaring || !isConstantDeclaration(declaring))
				return {
					refusal: `${local.name} uses \`${binding.name}\`, a module variable that can change before the call runs; only imports and constants go with it`,
				};
			if (included.has(declaring)) continue;
			included.add(declaring);
			pending.push(declaring);
		}
	}
	const scan: Scan = {
		module,
		site,
		constants,
		carried: statements.filter((statement) => included.has(statement)),
	};
	const changed = changeOutside(scan, [local.binding, ...named.values()]);
	if (changed)
		return {
			refusal: `${local.name} uses \`${changed.name}\`, which code the run leaves out changes before the call runs: it ${changed.how} at ${changed.offset}`,
		};
	const effect = readsOutsideModule(scan) && loadEffect(scan, statements);
	if (effect)
		return {
			refusal: `${local.name} reads imports or globals, which code the run leaves out can change before the call runs: the module ${effect}`,
		};
	const imports = [...named.values()].filter((binding) => binding.import && !binding.import.typeOnly);
	return {
		source: [
			...imports.map(importLine),
			...scan.carried.map((statement) => source.slice(statement.start, statement.end)),
			`export { ${local.name} as ${BUILD_CALL_EXPORT} };`,
		].join('\n'),
	};
}

function topLevelBindingsNamedIn(module: AnalyzedModule, statement: Ast): Binding[] {
	return referencesIn(module, statement).flatMap((reference) => {
		const binding = reference.binding;
		return binding && binding.scope.id === module.rootScope.id ? [binding] : [];
	});
}

function referencesIn(module: AnalyzedModule, statement: Ast): Reference[] {
	return module.references.filter((reference) => {
		const node = reference.node as unknown as Ast;
		return !reference.inTypePosition && node.start >= statement.start && node.end <= statement.end;
	});
}

function isCarried(scan: Scan, node: Ast): boolean {
	return scan.carried.some((statement) => encloses(statement, node.start));
}

// The first use, in code the run leaves out, that can change a binding the function names before the call runs.
function changeOutside(
	scan: Scan,
	bindings: readonly Binding[],
): { readonly name: string; readonly how: string; readonly offset: number } | null {
	for (const binding of bindings) {
		if (isPrimitive(constantOf(scan, binding))) continue;
		for (const reference of binding.references) {
			const node = reference.node as unknown as Ast;
			if (reference.inTypePosition || isCarried(scan, node) || !runsBeforeCall(scan, node)) continue;
			const how = howUseChanges(scan, binding, reference, new Set());
			if (how) return { name: binding.name, how, offset: node.start };
		}
	}
	return null;
}

// Calling or reading a value leaves it as it was; writing through it, calling its methods or handing it on may not.
function howUseChanges(
	scan: Scan,
	binding: Binding,
	reference: Reference,
	seen: Set<number>,
): string | null {
	if (reference.isWrite) return 'assigns it';
	const { module } = scan;
	let value = outermost(module, reference.node as unknown as Ast);
	let parent = module.parentOf(value as never) as Ast | null;
	if (isCallee(parent, value)) return null;
	const path: (string | null)[] = [];
	while (parent?.type === 'MemberExpression' && parent.object === value) {
		path.push(memberKey(parent));
		value = outermost(module, parent);
		parent = module.parentOf(value as never) as Ast | null;
	}
	if (path.length > 0 && isCallee(parent, value)) return 'calls a method on it';
	if (path.length > 0 && isWriteTarget(module, parent, value)) return 'writes through it';
	if (!handsOn(scan, value, parent, seen)) return null;
	// A primitive read off plain data, or a function the run only calls, cannot be changed by whoever gets it.
	if (path.length > 0 && isPrimitive(valueAt(constantOf(scan, binding), path))) return null;
	if (path.length === 0 && isOnlyCalledByRun(scan, binding)) return null;
	return 'hands it to other code';
}

function handsOn(scan: Scan, value: Ast, parent: Ast | null, seen: Set<number>): boolean {
	const { module } = scan;
	if (!parent || READS.has(parent.type)) return false;
	if (parent.type === 'UnaryExpression') return parent.operator === 'delete';
	if (parent.type === 'ConditionalExpression') return parent.test !== value;
	if (parent.type === 'MemberExpression') return parent.property !== value;
	if (parent.type === 'JSXExpressionContainer')
		return module.parentOf(parent as never)?.type === 'JSXAttribute';
	// `const alias = value`: the alias's own uses decide.
	if (parent.type === 'VariableDeclarator' && parent.init === value) {
		const alias = module.bindingOf(parent.id as never);
		if (!alias) return true;
		if (seen.has(alias.id)) return false;
		seen.add(alias.id);
		return alias.references.some(
			(reference) =>
				!reference.inTypePosition && howUseChanges(scan, alias, reference, seen) !== null,
		);
	}
	return true;
}

function constantOf(scan: Scan, binding: Binding): { readonly value: unknown } | null {
	if (binding.import || binding.scope.id !== scan.module.rootScope.id) return null;
	const values = scan.constants();
	return Object.hasOwn(values, binding.name) ? { value: values[binding.name] } : null;
}

function valueAt(
	known: { readonly value: unknown } | null,
	path: readonly (string | null)[],
): { readonly value: unknown } | null {
	let value = known?.value;
	for (const key of path) {
		if (!known || key === null || value === null || typeof value !== 'object') return null;
		if (!Object.hasOwn(value, key)) return null;
		value = (value as Record<string, unknown>)[key];
	}
	return known ? { value } : null;
}

function isPrimitive(known: { readonly value: unknown } | null): boolean {
	return !!known && (known.value === null || typeof known.value !== 'object');
}

function memberKey(member: Ast): string | null {
	const property = member.property as Ast;
	if (!member.computed) return property.type === 'Identifier' ? String(property.name) : null;
	return property.type === 'Literal' ? String(property.value) : null;
}

// A function the run only ever calls: nothing it runs reads a property someone could write on it.
function isOnlyCalledByRun(scan: Scan, binding: Binding): boolean {
	if (!functionOf(scan.module, binding)) return false;
	return binding.references.every((reference) => {
		const node = reference.node as unknown as Ast;
		if (reference.inTypePosition || !isCarried(scan, node)) return true;
		const parent = scan.module.parentOf(node as never) as Ast | null;
		return parent?.type === 'CallExpression' && parent.callee === node;
	});
}

// The function a binding declares or holds in a top-level `const`; null for any other value.
function functionOf(module: AnalyzedModule, binding: Binding): Ast | null {
	if (binding.import) return null;
	const name = binding.declarations[0];
	const declaration = name ? (module.parentOf(name) as Ast | null) : null;
	if (declaration && FUNCTIONS.has(declaration.type)) return declaration;
	if (declaration?.type !== 'VariableDeclarator') return null;
	const init = declaration.init as Ast | null;
	return init && FUNCTIONS.has(init.type) ? init : null;
}

function outermost(module: AnalyzedModule, node: Ast): Ast {
	let current = node;
	for (
		let parent = module.parentOf(current as never) as Ast | null;
		parent && WRAPPERS.has(parent.type);
		parent = module.parentOf(current as never) as Ast | null
	)
		current = parent;
	return current;
}

function isCallee(parent: Ast | null, node: Ast): boolean {
	return (
		(parent?.type === 'CallExpression' || parent?.type === 'NewExpression') &&
		parent.callee === node
	);
}

function isWriteTarget(module: AnalyzedModule, parent: Ast | null, node: Ast): boolean {
	switch (parent?.type) {
		case 'AssignmentExpression':
		case 'AssignmentPattern':
			return parent.left === node;
		case 'UpdateExpression':
			return true;
		case 'UnaryExpression':
			return parent.operator === 'delete';
		case 'ForInStatement':
		case 'ForOfStatement':
			return parent.left === node;
		case 'ArrayPattern':
		case 'RestElement':
			return true;
		case 'Property':
			return (
				parent.value === node && module.parentOf(parent as never)?.type === 'ObjectPattern'
			);
		default:
			return false;
	}
}

// Code inside a function may run before a call at the top level; top-level code runs in source order.
function runsBeforeCall(scan: Scan, node: Ast): boolean {
	return !scan.site.atLoad || insideFunction(scan.module, node) || node.start < scan.site.end;
}

/** Whether code runs later than its module's load: inside a function or an instance field. */
export function insideFunction(module: AnalyzedModule, node: Ast): boolean {
	for (const ancestor of module.ancestors(node as never) as Iterable<Ast>) {
		if (FUNCTIONS.has(ancestor.type)) return true;
		if (ancestor.type === 'PropertyDefinition' && !ancestor.static) return true;
	}
	return false;
}

// What the run shares with code it leaves out: other modules' state and globals.
function readsOutsideModule(scan: Scan): boolean {
	return scan.carried.some((statement) =>
		referencesIn(scan.module, statement).some(
			(reference) => !reference.binding || reference.binding.import,
		),
	);
}

// Top-level code the run leaves out that can change another module or a global before the call runs.
function loadEffect(scan: Scan, statements: readonly Ast[]): string | null {
	const { module, site } = scan;
	const sideEffectImport = module.imports.find((record) => record.kind === 'sideEffect');
	if (sideEffectImport) return `imports ${sideEffectImport.specifier} for its effects`;
	for (const statement of statements) {
		if (isCarried(scan, statement) || declaresOnly(module, statement)) continue;
		const effect = (findAll(statement as never, EFFECTS) as unknown as Ast[]).find(
			(node) =>
				(!site.atLoad || node.end <= site.start) &&
				!insideMethod(module, node) &&
				reachesOutside(module, node, new Set()),
		);
		if (effect) return `runs code at ${effect.start}`;
	}
	return null;
}

// Imports and function declarations run nothing at load; a class runs only its static parts.
function declaresOnly(module: AnalyzedModule, statement: Ast): boolean {
	const declaration =
		statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
			? (statement.declaration as Ast | null)
			: statement;
	if (!declaration || declaration.type === 'ImportDeclaration') return true;
	if (declaration.type === 'FunctionDeclaration') return true;
	if (declaration.type !== 'VariableDeclaration') return false;
	return (declaration.declarations as Ast[]).every((declarator) => {
		const binding = module.bindingOf(declarator.id as never);
		return !!binding && !!functionOf(module, binding);
	});
}

function insideMethod(module: AnalyzedModule, node: Ast): boolean {
	for (const ancestor of module.ancestors(node as never) as Iterable<Ast>) {
		if (ancestor.type === 'MethodDefinition') return true;
		if (ancestor.type === 'PropertyDefinition' && !ancestor.static) return true;
	}
	return false;
}

// Calling an import, waiting, writing an import or a global, or calling a module function whose code does any of it.
function reachesOutside(module: AnalyzedModule, node: Ast, seen: Set<number>): boolean {
	if (node.type === 'AwaitExpression') return true;
	if (node.type === 'UnaryExpression' && node.operator !== 'delete') return false;
	const called = callTarget(node);
	const root = rootIdentifier((called ?? node.left ?? node.argument) as Ast);
	if (!root) return true;
	const binding = module.referenceOf(root as never)?.binding ?? null;
	if (!called) return !binding || !!binding.import;
	if (!binding) return false;
	return !!binding.import || moduleFunctionReachesOutside(module, binding, seen);
}

function moduleFunctionReachesOutside(
	module: AnalyzedModule,
	binding: Binding,
	seen: Set<number>,
): boolean {
	if (seen.has(binding.id)) return false;
	seen.add(binding.id);
	const fn = functionOf(module, binding);
	if (!fn) return true;
	return (findAll(fn as never, EFFECTS) as unknown as Ast[]).some((node) =>
		reachesOutside(module, node, seen),
	);
}

function callTarget(node: Ast): unknown {
	if (node.type === 'TaggedTemplateExpression') return node.tag;
	return node.type === 'CallExpression' || node.type === 'NewExpression' ? node.callee : null;
}

function rootIdentifier(node: Ast): Ast | null {
	let current: Ast | undefined = node;
	while (current && (current.type === 'MemberExpression' || WRAPPERS.has(current.type)))
		current = (current.type === 'MemberExpression' ? current.object : current.expression) as Ast;
	return current?.type === 'Identifier' ? current : null;
}

function encloses(statement: Ast, offset: number): boolean {
	return statement.start <= offset && offset < statement.end;
}

function isConstantDeclaration(statement: Ast): boolean {
	const declaration =
		statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
			? (statement.declaration as Ast | null)
			: statement;
	if (declaration?.type === 'VariableDeclaration') return declaration.kind === 'const';
	return declaration?.type === 'FunctionDeclaration' || declaration?.type === 'ClassDeclaration';
}

function importLine(binding: Binding): string {
	const record = binding.import!;
	const from = JSON.stringify(record.specifier);
	if (record.kind === 'namespace') return `import * as ${binding.name} from ${from};`;
	if (record.name === 'default') return `import ${binding.name} from ${from};`;
	const name = record.name === binding.name ? binding.name : `${record.name} as ${binding.name}`;
	return `import { ${name} } from ${from};`;
}
