// What a shared() factory declares beside its state: functions and fixed values its methods and returned object use.
import { asNodes, childNodes, getIdentifierName, type AnyNode } from '../../ast/nodes.ts';
import { expressionSource } from '../../ast/source.ts';
import { moduleFunctionWrites } from './collect-expressions.ts';
import type { WalkState } from './types.ts';

export function isFunctionValue(node: AnyNode | undefined): boolean {
	return node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';
}

export type FactoryLocal = {
	/** `'once'`: a value only the run that made it has, such as what a call returned. */
	readonly kind: 'function' | 'value' | 'object' | 'once';
	/** Every copy of the declaration gives the same value, so what uses it can hold one. */
	readonly copies: boolean;
	readonly name: string;
	/** The function, or the initializer. */
	readonly node: AnyNode;
	/** The declaration as a statement of its own. */
	readonly source: string;
	readonly start: number;
	readonly end: number;
};

export function factoryLocals(
	factory: AnyNode | undefined,
	state: WalkState,
): ReadonlyMap<string, FactoryLocal> {
	const locals = new Map<string, FactoryLocal>();
	const body = factory?.body as AnyNode | undefined;
	if (body?.type !== 'BlockStatement') return locals;
	for (const statement of asNodes(body.body)) {
		if (statement.type === 'FunctionDeclaration') {
			const name = getIdentifierName(statement.id as AnyNode | undefined);
			if (name) locals.set(name, local('function', name, statement, statement, expressionSource(statement, state.source)));
			continue;
		}
		if (statement.type !== 'VariableDeclaration') continue;
		for (const declarator of asNodes(statement.declarations)) {
			const name = getIdentifierName(declarator.id as AnyNode | undefined);
			const init = declarator.init as AnyNode | undefined;
			if (!name || !init) continue;
			const copies =
				(statement.kind === 'const' || !isReassigned(declarator.id as AnyNode, state)) &&
				isConstantValue(init, locals, state) &&
				!isChanged(declarator.id as AnyNode, init, state);
			const kind =
				init.type === 'ObjectExpression'
					? 'object'
					: !copies
						? 'once'
						: isFunctionValue(init)
							? 'function'
							: 'value';
			locals.set(name, {
				...local(kind, name, init, declarator, `const ${expressionSource(declarator, state.source)};`),
				copies,
			});
		}
	}
	return locals;
}

function local(
	kind: FactoryLocal['kind'],
	name: string,
	node: AnyNode,
	declared: AnyNode,
	source: string,
): FactoryLocal {
	return { kind, copies: true, name, node, source, start: declared.start as number, end: declared.end as number };
}

function isReassigned(declared: AnyNode, state: WalkState): boolean {
	return state
		.semantic()
		.references.some(({ binding, isWrite }) => isWrite && binding?.declarations[0]?.start === declared.start);
}

const PRIMITIVE_RESULTS = new Set(['Literal', 'TemplateLiteral', 'UnaryExpression', 'BinaryExpression']);

// A list or object that is changed in one place would keep its old content in the copies.
function isChanged(declared: AnyNode, init: AnyNode, state: WalkState): boolean {
	if (PRIMITIVE_RESULTS.has(init.type ?? '') || isFunctionValue(init)) return false;
	const binding = state.semantic().bindings.find(({ declarations }) => declarations[0]?.start === declared.start);
	const held =
		init.type === 'ArrayExpression'
			? asNodes(init.elements)
			: init.type === 'ObjectExpression'
				? asNodes(init.properties).map((property) => (property.type === 'Property' ? (property.value as AnyNode) : property))
				: [init];
	const flat = held.every((value) => !value || PRIMITIVE_RESULTS.has(value.type ?? ''));
	return !!binding && moduleFunctionWrites(state).changesValue(binding, flat);
}

/** A value every copy of the expression gives again: written out, or made of the file's own values and `locals` that are. */
export function isConstantValue(
	node: AnyNode,
	locals: ReadonlyMap<string, FactoryLocal>,
	state: WalkState,
): boolean {
	const constant = (child: unknown) => isConstantValue(child as AnyNode, locals, state);
	switch (node.type) {
		case 'Literal':
			// A `g` or `y` pattern remembers where it stopped.
			return !/[gy]/.test((node.regex as { readonly flags: string } | undefined)?.flags ?? '');
		case 'ArrowFunctionExpression':
		case 'FunctionExpression':
			return true;
		case 'Identifier':
			return isConstantName(node, locals, state);
		case 'TemplateLiteral':
			return asNodes(node.expressions).every(constant);
		case 'UnaryExpression':
			return node.operator !== 'delete' && constant(node.argument);
		case 'BinaryExpression':
		case 'LogicalExpression':
			return constant(node.left) && constant(node.right);
		case 'ConditionalExpression':
			return constant(node.test) && constant(node.consequent) && constant(node.alternate);
		case 'MemberExpression':
			return constant(node.object) && (node.computed !== true || constant(node.property));
		case 'ArrayExpression':
			return asNodes(node.elements).every((element) => !element || constant(element));
		case 'ObjectExpression':
			return asNodes(node.properties).every((property) =>
				property.type === 'SpreadElement'
					? constant(property.argument)
					: property.kind === 'init' &&
						(property.computed !== true || constant(property.key)) &&
						constant(property.value),
			);
		case 'SpreadElement':
			return constant(node.argument);
		case 'ChainExpression':
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
		case 'ParenthesizedExpression':
			return constant(node.expression);
		default:
			return false;
	}
}

function isConstantName(node: AnyNode, locals: ReadonlyMap<string, FactoryLocal>, state: WalkState): boolean {
	const module = state.semantic();
	const binding = module.references.find(({ node: at }) => at.start === node.start)?.binding;
	if (!binding) return node.name === 'undefined';
	if (binding.scope === module.rootScope) return !binding.references.some(({ isWrite }) => isWrite);
	const found = locals.get(binding.name);
	const declared = binding.declarations[0];
	return (
		!!found &&
		found.copies &&
		!!declared &&
		declared.start >= found.start &&
		declared.end <= found.end
	);
}

/** The factory's functions and values `node` uses, with what those use, in the order they are declared. One that has no copy is left out. */
export function localsUsedBy(
	node: AnyNode,
	locals: ReadonlyMap<string, FactoryLocal>,
	state: WalkState,
): ReadonlyArray<FactoryLocal> {
	const used = new Set<FactoryLocal>();
	const visit = (within: { readonly start: number; readonly end: number }) => {
		for (const { binding, inTypePosition, node: reference } of state.semantic().references) {
			if (inTypePosition || !binding) continue;
			if (reference.start < within.start || reference.end > within.end) continue;
			const found = locals.get(binding.name);
			const declared = binding.declarations[0];
			if (!found?.copies || used.has(found) || !declared) continue;
			if (declared.start < found.start || declared.end > found.end) continue;
			used.add(found);
			visit(found);
		}
	};
	visit({ start: node.start as number, end: node.end as number });
	return [...used].sort((left, right) => left.start - right.start);
}

const OWN_THIS = new Set(['FunctionExpression', 'FunctionDeclaration', 'ClassExpression', 'ClassDeclaration']);

/** The first `this` a returned method or getter reads for itself. */
export function readsOwnThis(node: AnyNode | undefined): AnyNode | undefined {
	if (!node) return undefined;
	if (node.type === 'ThisExpression') return node;
	for (const child of childNodes(node)) {
		const found = OWN_THIS.has(child.type ?? '') ? undefined : readsOwnThis(child);
		if (found) return found;
	}
	return undefined;
}

/** The name `node` has when it is bound to a function declared outside the factory; `'unknown'` for an import the build knows no function for. */
export function moduleFunctionName(node: AnyNode, state: WalkState): { readonly name: string } | 'unknown' | undefined {
	const name = getIdentifierName(node);
	if (!name) return undefined;
	const module = state.semantic();
	const binding = module.references.find(({ node: at }) => at.start === node.start)?.binding;
	if (!binding || binding.scope !== module.rootScope) return undefined;
	if (binding.import) return importedFunction(name, state);
	const declared = binding.declarations[0] as unknown as AnyNode | undefined;
	const parent = declared && (module.parentOf(declared as never) as AnyNode | null);
	if (parent?.type === 'FunctionDeclaration') return { name };
	const init = parent?.type === 'VariableDeclarator' ? (parent.init as AnyNode | null) : null;
	return init && isFunctionValue(init) ? { name } : undefined;
}

function importedFunction(name: string, state: WalkState): { readonly name: string } | 'unknown' {
	const imported = state.graph.moduleImports.find(({ localName }) => localName === name);
	if (!imported) return 'unknown';
	const facts = state.importedFunctionWrites[imported.source];
	// The host answers with the module's facts and compiles again.
	if (!facts) {
		const requests = (state.graph.importedFunctionWriteRequests ??= []);
		if (!requests.includes(imported.source)) requests.push(imported.source);
		return { name };
	}
	return imported.kind !== 'namespace' && Object.hasOwn(facts, imported.importedName ?? 'default') ? { name } : 'unknown';
}

/** Whether `node` declares a name that the copies of `used` declare or read. */
export function hidesNamesOf(node: AnyNode, used: ReadonlyArray<FactoryLocal>, state: WalkState): boolean {
	const module = state.semantic();
	const within = (at: { readonly start: number; readonly end: number }, span: { readonly start: number; readonly end: number }) =>
		at.start >= span.start && at.end <= span.end;
	const names = new Set(
		module.references.flatMap(({ node: at, name }) => (used.some((entry) => within(at, entry)) ? [name] : [])),
	);
	for (const { node: declared } of used) {
		const name = getIdentifierName((module.parentOf(declared as never) as AnyNode | null)?.id as AnyNode | undefined);
		if (name) names.add(name);
		const own = getIdentifierName(declared.id as AnyNode | undefined);
		if (own) names.add(own);
	}
	const span = node as unknown as { readonly start: number; readonly end: number };
	return module.bindings.some(({ name, declarations }) => names.has(name) && declarations.some((at) => within(at, span)));
}

/** A function written as a method of the returned object, holding a copy of the factory's locals it uses. */
export function methodSource(
	name: string,
	value: AnyNode,
	used: ReadonlyArray<FactoryLocal>,
	state: WalkState,
): string {
	const body = value.body as AnyNode;
	const parameters = asNodes(value.params)
		.map((parameter) => expressionSource(parameter, state.source))
		.join(', ');
	const helpers = used.map(({ source }) => source).join(' ');
	const text = expressionSource(body, state.source);
	const async = value.async === true ? 'async ' : '';
	// The copied functions keep the names they had, whatever the method calls its own.
	if (used.length > 0 && hidesNamesOf(value, used, state))
		return `${async}${name}(...values) {${helpers} return (${async}(${parameters}) => ${body.type === 'BlockStatement' ? text : `(${text})`})(...values); }`;
	const block =
		body.type === 'BlockStatement' ? `{${helpers} ${text.slice(1)}` : `{${helpers} return (${text}); }`;
	return `${async}${name}(${parameters}) ${block}`;
}

/** `() => count * step`, holding a copy of the factory's locals it uses. */
export function computedSource(body: AnyNode, used: ReadonlyArray<FactoryLocal>, state: WalkState): string {
	const helpers = used.map(({ source }) => source).join(' ');
	const async = body.async === true ? 'async ' : '';
	return `${async}() => {${helpers} return (${expressionSource(body, state.source)})(); }`;
}
