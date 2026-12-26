import type { AnalyzedModule } from '@markless/compiler';
import {
	walk,
	type AliasMap,
	type Identifier,
	type MemberExpression,
	type Node,
	type Program,
	type Span,
} from '@markless/yuku/yuku';
import { is, isIdentifierName } from '@markless/yuku/yuku/utils';
import { isWriteTarget } from '../write-target.ts';

type Statement = Program['body'][number];
export type FunctionNode = AliasMap['Function'];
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
	readonly carried: readonly Statement[];
};

// Places that read a value and hand nothing on.
const READS: ReadonlySet<Node['type']> = new Set([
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
type Effect = Extract<
	Node,
	{
		type:
			| 'CallExpression'
			| 'NewExpression'
			| 'TaggedTemplateExpression'
			| 'AwaitExpression'
			| 'AssignmentExpression'
			| 'UpdateExpression'
			| 'UnaryExpression';
	}
>;

function someEffect(root: Node, matches: (node: Effect) => boolean): Effect | undefined {
	let found: Effect | undefined;
	walk(root, {
		enter(node, context) {
			switch (node.type) {
				case 'CallExpression':
				case 'NewExpression':
				case 'TaggedTemplateExpression':
				case 'AwaitExpression':
				case 'AssignmentExpression':
				case 'UpdateExpression':
				case 'UnaryExpression':
					if (!matches(node)) return;
					found = node;
					context.stop();
			}
		},
	});
	return found;
}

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
	const statements = module.program.body;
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
				encloses(candidate, binding.declarations[0]!.start),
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
	const imports = [...named.values()].filter(
		(binding) => binding.import && !binding.import.typeOnly,
	);
	return {
		source: [
			...imports.map(importLine),
			...scan.carried.map((statement) => source.slice(statement.start, statement.end)),
			`export { ${local.name} as ${BUILD_CALL_EXPORT} };`,
		].join('\n'),
	};
}

function topLevelBindingsNamedIn(module: AnalyzedModule, statement: Statement): Binding[] {
	return referencesIn(module, statement).flatMap((reference) => {
		const binding = reference.binding;
		return binding && binding.scope.id === module.rootScope.id ? [binding] : [];
	});
}

function referencesIn(module: AnalyzedModule, statement: Statement): Reference[] {
	return module.references.filter(({ node, inTypePosition }) => {
		return !inTypePosition && node.start >= statement.start && node.end <= statement.end;
	});
}

function isCarried(scan: Scan, node: Span): boolean {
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
			const { node } = reference;
			if (reference.inTypePosition || isCarried(scan, node) || !runsBeforeCall(scan, node))
				continue;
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
	let value = outermost(module, reference.node);
	let parent = module.parentOf(value);
	if (isCallee(parent, value)) return null;
	const path: (string | null)[] = [];
	while (parent?.type === 'MemberExpression' && parent.object === value) {
		path.push(memberKey(parent));
		value = outermost(module, parent);
		parent = module.parentOf(value);
	}
	if (path.length > 0 && isCallee(parent, value)) return 'calls a method on it';
	if (path.length > 0 && isWriteTarget(module, value)) return 'writes through it';
	if (!handsOn(scan, value, parent, seen)) return null;
	// A primitive read off plain data, or a function the run only calls, cannot be changed by whoever gets it.
	if (path.length > 0 && isPrimitive(valueAt(constantOf(scan, binding), path))) return null;
	if (path.length === 0 && isOnlyCalledByRun(scan, binding)) return null;
	return 'hands it to other code';
}

function handsOn(scan: Scan, value: Node, parent: Node | null, seen: Set<number>): boolean {
	const { module } = scan;
	if (!parent || READS.has(parent.type)) return false;
	if (parent.type === 'UnaryExpression') return parent.operator === 'delete';
	if (parent.type === 'ConditionalExpression') return parent.test !== value;
	if (parent.type === 'MemberExpression') return parent.property !== value;
	if (parent.type === 'JSXExpressionContainer')
		return module.parentOf(parent)?.type === 'JSXAttribute';
	// `const alias = value`: the alias's own uses decide.
	if (parent.type === 'VariableDeclarator' && parent.init === value) {
		const alias = parent.id.type === 'Identifier' ? module.bindingOf(parent.id) : null;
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

function memberKey({ computed, property }: MemberExpression): string | null {
	if (!computed) return property.type === 'Identifier' ? property.name : null;
	return property.type === 'Literal' ? String(property.value) : null;
}

// A function the run only ever calls: nothing it runs reads a property someone could write on it.
function isOnlyCalledByRun(scan: Scan, binding: Binding): boolean {
	if (!functionOf(scan.module, binding)) return false;
	return binding.references.every((reference) => {
		const { node } = reference;
		if (reference.inTypePosition || !isCarried(scan, node)) return true;
		const parent = scan.module.parentOf(node);
		return parent?.type === 'CallExpression' && parent.callee === node;
	});
}

// The function a binding declares or holds in a top-level `const`; null for any other value.
function functionOf(module: AnalyzedModule, binding: Binding): FunctionNode | null {
	if (binding.import) return null;
	const name = binding.declarations[0];
	const declaration = name ? module.parentOf(name) : null;
	if (is.Function(declaration)) return declaration;
	if (declaration?.type !== 'VariableDeclarator') return null;
	return is.Function(declaration.init) ? declaration.init : null;
}

function outermost(module: AnalyzedModule, node: Node): Node {
	let current = node;
	for (
		let parent = module.parentOf(current);
		is.Wrapper(parent) || parent?.type === 'ChainExpression';
		parent = module.parentOf(current)
	)
		current = parent;
	return current;
}

function isCallee(parent: Node | null, node: Node): boolean {
	return (
		(parent?.type === 'CallExpression' || parent?.type === 'NewExpression') &&
		parent.callee === node
	);
}

// Code inside a function may run before a call at the top level; top-level code runs in source order.
function runsBeforeCall(scan: Scan, node: Node): boolean {
	return !scan.site.atLoad || insideFunction(scan.module, node) || node.start < scan.site.end;
}

/** Whether code runs later than its module's load: inside a function or an instance field. */
export function insideFunction(module: AnalyzedModule, node: Node): boolean {
	for (const ancestor of module.ancestors(node)) {
		if (is.Function(ancestor)) return true;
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
function loadEffect(scan: Scan, statements: readonly Statement[]): string | null {
	const { module, site } = scan;
	const sideEffectImport = module.imports.find((record) => record.kind === 'sideEffect');
	if (sideEffectImport) return `imports ${sideEffectImport.specifier} for its effects`;
	for (const statement of statements) {
		if (isCarried(scan, statement) || declaresOnly(module, statement)) continue;
		const effect = someEffect(
			statement,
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
function declaresOnly(module: AnalyzedModule, statement: Statement): boolean {
	const declaration =
		statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
			? statement.declaration
			: statement;
	if (!declaration || declaration.type === 'ImportDeclaration') return true;
	if (declaration.type === 'FunctionDeclaration') return true;
	if (declaration.type !== 'VariableDeclaration') return false;
	return declaration.declarations.every(({ id }) => {
		const binding = id.type === 'Identifier' ? module.bindingOf(id) : null;
		return !!binding && !!functionOf(module, binding);
	});
}

function insideMethod(module: AnalyzedModule, node: Node): boolean {
	for (const ancestor of module.ancestors(node)) {
		if (ancestor.type === 'MethodDefinition') return true;
		if (ancestor.type === 'PropertyDefinition' && !ancestor.static) return true;
	}
	return false;
}

// Calling an import, waiting, writing an import or a global, or calling a module function whose code does any of it.
function reachesOutside(module: AnalyzedModule, node: Effect, seen: Set<number>): boolean {
	if (node.type === 'AwaitExpression') return true;
	if (node.type === 'UnaryExpression' && node.operator !== 'delete') return false;
	const called = callTarget(node);
	const root = rootIdentifier(
		called ??
			(node.type === 'AssignmentExpression'
				? node.left
				: 'argument' in node
					? node.argument
					: null),
	);
	if (!root) return true;
	const binding = module.referenceOf(root)?.binding ?? null;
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
	return !!someEffect(fn, (node) => reachesOutside(module, node, seen));
}

function callTarget(node: Effect): Node | null {
	if (node.type === 'TaggedTemplateExpression') return node.tag;
	return node.type === 'CallExpression' || node.type === 'NewExpression' ? node.callee : null;
}

function rootIdentifier(node: Node | null): Identifier | null {
	let current = node;
	for (;;) {
		if (current?.type === 'MemberExpression') current = current.object;
		else if (is.Wrapper(current) || current?.type === 'ChainExpression')
			current = current.expression;
		else return current?.type === 'Identifier' ? current : null;
	}
}

function encloses(statement: Span, offset: number): boolean {
	return statement.start <= offset && offset < statement.end;
}

function isConstantDeclaration(statement: Statement): boolean {
	const declaration =
		statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
			? statement.declaration
			: statement;
	if (declaration?.type === 'VariableDeclaration') return declaration.kind === 'const';
	return declaration?.type === 'FunctionDeclaration' || declaration?.type === 'ClassDeclaration';
}

function importLine(binding: Binding): string {
	const record = binding.import!;
	const from = JSON.stringify(record.specifier);
	if (record.kind === 'namespace') return `import * as ${binding.name} from ${from};`;
	if (record.name === 'default') return `import ${binding.name} from ${from};`;
	const imported = record.name!;
	const name =
		imported === binding.name
			? imported
			: `${isIdentifierName(imported) ? imported : JSON.stringify(imported)} as ${binding.name}`;
	return `import { ${name} } from ${from};`;
}
