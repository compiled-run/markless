import { isEventAttribute } from '@markless/compiler';
import { parseTsrxModule } from './tsrx-ast.ts';
import { HEAD_TEXT_CHARS } from './fragment-navigation.ts';
import { documentHandlersMessage } from './runtime/document-handlers.ts';

// 'document' = route changes need a fresh server document because the shell
// renders from the request URL; 'client' = the shell is the same on every route.
export type DocumentNavigation = 'client' | 'document';

type Node = {
	readonly type?: string;
	readonly [key: string]: unknown;
};

// Props the router passes Document that never vary by route.
const ROUTE_INVARIANT_DOCUMENT_PROPS = new Set(['children']);

export function documentNavigationFor(source: string | undefined): DocumentNavigation {
	if (source === undefined) return 'client';
	let program: Node;
	try {
		program = parseTsrxModule(source);
	} catch {
		return 'document';
	}
	const body = nodes(program.body);
	if (body.some(exportsHtmlAttributesHook)) return 'document';
	const component = defaultExportedFunction(body);
	if (!component) return 'document';
	return readsOnlyRouteInvariantProps(nodes(component.params)) ? 'client' : 'document';
}

/** Whether the Document's head may carry an inline script or style long enough to be worth naming in a page fetch. */
export function documentHeadCarriesText(source: string | undefined): boolean {
	if (source === undefined) return false;
	let program: Node;
	try {
		program = parseTsrxModule(source);
	} catch {
		return true;
	}
	const heads = elementsNamed(program, 'head');
	return heads.length === 0 || heads.some((head) => carriesText(head.children));
}

function elementsNamed(value: unknown, tag: string): Node[] {
	if (Array.isArray(value)) return value.flatMap((item) => elementsNamed(item, tag));
	const current = node(value);
	if (!current) return [];
	if (tagOf(current) === tag) return [current];
	return childValues(current).flatMap((child) => elementsNamed(child, tag));
}

function carriesText(value: unknown): boolean {
	if (Array.isArray(value)) return value.some(carriesText);
	const current = node(value);
	if (!current) return false;
	const tag = tagOf(current);
	if (current.type === 'JSXElement' && (tag === undefined || /^[A-Z]/.test(tag))) return true;
	if (tag !== 'script' && tag !== 'style') return childValues(current).some(carriesText);
	const attributes = nodes(node(current.openingElement)?.attributes);
	if (attributes.some((attribute) => WRITES_CONTENT.has(String(node(attribute.name)?.name ?? '...'))))
		return true;
	const children = nodes(current.children);
	// A script's {value} is raw text here.
	return (
		children.some((child) => child.type !== 'JSXText' || String(child.value).includes('{')) ||
		children.reduce((length, child) => length + String(child.value).length, 0) >= HEAD_TEXT_CHARS
	);
}

const WRITES_CONTENT = new Set(['innerHTML', 'textContent', 'children', '...']);

function tagOf(element: Node): string | undefined {
	const name = node(node(element.openingElement)?.name)?.name;
	return typeof name === 'string' ? name : undefined;
}

function childValues(current: Node): unknown[] {
	return Object.entries(current)
		.filter(([key]) => key !== 'loc' && key !== 'range' && key !== 'metadata')
		.map(([, child]) => child);
}

// The router serves only the Document's HTML, so a handler written on it would never run.
export function documentHandlerError(source: string | undefined, id: string): string | undefined {
	if (source === undefined) return undefined;
	let program: Node;
	try {
		program = parseTsrxModule(source);
	} catch {
		return undefined;
	}
	const found = firstHandlerAttribute(program);
	if (!found) return undefined;
	return documentHandlersMessage(`${id} sets ${found.attribute} on <${found.tag}>`);
}

function firstHandlerAttribute(
	value: unknown,
	tag = '',
): { readonly attribute: string; readonly tag: string } | undefined {
	if (Array.isArray(value)) {
		for (const item of value) {
			const found = firstHandlerAttribute(item, tag);
			if (found) return found;
		}
		return undefined;
	}
	const current = node(value);
	if (!current) return undefined;
	if (current.type === 'JSXAttribute') {
		const name = node(current.name)?.name;
		return typeof name === 'string' && (isEventAttribute(name) || name === 'attach')
			? { attribute: name, tag }
			: undefined;
	}
	const opening = node(current.openingElement);
	const elementName = node(opening?.name)?.name;
	const nextTag = typeof elementName === 'string' ? elementName : tag;
	for (const [key, child] of Object.entries(current)) {
		if (key === 'loc' || key === 'range' || key === 'metadata') continue;
		const found = firstHandlerAttribute(child, nextTag);
		if (found) return found;
	}
	return undefined;
}

function readsOnlyRouteInvariantProps(params: readonly Node[]): boolean {
	if (params.length === 0) return true;
	if (params.length > 1) return false;
	const [param] = params;
	const pattern = param?.type === 'AssignmentPattern' ? node(param.left) : param;
	if (pattern?.type !== 'ObjectPattern') return false;
	return nodes(pattern.properties).every((property) => {
		if (property.type !== 'Property' || property.computed === true) return false;
		const key = node(property.key);
		const name = key?.type === 'Identifier' ? key.name : key?.value;
		return typeof name === 'string' && ROUTE_INVARIANT_DOCUMENT_PROPS.has(name);
	});
}

function defaultExportedFunction(body: readonly Node[]): Node | undefined {
	const exported = node(body.find((statement) => statement.type === 'ExportDefaultDeclaration'));
	const declaration = node(exported?.declaration);
	if (isFunction(declaration)) return declaration;
	if (declaration?.type !== 'Identifier') return undefined;
	const name = declaration.name;
	for (const statement of body) {
		const local =
			statement.type === 'ExportNamedDeclaration' ? node(statement.declaration) : statement;
		if (local?.type === 'FunctionDeclaration' && node(local.id)?.name === name) return local;
		if (local?.type !== 'VariableDeclaration') continue;
		for (const declarator of nodes(local.declarations)) {
			if (node(declarator.id)?.name !== name) continue;
			const init = node(declarator.init);
			return isFunction(init) ? init : undefined;
		}
	}
	return undefined;
}

function exportsHtmlAttributesHook(statement: Node): boolean {
	if (statement.type !== 'ExportNamedDeclaration') return false;
	const declaration = node(statement.declaration);
	const declaredNames = [
		node(declaration?.id)?.name,
		...nodes(declaration?.declarations).map((declarator) => node(declarator.id)?.name),
		...nodes(statement.specifiers).map((specifier) => node(specifier.exported)?.name),
	];
	return declaredNames.includes('__marklessRouterHtmlAttributes');
}

function isFunction(value: Node | undefined): boolean {
	return (
		value?.type === 'FunctionDeclaration' ||
		value?.type === 'FunctionExpression' ||
		value?.type === 'ArrowFunctionExpression'
	);
}

function node(value: unknown): Node | undefined {
	return typeof value === 'object' && value !== null ? (value as Node) : undefined;
}

function nodes(value: unknown): Node[] {
	return Array.isArray(value) ? (value.filter((item) => node(item)) as Node[]) : [];
}
