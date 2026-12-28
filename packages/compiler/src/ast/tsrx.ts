import type {
	ImportDeclaration,
	JSXAttribute,
	JSXAttributeItem,
	JSXElement,
	JSXElementName,
	JSXExpressionContainer,
	JSXSpreadAttribute,
	Literal,
	JSXText,
	Node,
	Program,
	ProgramStatement,
} from '@markless/yuku/yuku';
import type { JSXCodeBlock, JSXStyleElement } from '@markless/yuku';
import {
	getIdentifierName,
	isFunctionExpressionNode,
	type FunctionNode,
} from './nodes.ts';

export type ElementNode = JSXElement | JSXStyleElement;
/** A static name, or the `{expr}` of a dynamic tag. */
export type ElementTagNode = JSXElementName | JSXExpressionContainer;

/** A field Yuku types by JavaScript's grammar, as any node: TSUI puts its own there too, such as a function's `@{ }` body. */
export const tsrxNode = (node: Node): Node => node;

/** The module an import names, or null for the TSUI submodule of `import { load } from server`. */
export function importedModule(statement: ImportDeclaration): string | null {
	const source = tsrxNode(statement.source);
	return source.type === 'Literal' && typeof source.value === 'string' ? source.value : null;
}

// Spread attributes carry no name node; callers that iterate named attributes
// must branch on this before reading `attribute.name`.
export function isSpreadAttribute(node: JSXAttributeItem): node is JSXSpreadAttribute {
	return node.type === 'JSXSpreadAttribute';
}

export type ComponentFunction = { readonly node: FunctionNode; readonly name: string };

/** The `@{ }` body of a function, or null for one that renders nothing. */
export function codeBlockOf(fn: FunctionNode): JSXCodeBlock | null {
	const body = fn.body && tsrxNode(fn.body);
	return body?.type === 'JSXCodeBlock' ? body : null;
}

// Host decision (TSUI defers component recognition to the host): Markless
// treats these module statements as components — function declarations, and
// const/let declarations whose initializer is an arrow or function expression
// with a TSUI @{...} body. The name comes from the declaration or declarator.
export function getComponentFunction(node: Node): ComponentFunction | null {
	const declaration =
		node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration'
			? node.declaration
			: node;

	if (declaration?.type === 'FunctionDeclaration') {
		const name = getIdentifierName(declaration.id);
		return name && codeBlockOf(declaration) ? { node: declaration, name } : null;
	}

	if (declaration?.type === 'VariableDeclaration') {
		const [declarator] = declaration.declarations;
		const name = getIdentifierName(declarator?.id);
		const init = declarator?.init;
		// Only TSUI-producing bodies count; plain helper arrows stay helpers.
		return name && isFunctionExpressionNode(init) && codeBlockOf(init)
			? { node: init, name }
			: null;
	}

	return null;
}

export type ModuleComponent = ComponentFunction & {
	readonly block: JSXCodeBlock;
	readonly statement: ProgramStatement;
};

/** The components a module declares, in source order. */
export function moduleComponents(program: Program): ModuleComponent[] {
	return program.body.flatMap((statement) => {
		const component = getComponentFunction(statement);
		const block = component && codeBlockOf(component.node);
		return block ? [{ ...component, block, statement }] : [];
	});
}

/** What a module statement declares, exported or not; the statement itself when it declares nothing. */
export const declarationOf = (statement: ProgramStatement): ProgramStatement =>
	statement.type === 'ExportNamedDeclaration' ? (statement.declaration ?? statement) : statement;

export const getElementTagNode = (node: ElementNode): ElementTagNode => node.openingElement.name;

// Dynamic tags author the tag position as an expression container:
// <{expr}>...</{expr}>. Returns the tag expression, or undefined for a
// statically named element.
export function getDynamicTagExpression(node: ElementNode): Node | undefined {
	const name = getElementTagNode(node);
	// Only true expression containers are dynamic tags; member-expression
	// names (<ui.Row />) are component references, not runtime tag values.
	return name.type === 'JSXExpressionContainer' ? name.expression : undefined;
}

export function getElementTagName(node: ElementNode): string | null {
	const name = getElementTagNode(node);
	return getIdentifierName(name) ?? memberTagName(name);
}

// <checkbox.root />: the authored dotted path is the component's name.
function memberTagName(node: Node): string | null {
	if (node.type !== 'JSXMemberExpression') return null;
	const objectName = getIdentifierName(node.object) ?? memberTagName(node.object);
	return objectName ? `${objectName}.${node.property.name}` : null;
}

// True when a template subtree contains only host elements, static text, and
// expression children — the shapes SSR string emission can render without
// component, control-flow, or style handling. Used to gate repeat rows and
// @empty branches, whose element counts must be statically known.
export function isPlainHostTemplateNode(node: Node): boolean {
	if (isStaticTextNode(node)) return true;
	if (node.type === 'JSXExpressionContainer' || node.type === 'JSXStyleElement') return true;
	if (node.type !== 'JSXElement') return false;
	const tagName = getElementTagName(node);
	if (!tagName || !isHostTagName(tagName)) return false;
	return node.children.every(
		(child) => isIgnorableJsxTextNode(child) || isPlainHostTemplateNode(child),
	);
}

// A bare `{expr}` written where markup takes statements - an @if/@switch arm,
// a @for row, a @try arm - parses as a block holding one expression statement,
// not as an expression container. Only call this in those statement positions:
// an arrow handler body `() => { count++ }` has the identical shape and is a
// real block.
export function markupInterpolationExpression(node: Node): Node | undefined {
	if (node.type !== 'BlockStatement' || node.body.length !== 1) return undefined;
	const [statement] = node.body;
	return statement?.type === 'ExpressionStatement' ? statement.expression : undefined;
}

export function isMemberTagName(name: string): boolean {
	return name.includes('.');
}

// `checkbox` in `checkbox.root`: the binding that must resolve.
export function memberTagRootName(name: string): string {
	return name.split('.')[0] ?? name;
}

export function memberTagPropertyPath(name: string): ReadonlyArray<string> {
	return name.split('.').slice(1);
}

export const getElementAttributes = (node: ElementNode): JSXAttributeItem[] =>
	node.openingElement.attributes;

export function unwrapExpressionContainer(
	value: JSXAttribute['value'] | undefined,
): Node | undefined {
	return value?.type === 'JSXExpressionContainer' ? value.expression : (value ?? undefined);
}

export function isHostTagName(name: string): boolean {
	// Dotted tags are components at any case.
	if (isMemberTagName(name)) return false;
	return name.length > 0 && name[0] === name[0].toLowerCase();
}

export function isStaticTextNode(node: Node): node is JSXText | Literal {
	return node.type === 'JSXText' || node.type === 'Literal';
}

// Text a fragment root can hold directly: static text, or a {...} whose value is a literal and never changes.
export function isConstantTextNode(node: Node): boolean {
	return isStaticTextNode(node) || literalContainerText(node) !== null;
}

/** The text a `{"literal"}` child always renders, or null when the child is not a literal container. */
export function literalContainerText(node: Node): string | null {
	if (node.type !== 'JSXExpressionContainer') return null;
	const { expression } = node;
	if (expression.type === 'Literal')
		return typeof expression.value === 'string' || typeof expression.value === 'number'
			? String(expression.value)
			: null;
	if (expression.type !== 'TemplateLiteral' || expression.expressions.length > 0) return null;
	return expression.quasis[0]?.value.cooked ?? null;
}

// JSX text rule, as Babel's cleanJSXElementLiteralChild: whitespace holding a line break is layout, same-line whitespace is content.
export function jsxTextValue(value: string): string {
	const lines = value.split(/\r\n|\n|\r/);
	let lastNonEmptyLine = 0;
	for (let index = 0; index < lines.length; index += 1) {
		if (/[^ \t]/.test(lines[index]!)) lastNonEmptyLine = index;
	}
	let text = '';
	for (let index = 0; index < lines.length; index += 1) {
		let line = lines[index]!.replace(/\t/g, ' ');
		if (index > 0) line = line.replace(/^ +/, '');
		if (index < lines.length - 1) line = line.replace(/ +$/, '');
		if (!line) continue;
		text += index === lastNonEmptyLine ? line : `${line} `;
	}
	return text;
}

export function staticTextValue(node: Node): string {
	if (node.type === 'JSXText') return jsxTextValue(node.value);
	return node.type === 'Literal' && typeof node.value === 'string' ? node.value : '';
}

export function trimmedStaticTextValue(node: Node): string {
	return staticTextValue(node).trim();
}

export function isIgnorableStaticTextNode(node: Node): boolean {
	return isStaticTextNode(node) && !staticTextValue(node);
}

export function isIgnorableJsxTextNode(node: Node): boolean {
	return node.type === 'JSXText' && staticTextValue(node) === '';
}

export function escapeHtml(value: string): string {
	return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function escapeAttribute(value: string): string {
	return escapeHtml(value).replaceAll('"', '&quot;');
}

export const attributeName = (attribute: JSXAttributeItem): string | null =>
	isSpreadAttribute(attribute) ? null : getIdentifierName(attribute.name);

const INPUT_LIMITS: ReadonlySet<string | null> = new Set(['type', 'min', 'max', 'step']);

/** An input cuts a value off at the limits it has when the value arrives, so its value comes after the limits written behind it, up to the next spread. */
export function limitsBeforeValue<T>(items: ReadonlyArray<T>, nameOf: (item: T) => string | null): ReadonlyArray<T> {
	const value = items.findIndex((item) => nameOf(item) === 'value');
	const spread = items.findIndex((item, index) => index > value && nameOf(item) === null);
	const limit = items.findLastIndex(
		(item, index) => (spread < 0 || index < spread) && INPUT_LIMITS.has(nameOf(item)),
	);
	return value < 0 || limit < value
		? items
		: [...items.slice(0, value), ...items.slice(value + 1, limit + 1), items[value]!, ...items.slice(limit + 1)];
}
