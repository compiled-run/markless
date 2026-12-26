import type {
	Argument,
	AssignmentOperator,
	BindingPattern,
	BlockStatement,
	CallExpression,
	Expression,
	ForStatement,
	MemberExpression,
	Node,
	ObjectExpression,
	ProgramStatement,
	SwitchCase,
	VariableDeclaration,
} from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import type { FunctionExpressionNode, FunctionNode } from '../../ast/nodes.ts';
import { getIdentifierName, isFunctionExpressionNode, isFunctionNode } from '../../ast/nodes.ts';
import type {
	NativeFactCollectors,
	SemanticComponentNativeFacts,
	SemanticExpression,
	SemanticFunctionStatement,
	SemanticHandlerStatement,
	SemanticModuleConstant,
	SemanticModuleFunction,
} from '../../artifacts.ts';
import { propertyName } from './client-env.ts';
import { returnsOf } from './value-set.ts';
import { sourceSpan } from '../../ast/source.ts';
import { declarationOf, tsrxNode } from '../../ast/tsrx.ts';

type Maybe<T> = T | null | undefined;
type OperatorOf<Kind extends 'unary' | 'binary' | 'logical'> = Extract<
	SemanticExpression,
	{ kind: Kind }
>['operator'];

const UNARY = new Set<OperatorOf<'unary'>>(['!', '-', '+', 'typeof']);
const BINARY = new Set<OperatorOf<'binary'>>(['+', '-', '*', '/', '%', '===', '!==', '<', '<=', '>', '>=']);
const LOGICAL = new Set<OperatorOf<'logical'>>(['&&', '||', '??']);
const COMPOUND: Partial<Record<AssignmentOperator, OperatorOf<'binary'>>> = {
	'+=': '+',
	'-=': '-',
	'*=': '*',
	'/=': '/',
	'%=': '%',
};
/** Calls with exact JavaScript meaning that a native host implements; any other call needs a script engine. */
const BUILTINS = new Set(['String', 'Number', 'Boolean', 'Math.abs', 'Math.floor', 'Math.max', 'Math.min', 'Math.round', 'Date.now']);
/** The DOM interfaces `instanceof` may test: element values. */
const ELEMENT_TYPES = new Set(['Element', 'HTMLElement']);

const isIn = <T extends string>(names: ReadonlySet<T>, name: string): name is T =>
	(names as ReadonlySet<string>).has(name);

const unsupported = (construct: string) => ({ kind: 'unsupported', construct }) as const;
const UNDEFINED = { kind: 'literal', value: null } as const;
const read = (name: string): SemanticExpression => ({ kind: 'read', name });
const member = (object: SemanticExpression, property: string): SemanticExpression => ({
	kind: 'member',
	object,
	property,
});
/** What a defaulted name holds: its default applies when no value (undefined, which native values spell null) is passed. */
const orDefault = (name: string, value: Node): SemanticExpression => ({
	kind: 'logical',
	operator: '??',
	left: read(name),
	right: expressionTreeOf(value),
});

/** A function's parameter names, or null when one is not a plain name. */
function plainParameters({ params }: FunctionNode): string[] | null {
	const names = params.flatMap((parameter) =>
		parameter.type === 'Identifier' ? [parameter.name] : [],
	);
	return names.length === params.length ? names : null;
}

function lambdaOf(node: FunctionExpressionNode): SemanticExpression {
	const parameters = plainParameters(node);
	if (node.async || !parameters) return unsupported('a function with a pattern or async parameters');
	if (!node.body || node.body.type === 'BlockStatement')
		return unsupported('a function with a block body');
	return { kind: 'lambda', parameters, body: expressionTreeOf(node.body) };
}

/** A function passed to `new` or a bare-name call (a promise executor, a timer callback) with its statements. */
function functionValueOf(node: FunctionExpressionNode): SemanticExpression {
	const parameters = plainParameters(node);
	if (node.async || node.generator || !parameters)
		return unsupported('a function with a pattern, async or generator parameters');
	const { body } = node;
	return {
		kind: 'function',
		parameters,
		body:
			body?.type === 'BlockStatement'
				? functionStatementsOf(body)
				: body?.type === 'CallExpression' && body.callee.type === 'Identifier'
					? [expressionStatementOf(body)]
					: [{ kind: 'return', value: expressionTreeOf(body) }],
	};
}

const callArgumentsOf = (args: Argument[]) =>
	args.map((argument) =>
		isFunctionExpressionNode(argument) ? functionValueOf(argument) : expressionTreeOf(argument),
	);

const hasSpread = (args: Argument[]) => args.some(({ type }) => type === 'SpreadElement');

type NamePath = { readonly name: string; readonly path: ReadonlyArray<string> };

/** `a.b.c` as its root name and member path, or null for anything else. */
function memberPath(node: Node): NamePath | null {
	if (node.type === 'Identifier') return { name: node.name, path: [] };
	const property = node.type === 'MemberExpression' && propertyName(node);
	if (!property) return null;
	const object = memberPath(node.object);
	return object && { name: object.name, path: [...object.path, property] };
}

const writtenPath = ({ name, path }: NamePath) => [name, ...path].join('.');

/**
 * Whether a member read is at or after a `?.` of its chain (`a?.b`, the `.c` of `a?.b.c`): JavaScript ends the whole
 * chain with undefined at a nullish link. A parenthesized chain (`(a?.b).c`) is its own chain and ends that walk.
 */
function inOptionalChain(node: Node): boolean {
	let link = node;
	while (link.type === 'MemberExpression' || link.type === 'CallExpression') {
		if (link.optional) return true;
		link = link.type === 'MemberExpression' ? link.object : link.callee;
	}
	return false;
}

/** A template value, test or assigned value as a tree a native host evaluates; names are the component's bindings. */
export function expressionTreeOf(node: Maybe<Node>): SemanticExpression {
	if (!node) return unsupported('a missing expression');
	switch (node.type) {
		case 'ParenthesizedExpression':
		case 'JSXExpressionContainer':
		case 'ChainExpression':
		case 'TSAsExpression':
		case 'TSSatisfiesExpression':
		case 'TSNonNullExpression':
		case 'TSTypeAssertion':
			return expressionTreeOf(node.expression);
		case 'Identifier':
			return node.name === 'undefined'
				? { kind: 'literal', value: null, undefined: true }
				: read(node.name);
		case 'Literal':
			return typeof node.value === 'bigint' || node.value instanceof RegExp
				? unsupported('a regular expression or bigint literal')
				: { kind: 'literal', value: node.value };
		case 'TemplateLiteral': {
			const expressions = node.expressions.map(expressionTreeOf);
			return {
				kind: 'template',
				parts: node.quasis.flatMap(({ value }, index) => [
					value.cooked ?? '',
					...expressions.slice(index, index + 1),
				]),
			};
		}
		case 'UnaryExpression':
			return isIn(UNARY, node.operator)
				? { kind: 'unary', operator: node.operator, value: expressionTreeOf(node.argument) }
				: unsupported(`the \`${node.operator}\` operator`);
		case 'BinaryExpression': {
			const { left, operator, right } = node;
			if (operator === 'instanceof')
				return right.type === 'Identifier' && ELEMENT_TYPES.has(right.name)
					? { kind: 'instanceof', value: expressionTreeOf(left), type: right.name }
					: unsupported('`instanceof` of something other than an element type');
			return isIn(BINARY, operator)
				? { kind: 'binary', operator, left: expressionTreeOf(left), right: expressionTreeOf(right) }
				: unsupported(`the \`${operator}\` operator`);
		}
		case 'LogicalExpression':
			return isIn(LOGICAL, node.operator)
				? {
						kind: 'logical',
						operator: node.operator,
						left: expressionTreeOf(node.left),
						right: expressionTreeOf(node.right),
					}
				: unsupported(`the \`${node.operator}\` operator`);
		case 'ConditionalExpression':
			return {
				kind: 'conditional',
				test: expressionTreeOf(node.test),
				consequent: expressionTreeOf(node.consequent),
				alternate: expressionTreeOf(node.alternate),
			};
		case 'MemberExpression':
			return memberReadOf(node);
		case 'CallExpression':
			return callOf(node);
		case 'AwaitExpression':
			return { kind: 'await', value: expressionTreeOf(node.argument) };
		case 'NewExpression': {
			const { callee, arguments: args } = node;
			if (callee.type !== 'Identifier' || hasSpread(args))
				return unsupported('a `new` of something other than a name');
			// `new Date()` is a call the native build answers by name.
			return callee.name === 'Date'
				? { kind: 'call', callee: 'new Date', arguments: args.map(expressionTreeOf) }
				: { kind: 'new', callee: callee.name, arguments: callArgumentsOf(args) };
		}
		case 'ArrowFunctionExpression':
		case 'FunctionExpression':
			return unsupported('a function value');
		case 'ArrayExpression':
			return {
				kind: 'array',
				items: node.elements.map((element) =>
					element?.type === 'SpreadElement'
						? { spread: true, value: expressionTreeOf(element.argument) }
						: {
								spread: false,
								value: element ? expressionTreeOf(element) : { ...UNDEFINED, undefined: true },
							},
				),
			};
		case 'ObjectExpression':
			return objectOf(node);
		default:
			return unsupported(`a ${node.type}`);
	}
}

function memberReadOf(node: MemberExpression): SemanticExpression {
	const { computed, object, property: key } = node;
	const index =
		is.NumericLiteral(key) && Number.isInteger(key.value) ? String(key.value) : undefined;
	const property = computed ? index : propertyName(node);
	if (property !== undefined)
		return {
			...member(expressionTreeOf(object), property),
			...(inOptionalChain(node) ? { optional: true } : {}),
		};
	return computed && key.type !== 'Literal'
		? { kind: 'index', object: expressionTreeOf(object), index: expressionTreeOf(key) }
		: unsupported('a computed member read');
}

function callOf({ callee, arguments: args }: CallExpression): SemanticExpression {
	const path = memberPath(callee);
	const name = path && writtenPath(path);
	if (name && BUILTINS.has(name))
		return { kind: 'call', callee: name, arguments: args.map(expressionTreeOf) };
	const method = callee.type === 'MemberExpression' && propertyName(callee);
	if (method)
		return {
			kind: 'method',
			method,
			object: expressionTreeOf(callee.object),
			arguments: args.map((argument) =>
				argument.type === 'ArrowFunctionExpression'
					? lambdaOf(argument)
					: expressionTreeOf(argument),
			),
		};
	return callee.type === 'Identifier' && !hasSpread(args)
		? { kind: 'apply', callee: callee.name, arguments: callArgumentsOf(args) }
		: unsupported(`a call to \`${name ?? 'a computed function'}\``);
}

function objectOf(node: ObjectExpression): SemanticExpression {
	const entries: (readonly [string, SemanticExpression])[] = [];
	const parts: SemanticExpression[] = [];
	for (const property of node.properties) {
		if (property.type === 'SpreadElement') {
			if (entries.length > 0) parts.push({ kind: 'object', entries: entries.splice(0) });
			parts.push(expressionTreeOf(property.argument));
			continue;
		}
		const { key } = property;
		const name =
			key.type === 'Identifier' ? key.name : is.StringLiteral(key) ? key.value : undefined;
		if (property.computed || property.kind !== 'init' || name === undefined)
			return unsupported('an object with a spread, computed key or method');
		entries.push([name, expressionTreeOf(property.value)]);
	}
	if (parts.length === 0) return { kind: 'object', entries };
	if (entries.length > 0) parts.push({ kind: 'object', entries });
	return { kind: 'merge', parts };
}

const assignTo = ({ name, path }: NamePath, value: SemanticExpression) =>
	({
		kind: 'assign',
		target: name,
		...(path.length > 0 ? { path } : {}),
		value,
	}) as const;

const readOf = ({ name, path }: NamePath): SemanticExpression => path.reduce(member, read(name));

function statementOf(expression: Maybe<Node>): SemanticHandlerStatement {
	switch (expression?.type) {
		case undefined:
			return unsupported('a statement other than an expression');
		case 'ParenthesizedExpression':
		case 'ChainExpression':
			return statementOf(expression.expression);
		case 'AwaitExpression':
			return { kind: 'await', value: expressionTreeOf(expression.argument) };
		case 'UpdateExpression': {
			const target = memberPath(expression.argument);
			return target
				? assignTo(target, {
						kind: 'binary',
						operator: expression.operator === '--' ? '-' : '+',
						left: { kind: 'unary', operator: '+', value: readOf(target) },
						right: { kind: 'literal', value: 1 },
					})
				: unsupported('an update of something other than a name or member');
		}
		case 'AssignmentExpression': {
			const target = memberPath(expression.left);
			if (!target) return unsupported('an assignment to something other than a name or member');
			const value = expressionTreeOf(expression.right);
			if (expression.operator === '=') return assignTo(target, value);
			const operator = COMPOUND[expression.operator];
			return operator
				? assignTo(target, { kind: 'binary', operator, left: readOf(target), right: value })
				: unsupported(`the \`${expression.operator}\` assignment`);
		}
		case 'CallExpression': {
			const call = callStatementOf(expression);
			if (call) return call;
		}
	}
	const tree = expressionTreeOf(expression);
	return tree.kind === 'unsupported' ? tree : unsupported('an expression statement');
}

function callStatementOf(call: CallExpression): SemanticHandlerStatement | null {
	const { callee } = call;
	const args = call.arguments.map(expressionTreeOf);
	const passed = args.length > 0 ? { arguments: args } : {};
	const target = memberPath(callee);
	if (target)
		return BUILTINS.has(writtenPath(target))
			? null
			: {
					kind: 'invoke',
					name: target.name,
					...(target.path.length > 0 ? { path: target.path } : {}),
					...passed,
					...(inOptionalChain(call) ? { optional: true } : {}),
				};
	const method = callee.type === 'MemberExpression' && propertyName(callee);
	if (!method) return null;
	return {
		kind: 'method-call',
		object: expressionTreeOf(callee.object),
		method,
		...passed,
		...(call.optional || callee.optional ? { optional: true } : {}),
	};
}

type NamedValue = readonly [name: string, value: SemanticExpression];

/** The names a pattern gives a value and the member each reads; none for a default, a rest or a computed key. */
function namesOf(pattern: BindingPattern, value: SemanticExpression): NamedValue[] {
	switch (pattern.type) {
		case 'Identifier':
			return [[pattern.name, value]];
		case 'ArrayPattern':
			return pattern.elements.flatMap((element, index): NamedValue[] =>
				element?.type === 'Identifier' ? [[element.name, member(value, String(index))]] : [],
			);
		case 'ObjectPattern':
			return pattern.properties.flatMap((property): NamedValue[] =>
				property.type === 'Property' &&
				!property.computed &&
				property.key.type === 'Identifier' &&
				property.value.type === 'Identifier'
					? [[property.value.name, member(value, property.key.name)]]
					: [],
			);
		default:
			return [];
	}
}

/** `const a = x` and `const { a, b: c } = x` as names and values, or the construct no native build binds. */
function constBindingsOf({ declarations, kind }: VariableDeclaration): NamedValue[] | string {
	if (kind !== 'const') return `a \`${kind}\` declaration`;
	const bindings: NamedValue[] = [];
	for (const { id, init } of declarations) {
		if (id.type !== 'Identifier' && id.type !== 'ObjectPattern') return 'an array destructuring';
		const names = namesOf(id, expressionTreeOf(init));
		if (id.type === 'ObjectPattern' && names.length < id.properties.length)
			return 'a destructuring with a default, rest or computed key';
		bindings.push(...names);
	}
	return bindings;
}

const blockOf = (block: Maybe<BlockStatement>): SemanticHandlerStatement[] =>
	(block?.body ?? []).flatMap((inner) => blockStatementsOf(inner, true));

function blockStatementsOf(statement: Maybe<Node>, inList = false): SemanticHandlerStatement[] {
	if (!statement) return [];
	switch (statement.type) {
		case 'EmptyStatement':
			return [];
		case 'BlockStatement': {
			const declaration =
				inList && statement.body.find((inner) => inner.type === 'VariableDeclaration');
			return declaration
				? [unsupported(`a \`${declaration.kind}\` inside a bare block`)]
				: blockOf(statement);
		}
		case 'VariableDeclaration': {
			const bindings = constBindingsOf(statement);
			return typeof bindings === 'string'
				? [unsupported(bindings)]
				: bindings.map(([name, value]) => ({ kind: 'const', name, value }));
		}
		case 'ExpressionStatement':
			return [statementOf(statement.expression)];
		case 'ReturnStatement': {
			const { argument } = statement;
			if (!argument) return [{ kind: 'return' }];
			const inner = argument.type === 'ChainExpression' ? argument.expression : argument;
			// `return f()` runs the call as a statement; its value is known only to a caller that drops it.
			return inner.type === 'CallExpression'
				? [
						statementOf(argument),
						{ kind: 'return', value: unsupported("a returned call's value") },
					]
				: [{ kind: 'return', value: expressionTreeOf(argument) }];
		}
		case 'IfStatement':
			return [
				{
					kind: 'if',
					test: expressionTreeOf(statement.test),
					whenTrue: blockStatementsOf(statement.consequent),
					whenFalse: blockStatementsOf(statement.alternate),
				},
			];
		case 'TryStatement': {
			const { block, handler, finalizer } = statement;
			const param = handler?.param;
			if (param && param.type !== 'Identifier')
				return [unsupported('a `catch` with a destructured error')];
			return [
				{
					kind: 'try',
					body: blockOf(block),
					...(param ? { catchName: param.name } : {}),
					...(handler ? { handler: blockOf(handler.body) } : {}),
					finalizer: blockOf(finalizer),
				},
			];
		}
		default:
			return [unsupported(`a ${statement.type}`)];
	}
}

/** Whether `name` is read in `tree` where it means the outer binding (not a lambda parameter or `let` of that name). */
function readsName(tree: SemanticExpression, name: string): boolean {
	switch (tree.kind) {
		case 'read':
			return tree.name === name;
		case 'literal':
		case 'unsupported':
			return false;
		case 'unary':
		case 'instanceof':
		case 'await':
			return readsName(tree.value, name);
		case 'binary':
		case 'logical':
			return readsName(tree.left, name) || readsName(tree.right, name);
		case 'conditional':
			return [tree.test, tree.consequent, tree.alternate].some((part) =>
				readsName(part, name),
			);
		case 'template':
			return tree.parts.some((part) => typeof part !== 'string' && readsName(part, name));
		case 'member':
			return readsName(tree.object, name);
		case 'index':
			return readsName(tree.object, name) || readsName(tree.index, name);
		case 'call':
		case 'apply':
		case 'new':
			return tree.arguments.some((argument) => readsName(argument, name));
		case 'function':
			return !tree.parameters.includes(name);
		case 'method':
			return (
				readsName(tree.object, name) ||
				tree.arguments.some((argument) => readsName(argument, name))
			);
		case 'array':
			return tree.items.some((item) => readsName(item.value, name));
		case 'object':
			return tree.entries.some(([, value]) => readsName(value, name));
		case 'merge':
			return tree.parts.some((part) => readsName(part, name));
		case 'lambda':
			return !tree.parameters.includes(name) && readsName(tree.body, name);
		case 'let':
			return (
				readsName(tree.value, name) || (tree.name !== name && readsName(tree.body, name))
			);
	}
}

/**
 * A computed's statements as one tree, `after` being what the statements following their block give: `const` is a
 * `let`, `if` a conditional, `return` its value and falling off the end `undefined`.
 */
function returnChainOf(
	statements: ReadonlyArray<Node>,
	after: SemanticExpression,
): SemanticExpression {
	const [first, ...rest] = statements;
	if (!first) return after;
	const branch = (node: Node | null, otherwise: SemanticExpression) =>
		node
			? returnChainOf(node.type === 'BlockStatement' ? node.body : [node], otherwise)
			: otherwise;
	switch (first.type) {
		case 'EmptyStatement':
			return returnChainOf(rest, after);
		case 'ReturnStatement':
			return first.argument ? expressionTreeOf(first.argument) : UNDEFINED;
		case 'BlockStatement':
			return branch(first, returnChainOf(rest, after));
		case 'IfStatement': {
			const otherwise = returnChainOf(rest, after);
			return {
				kind: 'conditional',
				test: expressionTreeOf(first.test),
				consequent: branch(first.consequent, otherwise),
				alternate: branch(first.alternate, otherwise),
			};
		}
		case 'VariableDeclaration': {
			const bindings = constBindingsOf(first);
			if (typeof bindings === 'string') return unsupported(bindings);
			if (bindings.some(([name]) => readsName(after, name)))
				return unsupported('a `const` that hides a name read after its block');
			return bindings.reduceRight<SemanticExpression>(
				(body, [name, value]) => ({ kind: 'let', name, value, body }),
				returnChainOf(rest, after),
			);
		}
		default:
			return unsupported(`a ${first.type}`);
	}
}

/** `for (let i = 0; i < list.length; i++)` (or `i += 1`, `++i`) as its index name and list. */
function countedLoopOf({
	init,
	test,
	update,
}: ForStatement): { name: string; over: SemanticExpression } | undefined {
	if (init?.type !== 'VariableDeclaration' || init.kind !== 'let') return undefined;
	const [declarator, ...more] = init.declarations;
	if (more.length > 0 || declarator?.id.type !== 'Identifier') return undefined;
	const isNumber = (node: Maybe<Node>, value: number) =>
		is.NumericLiteral(node) && node.value === value;
	if (!isNumber(declarator.init, 0)) return undefined;
	const { name } = declarator.id;
	const isName = (node: Node) => node.type === 'Identifier' && node.name === name;
	if (
		test?.type !== 'BinaryExpression' ||
		test.operator !== '<' ||
		!isName(test.left) ||
		test.right.type !== 'MemberExpression' ||
		propertyName(test.right) !== 'length'
	)
		return undefined;
	const steps =
		update?.type === 'UpdateExpression'
			? update.operator === '++' && isName(update.argument)
			: update?.type === 'AssignmentExpression' &&
				update.operator === '+=' &&
				isName(update.left) &&
				isNumber(update.right, 1);
	return steps ? { name, over: expressionTreeOf(test.right.object) } : undefined;
}

/** A module function's statements as a native build evaluates them; anything else names its construct. */
function functionStatementsOf(statement: Maybe<Node>): SemanticFunctionStatement[] {
	if (!statement) return [];
	switch (statement.type) {
		case 'EmptyStatement':
			return [];
		case 'BlockStatement':
			return statement.body.flatMap(functionStatementsOf);
		case 'ReturnStatement':
			return [
				{
					kind: 'return',
					value: statement.argument ? expressionTreeOf(statement.argument) : UNDEFINED,
				},
			];
		case 'IfStatement':
			return [
				{
					kind: 'if',
					test: expressionTreeOf(statement.test),
					whenTrue: functionStatementsOf(statement.consequent),
					whenFalse: functionStatementsOf(statement.alternate),
				},
			];
		case 'VariableDeclaration':
			if (statement.kind !== 'const' && statement.kind !== 'let')
				return [unsupported(`a \`${statement.kind}\` declaration`)];
			return statement.declarations.map(({ id, init }) =>
				id.type === 'Identifier'
					? { kind: 'let', name: id.name, value: init ? expressionTreeOf(init) : UNDEFINED }
					: unsupported('a destructuring declaration'),
			);
		case 'ForOfStatement': {
			const { left } = statement;
			const [declarator, ...more] = left.type === 'VariableDeclaration' ? left.declarations : [];
			if (statement.await || more.length > 0 || declarator?.id.type !== 'Identifier')
				return [unsupported('a `for...of` loop that does not declare one name')];
			return [
				{
					kind: 'each',
					name: declarator.id.name,
					list: expressionTreeOf(statement.right),
					body: functionStatementsOf(statement.body),
				},
			];
		}
		case 'ForStatement': {
			const counted = countedLoopOf(statement);
			return [
				counted
					? { kind: 'count', ...counted, body: functionStatementsOf(statement.body) }
					: unsupported("a `for` loop other than over an array's indices"),
			];
		}
		case 'ExpressionStatement':
			return [expressionStatementOf(statement.expression)];
		default:
			return [unsupported(`a ${statement.type}`)];
	}
}

function expressionStatementOf(expression: Expression): SemanticFunctionStatement {
	if (expression.type === 'AssignmentExpression' || expression.type === 'UpdateExpression') {
		const write = statementOf(expression);
		return write.kind === 'assign' && !write.path
			? { kind: 'set', name: write.target, value: write.value }
			: unsupported('a write to something other than a local');
	}
	if (expression.type === 'CallExpression' && !hasSpread(expression.arguments)) {
		const callee = memberPath(expression.callee);
		const [value, ...rest] = expression.arguments;
		if (callee?.path.length === 0)
			return {
				kind: 'call',
				callee: callee.name,
				arguments: callArgumentsOf(expression.arguments),
			};
		if (callee?.path.length === 1 && callee.path[0] === 'push' && value && rest.length === 0)
			return { kind: 'push', name: callee.name, value: expressionTreeOf(value) };
	}
	return unsupported('an expression statement other than a write to a local or `push`');
}

/** A module-level function's parameters and statements; a defaulted parameter starts the body as `let p = p ?? default`. */
function functionBodyOf(node: FunctionNode): SemanticModuleFunction['native'] {
	const parameters: string[] = [];
	const defaults: SemanticFunctionStatement[] = [];
	for (const parameter of node.params) {
		const target = parameter.type === 'AssignmentPattern' ? parameter.left : parameter;
		if (target.type !== 'Identifier')
			return {
				parameters,
				statements: [unsupported('a function with a pattern or rest parameter')],
			};
		parameters.push(target.name);
		if (parameter.type === 'AssignmentPattern')
			defaults.push({
				kind: 'let',
				name: target.name,
				value: orDefault(target.name, parameter.right),
			});
	}
	if (node.async || node.generator)
		return { parameters, statements: [unsupported('an async or generator function')] };
	return {
		parameters,
		statements: [
			...defaults,
			...(node.body?.type === 'BlockStatement'
				? functionStatementsOf(node.body)
				: [{ kind: 'return', value: expressionTreeOf(node.body) } as const]),
		],
	};
}

/** A handler's body as statements a native host runs: assignments, calls, `const`, `if` and bare `return`, each value a tree. */
function handlerStatementsOf(node: Node): SemanticHandlerStatement[] | undefined {
	if (!isFunctionNode(node)) return undefined;
	const defaults = node.params.flatMap((parameter): SemanticHandlerStatement[] =>
		parameter.type === 'AssignmentPattern' && parameter.left.type === 'Identifier'
			? [
					{
						kind: 'const',
						name: parameter.left.name,
						value: orDefault(parameter.left.name, parameter.right),
					},
				]
			: [],
	);
	return [
		...defaults,
		...(node.body?.type === 'BlockStatement'
			? blockStatementsOf(node.body)
			: [statementOf(node.body)]),
	];
}

/** A component's prop defaults, rest spread, `state()` initializers and the writes its body makes while rendering. */
function componentNativeFactsOf(
	node: FunctionNode,
	isFrameworkCall: (call: CallExpression, api: 'state') => boolean,
): SemanticComponentNativeFacts {
	const propDefaults: Record<string, SemanticExpression> = {};
	let restProp: string | undefined;
	const [pattern] = node.params;
	for (const property of pattern?.type === 'ObjectPattern' ? pattern.properties : []) {
		if (property.type === 'RestElement') {
			if (property.argument.type === 'Identifier') restProp = property.argument.name;
		} else if (
			property.value.type === 'AssignmentPattern' &&
			property.value.left.type === 'Identifier'
		)
			propDefaults[property.value.left.name] = expressionTreeOf(property.value.right);
	}
	const stateInitializers: Record<string, SemanticExpression> = {};
	const renderStatements: SemanticHandlerStatement[] = [];
	const locals: Record<string, SemanticExpression> = {};
	const body = node.body && tsrxNode(node.body);
	for (const statement of body && 'body' in body && Array.isArray(body.body) ? body.body : []) {
		if (statement.type === 'VariableDeclaration') {
			for (const { id, init } of statement.declarations) {
				if (!init) continue;
				if (
					id.type === 'Identifier' &&
					init.type === 'CallExpression' &&
					isFrameworkCall(init, 'state')
				)
					stateInitializers[id.name] = expressionTreeOf(init.arguments[0]);
				else if (statement.kind === 'const')
					Object.assign(locals, Object.fromEntries(namesOf(id, expressionTreeOf(init))));
			}
			continue;
		}
		if (statement.type !== 'ExpressionStatement') continue;
		const { expression } = statement;
		if (expression.type.startsWith('JSX')) continue;
		// `void name;` (marking a prop used) reads a name and does nothing else, so rendering has nothing to run for it.
		const voided =
			expression.type === 'UnaryExpression' && expression.operator === 'void'
				? expression.argument.type
				: undefined;
		if (voided === 'Identifier' || voided === 'Literal') continue;
		renderStatements.push(statementOf(expression));
	}
	return {
		propDefaults,
		...(restProp ? { restProp } : {}),
		stateInitializers,
		renderStatements,
		...(Object.keys(locals).length > 0 ? { locals } : {}),
	};
}

/** The names each top-level declaration is exported by (`export const`, `export function`, `export { name as alias }`). */
function localExportNames(statements: ReadonlyArray<ProgramStatement>): Map<string, string[]> {
	const exportNames = new Map<string, string[]>();
	const add = (local: string | null, name: string | null) => {
		if (local && name) exportNames.set(local, [...(exportNames.get(local) ?? []), name]);
	};
	const addDeclared = (id: Maybe<Node>) => add(getIdentifierName(id), getIdentifierName(id));
	for (const statement of statements) {
		if (statement.type === 'ExportDefaultDeclaration')
			add(getIdentifierName(statement.declaration), 'default');
		if (statement.type !== 'ExportNamedDeclaration' || statement.source) continue;
		const { declaration } = statement;
		if (declaration && 'id' in declaration) addDeclared(declaration.id);
		for (const { local, exported } of statement.specifiers)
			add(
				getIdentifierName(local),
				exported.type === 'Literal' ? exported.value : exported.name,
			);
		if (declaration?.type === 'VariableDeclaration')
			for (const { id } of declaration.declarations) addDeclared(id);
	}
	return exportNames;
}

/** Each top-level function that is not a component, with the names it is exported by, for a native build to inline. */
function moduleFunctionsOf(
	statements: ReadonlyArray<ProgramStatement>,
	functions: ReadonlyMap<string, FunctionNode>,
): SemanticModuleFunction[] {
	const exportNames = localExportNames(statements);
	return [...functions].map(([name, node]) => {
		const effects = node.async || node.generator ? undefined : handlerStatementsOf(node);
		return {
			name,
			exportNames: exportNames.get(name) ?? [],
			native: functionBodyOf(node),
			...(effects ? { effects } : {}),
			returns: returnsOf(node),
		};
	});
}

/** Each top-level `const` no statement of the module writes through, as a tree, for a native build to read by name. */
function moduleConstantsOf(
	statements: ReadonlyArray<ProgramStatement>,
	mutated: ReadonlySet<string>,
	filename: string,
): SemanticModuleConstant[] {
	const exportNames = localExportNames(statements);
	const constants: SemanticModuleConstant[] = [];
	for (const statement of statements) {
		const declaration = declarationOf(statement);
		if (declaration.type !== 'VariableDeclaration' || declaration.kind !== 'const') continue;
		for (const declarator of declaration.declarations) {
			if (!declarator.init) continue;
			const value = expressionTreeOf(declarator.init);
			// An empty set's members change through its methods, which a native build keeps as one cell; the binding never does.
			const emptySet =
				value.kind === 'new' &&
				(value.callee === 'Set' || value.callee === 'WeakSet') &&
				value.arguments.length === 0;
			for (const [name, read] of namesOf(declarator.id, value)) {
				if (mutated.has(name) && !emptySet) continue;
				constants.push({
					name,
					exportNames: exportNames.get(name) ?? [],
					value: read,
					span: sourceSpan(declarator, filename),
				});
			}
		}
	}
	return constants;
}

/** A computed's function as one tree: its block's statements, or its expression body; none without a body. */
function computedValueOf(fn: Node): SemanticExpression | undefined {
	if (!isFunctionNode(fn) || !fn.body) return undefined;
	return fn.body.type === 'BlockStatement'
		? returnChainOf(fn.body.body, UNDEFINED)
		: expressionTreeOf(fn.body);
}

/** A `@switch`'s arm tests as `discriminant === test`; the `@default` arm has none. */
const switchArmTestsOf = (
	discriminant: Expression,
	cases: ReadonlyArray<SwitchCase>,
): ReadonlyArray<SemanticExpression | null> =>
	cases.map(
		({ test }) =>
			test && {
				kind: 'binary',
				operator: '===',
				left: expressionTreeOf(discriminant),
				right: expressionTreeOf(test),
			},
	);

/** An `@if` chain's arm tests in order, then none for its `@else` when it has one. */
const ifArmTestsOf = (
	tests: ReadonlyArray<Node>,
	hasElse: boolean,
): ReadonlyArray<SemanticExpression | null> => [
	...tests.map(expressionTreeOf),
	...(hasElse ? [null] : []),
];

/** A callback's parameter names in order; a destructured one is `''`. */
const parameterNamesOf = (node: Node): ReadonlyArray<string> =>
	isFunctionNode(node)
		? node.params.map((parameter) => {
				const named = parameter.type === 'AssignmentPattern' ? parameter.left : parameter;
				return named.type === 'Identifier' ? named.name : '';
			})
		: [];

/** What a native build passes as `nativeFacts`; nothing else imports this module. */
export const NATIVE_FACT_COLLECTORS: NativeFactCollectors = {
	expression: expressionTreeOf,
	computedValue: computedValueOf,
	returns: returnsOf,
	functionBody: functionBodyOf,
	moduleFunctions: moduleFunctionsOf,
	moduleConstants: moduleConstantsOf,
	switchArmTests: switchArmTestsOf,
	ifArmTests: ifArmTestsOf,
	parameterNames: parameterNamesOf,
	handlerStatements: handlerStatementsOf,
	component: componentNativeFactsOf,
};
