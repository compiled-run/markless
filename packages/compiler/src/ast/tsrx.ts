import type {
	JSXAttribute,
	JSXAttributeItem,
	JSXElement,
	JSXElementName,
	JSXExpressionContainer,
	JSXSpreadAttribute,
	Literal,
	JSXText,
	Node,
} from 'yuku';
import type { JSXCodeBlock, JSXStyleElement } from '@tsrx/yuku';
import {
	asNodes,
	getIdentifierName,
	isFunctionExpressionNode,
	type AnyNode,
	type FunctionNode,
} from './nodes.ts';

export type ElementNode = JSXElement | JSXStyleElement;
/** A static name, or the `{expr}` of a dynamic tag. */
export type ElementTagNode = JSXElementName | JSXExpressionContainer;

/** A field Yuku types by JavaScript's grammar, as any node: TSRX puts its own there too, such as a function's `@{ }` body. */
export const tsrxNode = (node: Node): Node => node;

// Spread attributes carry no name node; callers that iterate named attributes
// must branch on this before reading `attribute.name`.
export function isSpreadAttribute(node: JSXAttributeItem): node is JSXSpreadAttribute;
export function isSpreadAttribute(node: AnyNode): boolean;
export function isSpreadAttribute(node: JSXAttributeItem | AnyNode): boolean {
	return node.type === 'JSXSpreadAttribute';
}

export type ComponentFunction = { readonly node: FunctionNode; readonly name: string };

/** The `@{ }` body of a function, or null for one that renders nothing. */
export function codeBlockOf(fn: FunctionNode): JSXCodeBlock | null {
	const body = fn.body && tsrxNode(fn.body);
	return body?.type === 'JSXCodeBlock' ? body : null;
}

// Host decision (TSRX defers component recognition to the host): Markless
// treats these module statements as components — function declarations, and
// const/let declarations whose initializer is an arrow or function expression
// with a TSRX @{...} body. The name comes from the declaration or declarator.
export function getComponentFunction(statement: Node): ComponentFunction | null;
export function getComponentFunction(
	statement: AnyNode,
): { readonly node: AnyNode; readonly name: string } | null;
export function getComponentFunction(statement: Node | AnyNode): unknown {
	const node = statement as Node;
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
		// Only TSRX-producing bodies count; plain helper arrows stay helpers.
		return name && isFunctionExpressionNode(init) && codeBlockOf(init)
			? { node: init, name }
			: null;
	}

	return null;
}

export function getElementTagNode(node: ElementNode): ElementTagNode;
export function getElementTagNode(node: AnyNode): AnyNode | undefined;
export function getElementTagNode(node: ElementNode | AnyNode): unknown {
	return (node as Partial<ElementNode>).openingElement?.name;
}

// Dynamic tags author the tag position as an expression container:
// <{expr}>...</{expr}>. Returns the tag expression, or undefined for a
// statically named element.
export function getDynamicTagExpression(node: ElementNode): Node | undefined;
export function getDynamicTagExpression(node: AnyNode): AnyNode | undefined;
export function getDynamicTagExpression(node: ElementNode | AnyNode): Node | AnyNode | undefined {
	const name = getElementTagNode(node as AnyNode);
	// Only true expression containers are dynamic tags; member-expression
	// names (<ui.Row />) are component references, not runtime tag values.
	return name?.type === 'JSXExpressionContainer' ? (name.expression as AnyNode) : undefined;
}

export function getElementTagName(node: ElementNode | AnyNode): string | null {
	const name = getElementTagNode(node as ElementNode) as ElementTagNode | undefined;
	return getIdentifierName(name) ?? memberTagName(name);
}

// <checkbox.root />: the authored dotted path is the component's name.
function memberTagName(node: Node | undefined): string | null {
	if (node?.type !== 'JSXMemberExpression') return null;
	const objectName = getIdentifierName(node.object) ?? memberTagName(node.object);
	return objectName ? `${objectName}.${node.property.name}` : null;
}

// True when a template subtree contains only host elements, static text, and
// expression children — the shapes SSR string emission can render without
// component, control-flow, or style handling. Used to gate repeat rows and
// @empty branches, whose element counts must be statically known.
export function isPlainHostTemplateNode(input: Node | AnyNode): boolean {
	const node = input as Node;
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
export function markupInterpolationExpression(node: Node): Node | undefined;
export function markupInterpolationExpression(node: AnyNode): AnyNode | undefined;
export function markupInterpolationExpression(input: Node | AnyNode): unknown {
	const node = input as Node;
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

export function getElementAttributes(node: ElementNode): JSXAttributeItem[];
export function getElementAttributes(node: AnyNode): AnyNode[];
export function getElementAttributes(node: ElementNode | AnyNode): unknown[] {
	return asNodes((node as Partial<ElementNode>).openingElement?.attributes);
}

type AttributeValue = JSXAttribute['value'] | undefined;

export function unwrapExpressionContainer(node: AttributeValue): Node | undefined;
export function unwrapExpressionContainer(node: AnyNode | undefined): AnyNode | undefined;
export function unwrapExpressionContainer(node: AttributeValue | AnyNode): unknown {
	const value = node as AttributeValue;
	return value?.type === 'JSXExpressionContainer' ? value.expression : value;
}

export function isHostTagName(name: string): boolean {
	// Dotted tags are components at any case.
	if (isMemberTagName(name)) return false;
	return name.length > 0 && name[0] === name[0].toLowerCase();
}

export function isStaticTextNode(node: Node): node is JSXText | Literal;
export function isStaticTextNode(node: AnyNode): boolean;
export function isStaticTextNode(node: Node | AnyNode): boolean {
	return node.type === 'JSXText' || node.type === 'Literal';
}

// Text a fragment root can hold directly: static text, or a {...} whose value is a literal and never changes.
export function isConstantTextNode(node: Node | AnyNode): boolean {
	return isStaticTextNode(node as AnyNode) || literalContainerText(node) !== null;
}

/** The text a `{"literal"}` child always renders, or null when the child is not a literal container. */
export function literalContainerText(input: Node | AnyNode): string | null {
	const node = input as Node;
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

export function staticTextValue(input: Node | AnyNode): string {
	const node = input as Node;
	if (node.type === 'JSXText') return jsxTextValue(node.value);
	return node.type === 'Literal' && typeof node.value === 'string' ? node.value : '';
}

export function trimmedStaticTextValue(node: Node | AnyNode): string {
	return staticTextValue(node).trim();
}

export function isIgnorableStaticTextNode(node: Node | AnyNode): boolean {
	return isStaticTextNode(node as AnyNode) && !staticTextValue(node);
}

export function isIgnorableJsxTextNode(node: Node | AnyNode): boolean {
	return node.type === 'JSXText' && staticTextValue(node) === '';
}

export function escapeHtml(value: string): string {
	return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function escapeAttribute(value: string): string {
	return escapeHtml(value).replaceAll('"', '&quot;');
}
