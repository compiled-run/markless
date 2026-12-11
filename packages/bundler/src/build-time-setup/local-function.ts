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
const LOAD_EFFECTS = [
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
	const carried = statements.filter((statement) => included.has(statement));
	const changed = changeOutside(module, [local.binding, ...named.values()], carried, site);
	if (changed)
		return {
			refusal: `${local.name} uses \`${changed.name}\`, which code the run leaves out changes before the call runs: it ${changed.how} at ${changed.offset}`,
		};
	const effect = readsOutsideModule(module, carried) && loadEffect(module, statements, included, site);
	if (effect)
		return {
			refusal: `${local.name} reads imports or globals, which code the run leaves out can change before the call runs: the module ${effect}`,
		};
	const imports = [...named.values()].filter((binding) => binding.import && !binding.import.typeOnly);
	return {
		source: [
			...imports.map(importLine),
			...carried.map((statement) => source.slice(statement.start, statement.end)),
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

// The first use, in code that goes without the function, that can change a binding it names before the call runs.
function changeOutside(
	module: AnalyzedModule,
	bindings: readonly Binding[],
	carried: readonly Ast[],
	site: CallSite,
): { readonly name: string; readonly how: string; readonly offset: number } | null {
	for (const binding of bindings) {
		for (const reference of binding.references) {
			const node = reference.node as unknown as Ast;
			if (reference.inTypePosition || carried.some((statement) => encloses(statement, node.start)))
				continue;
			if (!runsBeforeCall(module, node, site)) continue;
			const how = howUseChanges(module, reference, new Set());
			if (how) return { name: binding.name, how, offset: node.start };
		}
	}
	return null;
}

// Calling or reading a value leaves it as it was; writing through it, calling its methods or handing it on may not.
function howUseChanges(module: AnalyzedModule, reference: Reference, seen: Set<number>): string | null {
	if (reference.isWrite) return 'assigns it';
	let value = outermost(module, reference.node as unknown as Ast);
	let parent = module.parentOf(value as never) as Ast | null;
	if (isCallee(parent, value)) return null;
	let throughMember = false;
	while (parent?.type === 'MemberExpression' && parent.object === value) {
		throughMember = true;
		value = outermost(module, parent);
		parent = module.parentOf(value as never) as Ast | null;
	}
	if (throughMember && isCallee(parent, value)) return 'calls a method on it';
	if (throughMember && isWriteTarget(module, parent, value)) return 'writes through it';
	return handsOn(module, value, parent, seen) ? 'hands it to other code' : null;
}

function handsOn(module: AnalyzedModule, value: Ast, parent: Ast | null, seen: Set<number>): boolean {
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
			(reference) => !reference.inTypePosition && howUseChanges(module, reference, seen) !== null,
		);
	}
	return true;
}

function outermost(module: AnalyzedModule, node: Ast): Ast {
	let current = node;
	for (let parent = module.parentOf(current as never) as Ast | null; parent && WRAPPERS.has(parent.type); ) {
		current = parent;
		parent = module.parentOf(current as never) as Ast | null;
	}
	return current;
}

function isCallee(parent: Ast | null, node: Ast): boolean {
	return (
		(parent?.type === 'CallExpression' || parent?.type === 'NewExpression') && parent.callee === node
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
			return parent.value === node && module.parentOf(parent as never)?.type === 'ObjectPattern';
		default:
			return false;
	}
}

// Code inside a function may run before a call at the top level; top-level code runs in source order.
function runsBeforeCall(module: AnalyzedModule, node: Ast, site: CallSite): boolean {
	return !site.atLoad || insideFunction(module, node) || node.start < site.end;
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
function readsOutsideModule(module: AnalyzedModule, carried: readonly Ast[]): boolean {
	return carried.some((statement) =>
		referencesIn(module, statement).some((reference) => !reference.binding || reference.binding.import),
	);
}

// Top-level code the run leaves out that can change another module or a global before the call runs.
function loadEffect(
	module: AnalyzedModule,
	statements: readonly Ast[],
	included: ReadonlySet<Ast>,
	site: CallSite,
): string | null {
	const sideEffectImport = module.imports.find((record) => record.kind === 'sideEffect');
	if (sideEffectImport) return `imports ${sideEffectImport.specifier} for its effects`;
	for (const statement of statements) {
		if (included.has(statement) || statement.type === 'ImportDeclaration') continue;
		const effect = (findAll(statement as never, LOAD_EFFECTS) as unknown as Ast[]).find(
			(node) =>
				(!site.atLoad || node.end <= site.start) &&
				!insideFunction(module, node) &&
				reachesOutside(module, node),
		);
		if (effect) return `runs code at ${effect.start}`;
	}
	return null;
}

// A call of an import or a module function, a wait, or a write to an import or a global.
function reachesOutside(module: AnalyzedModule, node: Ast): boolean {
	if (node.type === 'AwaitExpression') return true;
	if (node.type === 'UnaryExpression' && node.operator !== 'delete') return false;
	const called = callTarget(node);
	const root = rootIdentifier((called ?? node.left ?? node.argument) as Ast);
	if (!root) return true;
	const binding = module.referenceOf(root as never)?.binding ?? null;
	if (called) return binding !== null;
	return !binding || !!binding.import;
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
