// Which list a value is, or is an item of: followed through the names, array methods and files between the two.
import type { Binding, Node, SourceFile } from '@markless/yuku/yuku';
import { is } from '@markless/yuku/yuku/utils';
import { findAll } from './js-ast.ts';
import { moduleSemantics } from './passes/semantic-graph/shared-ast.ts';

export type ListsHost = {
	/** The list this node makes, by a name equal for the same list everywhere. */
	listAt(module: SourceFile, node: Node): string | undefined;
	/** The module an import of this one leads to, or nothing where its code is not read. */
	imported(module: SourceFile, specifier: string): Promise<SourceFile | undefined>;
};

/** A tag that names an item of a list instead of a component. */
export type ItemTag = {
	readonly list: string;
	readonly name: string;
	readonly element: Node;
	/** Whether the item can be `undefined`, as the result of a `find` can. */
	readonly mayBeMissing: boolean;
	/** What the tag is given, in the words of an error. */
	readonly given: readonly string[];
	/** An item in a lowercase tag, which is an HTML element and draws nothing of the item. */
	readonly lowercase: boolean;
};

type Found = { readonly list: string; readonly item: boolean; readonly mayBeMissing: boolean };
/** `nothing` is `undefined` or `null` itself, and `itself` a value made from the name being followed. */
type Followed = Found | 'nothing' | 'itself' | undefined;

const CORE = '@markless/core';
const SAME_LIST = new Set(['filter', 'slice', 'sort', 'toSorted', 'reverse', 'toReversed']);
const ONE_ITEM = new Set(['find', 'findLast', 'at']);
/** The methods that put values in a list, and the argument their values start at. */
const PUTS_IN = new Map([['push', 0], ['unshift', 0], ['splice', 2], ['fill', 0]]);

/** The tags of a module that draw an item of a list the host knows. */
export async function itemTags(source: string, filename: string, host: ListsHost): Promise<ItemTag[]> {
	const module = moduleSemantics(source, filename);
	const tags: ItemTag[] = [];
	for (const element of findAll(module.program, 'JSXElement')) {
		if (element.type !== 'JSXElement') continue;
		const { name, attributes } = element.openingElement;
		if (name.type !== 'JSXIdentifier') continue;
		const binding = module.scopeOf(element).lookup(name.name);
		const isComponentName = module.referenceOf(name) !== null;
		if (!binding || !holdsValue(module, binding)) continue;
		const given = [
			...attributes.map((each) =>
				each.type === 'JSXAttribute' && each.name.type === 'JSXIdentifier' ? `\`${each.name.name}\`` : 'spread props',
			),
			...(element.children.some((child) => child.type !== 'JSXText' || child.value.trim() !== '') ? ['children'] : []),
		];
		// `<article class="wide">` beside an item called `article` is the element; an empty one can only be meant as the item.
		if (!isComponentName && given.length > 0) continue;
		const found = await followBinding(module, binding, host, new Set());
		if (!isFound(found) || !found.item) continue;
		tags.push({
			list: found.list,
			name: name.name,
			element,
			mayBeMissing: found.mayBeMissing,
			given,
			lowercase: !isComponentName,
		});
	}
	return tags;
}

const isFound = (found: Followed): found is Found => typeof found === 'object';

/** Whether a name can hold an item: a variable of the module's own. */
function holdsValue(module: SourceFile, binding: Binding): boolean {
	const [name] = binding.declarations;
	return !binding.import && !!name && !is.Function(module.parentOf(name)) && module.parentOf(name)?.type !== 'ClassDeclaration';
}

async function followBinding(
	module: SourceFile,
	binding: Binding,
	host: ListsHost,
	passed: ReadonlySet<Binding>,
): Promise<Followed> {
	if (passed.has(binding)) return 'itself';
	const on = new Set([...passed, binding]);
	if (binding.import) {
		const { specifier, name, kind, typeOnly } = binding.import;
		return typeOnly || kind !== 'named' || !name
			? undefined
			: followExport(await host.imported(module, specifier), name, host, on);
	}
	const [name, ...others] = binding.declarations;
	if (!name || others.length > 0) return undefined;
	const values = [await followDeclared(module, name, host, on)];
	for (const { node, isWrite } of binding.references) {
		if (!isWrite) continue;
		const write = module.parentOf(node);
		values.push(
			write?.type === 'AssignmentExpression' && write.operator === '=' && write.left === node
				? await follow(module, write.right, host, on)
				: undefined,
		);
	}
	for (const value of valuesPutIn(module, binding)) values.push(await followPutIn(module, value, host, on));
	return oneOf(values);
}

/** What is put in the list a variable holds, by its own name or by another name for the same list. */
function valuesPutIn(module: SourceFile, binding: Binding, seen = new Set<Binding>()): readonly Node[] {
	if (seen.has(binding)) return [];
	seen.add(binding);
	return binding.references.flatMap(({ node }) => {
		const holder = module.parentOf(node);
		const other = holder?.type === 'VariableDeclarator' && holder.init === node ? module.bindingOf(holder.id) : null;
		return other ? valuesPutIn(module, other, seen) : valuesPutInAt(module, node);
	});
}

/** What `list[0] = value` and `list.push(value)` put in the list the name holds. */
function valuesPutInAt(module: SourceFile, name: Node): readonly Node[] {
	const member = module.parentOf(name);
	if (member?.type !== 'MemberExpression' || member.object !== name) return [];
	const use = module.parentOf(member);
	if (use?.type === 'AssignmentExpression' && use.left === member) return member.computed ? [use.right] : [];
	if (use?.type !== 'CallExpression' || use.callee !== member || member.property.type !== 'Identifier') return [];
	const from = member.computed ? undefined : PUTS_IN.get(member.property.name);
	return from === undefined ? [] : use.arguments.slice(from, member.property.name === 'fill' ? 1 : undefined);
}

async function followPutIn(module: SourceFile, value: Node, host: ListsHost, on: ReadonlySet<Binding>): Promise<Followed> {
	if (value.type === 'SpreadElement') return follow(module, value.argument, host, on);
	const found = await follow(module, value, host, on);
	if (found === 'itself') return found;
	return isFound(found) && found.item ? { ...found, item: false } : undefined;
}

async function followDeclared(module: SourceFile, name: Node, host: ListsHost, on: ReadonlySet<Binding>): Promise<Followed> {
	const declarator = module.parentOf(name);
	if (declarator?.type === 'ArrayPattern') {
		const holder = module.parentOf(declarator);
		if (holder?.type !== 'VariableDeclarator' || !holder.init) return undefined;
		return itemOf(await follow(module, holder.init, host, on), true);
	}
	if (declarator?.type !== 'VariableDeclarator' || declarator.id !== name) return undefined;
	const declaration = module.parentOf(declarator);
	const loop = declaration && module.parentOf(declaration);
	if ((loop?.type === 'JSXForExpression' || loop?.type === 'ForOfStatement') && loop.left === declaration)
		return itemOf(await follow(module, loop.right, host, on), false);
	return declarator.init ? follow(module, declarator.init, host, on) : 'nothing';
}

async function followExport(
	module: SourceFile | undefined,
	name: string,
	host: ListsHost,
	on: ReadonlySet<Binding>,
	seen: Array<readonly [SourceFile, string]> = [],
): Promise<Followed> {
	// Files that export everything of each other lead back here.
	if (!module || seen.some(([file, asked]) => file === module && asked === name)) return undefined;
	seen.push([module, name]);
	for (const each of module.exports) {
		if (each.typeOnly || each.name !== name) continue;
		if (each.local) return followBinding(module, each.local, host, on);
		return each.kind === 'reExport' && each.specifier && each.fromName
			? followExport(await host.imported(module, each.specifier), each.fromName, host, on, seen)
			: undefined;
	}
	for (const { kind, specifier } of module.exports) {
		if (kind !== 'star' || !specifier) continue;
		const found = await followExport(await host.imported(module, specifier), name, host, on, seen);
		if (found) return found;
	}
	return undefined;
}

async function follow(module: SourceFile, node: Node, host: ListsHost, on: ReadonlySet<Binding>): Promise<Followed> {
	const list = host.listAt(module, node);
	if (list !== undefined) return { list, item: false, mayBeMissing: false };
	if (is.Wrapper(node) || node.type === 'ChainExpression') return follow(module, node.expression, host, on);
	switch (node.type) {
		case 'Identifier': {
			const binding = module.referenceOf(node)?.binding;
			if (!binding) return node.name === 'undefined' ? 'nothing' : undefined;
			return followBinding(module, binding, host, on);
		}
		case 'Literal':
			return node.value === null ? 'nothing' : undefined;
		case 'ConditionalExpression':
			return oneOf([await follow(module, node.consequent, host, on), await follow(module, node.alternate, host, on)]);
		case 'LogicalExpression':
			return node.operator === '&&'
				? undefined
				: oneOf([await follow(module, node.left, host, on), await follow(module, node.right, host, on)]);
		case 'ArrayExpression': {
			if (node.elements.length === 0) return 'nothing';
			const held: Followed[] = [];
			for (const each of node.elements) held.push(each ? await followPutIn(module, each, host, on) : undefined);
			return listOnly(oneOf(held));
		}
		case 'MemberExpression':
			return node.computed && !is.StringLiteral(node.property)
				? itemOf(await follow(module, node.object, host, on), true)
				: undefined;
		case 'CallExpression':
			return followCall(module, node, host, on);
		default:
			return undefined;
	}
}

async function followCall(
	module: SourceFile,
	{ callee, arguments: [first] }: Extract<Node, { type: 'CallExpression' }>,
	host: ListsHost,
	on: ReadonlySet<Binding>,
): Promise<Followed> {
	if (callee.type === 'Identifier') {
		const made = module.referenceOf(callee)?.binding?.import;
		if (made?.specifier !== CORE) return undefined;
		if (made.name === 'state') return first ? follow(module, first, host, on) : 'nothing';
		if (made.name !== 'computed' || first?.type !== 'ArrowFunctionExpression' || first.async) return undefined;
		const { body } = first;
		if (body.type !== 'BlockStatement') return follow(module, body, host, on);
		const returned = findAll(body, 'ReturnStatement').filter(
			(each) => [...module.scopeOf(each).ancestors()].find(({ kind }) => kind === 'function')?.node === first,
		);
		const values: Followed[] = [];
		for (const each of returned)
			if (each.type === 'ReturnStatement') values.push(each.argument ? await follow(module, each.argument, host, on) : 'nothing');
		// Without a `return` at its end the function can run past the others.
		if (body.body.at(-1)?.type !== 'ReturnStatement') values.push('nothing');
		return oneOf(values);
	}
	if (callee.type !== 'MemberExpression' || callee.computed || callee.property.type !== 'Identifier') return undefined;
	const method = callee.property.name;
	if (!SAME_LIST.has(method) && !ONE_ITEM.has(method)) return undefined;
	const of = await follow(module, callee.object, host, on);
	return SAME_LIST.has(method) ? listOnly(of) : itemOf(of, true);
}

const listOnly = (of: Followed): Followed => (of === 'itself' || (isFound(of) && !of.item) ? of : undefined);

const itemOf = (of: Followed, mayBeMissing: boolean): Followed =>
	of === 'itself' ? of : isFound(of) && !of.item ? { list: of.list, item: true, mayBeMissing: mayBeMissing || of.mayBeMissing } : undefined;

/** What a value is that can be any of these: known only when every one of them is the same list, or an item of it. */
function oneOf(values: readonly Followed[]): Followed {
	const known = values.filter((each) => each !== 'itself');
	if (values.length > 0 && known.length === 0) return 'itself';
	const [first, ...rest] = known.filter(isFound);
	if (!first || known.includes(undefined)) return undefined;
	if (rest.some(({ list, item }) => list !== first.list || item !== first.item)) return undefined;
	return { ...first, mayBeMissing: known.includes('nothing') || [first, ...rest].some((each) => each.mayBeMissing) };
}
