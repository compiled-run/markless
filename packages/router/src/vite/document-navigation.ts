import { isEventAttribute } from '@markless/compiler';
import {
	walk,
	type AliasMap,
	type JSXElement,
	type JSXOpeningElement,
	type Node,
	type SourceFile,
	type WalkContext,
} from '@markless/yuku/yuku';
import type { JSXStyleElement } from '@markless/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import { jsxName, parseSource } from './tsrx-ast.ts';
import { HEAD_TEXT_CHARS } from './fragment-navigation.ts';
import { DOCUMENT_STORAGE_ADVICE, documentHandlersMessage } from './runtime/document-handlers.ts';

// 'document' = route changes need a fresh server document because the shell
// renders from the request URL; 'client' = the shell is the same on every route.
export type DocumentNavigation = 'client' | 'document';

type FunctionNode = AliasMap['Function'];
type TextElement = JSXElement | JSXStyleElement;

// Props the router passes Document that never vary by route.
const ROUTE_INVARIANT_DOCUMENT_PROPS = new Set(['children']);

export function documentNavigationFor(source: string | undefined): DocumentNavigation {
	if (source === undefined) return 'client';
	let file: SourceFile;
	try {
		file = parseSource(source, 'document.tsui');
	} catch {
		return 'document';
	}
	if (file.exports.some(({ name }) => name === '__marklessRouterHtmlAttributes'))
		return 'document';
	const component = defaultExportedFunction(file);
	return component && readsOnlyRouteInvariantProps(component.params) ? 'client' : 'document';
}

/** Whether the Document's head may carry an inline script or style long enough to be worth naming in a page fetch. */
export function documentHeadCarriesText(source: string | undefined): boolean {
	if (source === undefined) return false;
	let file: SourceFile;
	try {
		file = parseSource(source, 'document.tsui');
	} catch {
		return true;
	}
	const heads: JSXElement[] = [];
	walk(file.program, {
		JSXElement(element, context) {
			if (tagOf(element) !== 'head') return;
			heads.push(element);
			context.skip();
		},
	});
	return heads.length === 0 || heads.some(carriesText);
}

/** Whether the Document draws a `<title>` in its head on every page, whatever the page is. */
export function documentHasTitle(source: string | undefined): boolean {
	if (source === undefined) return false;
	let file: SourceFile;
	try {
		file = parseSource(source, 'document.tsui');
	} catch {
		return false;
	}
	const component = defaultExportedFunction(file);
	if (!component) return false;
	let found = false;
	walk(component, {
		JSXElement(element, context) {
			if (tagOf(element) !== 'title' || !alwaysInHead(element, component, file)) return;
			found = true;
			context.stop();
		},
	});
	return found;
}

function alwaysInHead(title: JSXElement, component: FunctionNode, file: SourceFile): boolean {
	let inHead = false;
	for (let node = file.parentOf(title); node; node = file.parentOf(node)) {
		if (node === component) return inHead;
		if (node.type === 'JSXElement') {
			const tag = tagOf(node);
			inHead ||= tag === 'head';
			// Another component decides for itself whether its children are drawn.
			if (!inHead) return false;
		} else if (!ALWAYS_DRAWN.has(node.type)) return false;
	}
	return false;
}

const ALWAYS_DRAWN: ReadonlySet<string> = new Set([
	'JSXFragment',
	'JSXCodeBlock',
	'ParenthesizedExpression',
]);

function carriesText(head: JSXElement): boolean {
	let found = false;
	const visit = (element: TextElement, context: WalkContext) => {
		if (element === head) return;
		const tag = tagOf(element);
		if (tag === 'script' || tag === 'style') {
			found ||= writesText(element);
			context.skip();
		} else found ||= tag === undefined || /^[A-Z]/.test(tag);
		if (found) context.stop();
	};
	walk(head, { JSXElement: visit, JSXStyleElement: visit });
	return found;
}

function writesText({ openingElement, children }: TextElement): boolean {
	return (
		openingElement.attributes.some(
			(attribute) =>
				attribute.type === 'JSXSpreadAttribute' ||
				WRITES_CONTENT.has(jsxName(attribute.name) ?? ''),
		) ||
		// A script's {value} is raw text here.
		children.some((child) => child.type !== 'JSXText' || child.value.includes('{')) ||
		children.reduce(
			(length, child) => length + (child.type === 'JSXText' ? child.value.length : 0),
			0,
		) >= HEAD_TEXT_CHARS
	);
}

const WRITES_CONTENT = new Set(['innerHTML', 'textContent', 'children']);

function tagOf({ openingElement }: { readonly openingElement: JSXOpeningElement }) {
	return jsxName(openingElement.name);
}

// The router serves only the Document's HTML, so a handler written on it would never run.
export function documentHandlerError(source: string | undefined, id: string): string | undefined {
	if (source === undefined) return undefined;
	let file: SourceFile;
	try {
		file = parseSource(source, 'document.tsui');
	} catch {
		return undefined;
	}
	const found = firstHandlerAttribute(file);
	if (!found) return undefined;
	return documentHandlersMessage(`${id} sets ${found.attribute} on <${found.tag}>`);
}

/** What the build says about a storage() call in the Document, which makes every page answer 500. */
export function documentStorageWarning(source: string | undefined, name: string): string | undefined {
	if (source === undefined) return undefined;
	let file: SourceFile;
	try {
		file = parseSource(source, 'document.tsui');
	} catch {
		return undefined;
	}
	const call = firstStorageCall(file);
	if (!call) return undefined;
	const before = source.slice(0, call.start).split('\n');
	const place = `${name}:${before.length}:${before.at(-1)!.length + 1}`;
	return [
		`MARKLESS_ROUTER_DOCUMENT_STORAGE_UNSUPPORTED ${place}: storage() in ${name} makes every page answer 500 "Internal Server Error". The router serves only the document's HTML and never wires it in the browser.`,
		DOCUMENT_STORAGE_ADVICE,
		'https://markless.dev/errors/MARKLESS_ROUTER_DOCUMENT_STORAGE_UNSUPPORTED',
	].join('\n  ');
}

function firstStorageCall(file: SourceFile): Node | undefined {
	for (const statement of file.program.body) {
		if (
			statement.type !== 'ImportDeclaration' ||
			statement.source.value !== '@markless/core'
		)
			continue;
		for (const specifier of statement.specifiers) {
			if (specifier.type !== 'ImportSpecifier') continue;
			const { imported, local } = specifier;
			if ((imported.type === 'Identifier' ? imported.name : imported.value) !== 'storage')
				continue;
			for (const { node } of file.bindingOf(local)?.references ?? []) {
				const parent = file.parentOf(node);
				if (parent?.type === 'CallExpression' && parent.callee === node) return parent;
			}
		}
	}
	return undefined;
}

function firstHandlerAttribute(
	file: SourceFile,
): { readonly attribute: string; readonly tag: string } | undefined {
	let found: { readonly attribute: string; readonly tag: string } | undefined;
	walk(file.program, {
		JSXAttribute(node, context) {
			const attribute = jsxName(node.name);
			if (
				attribute === undefined ||
				!(isEventAttribute(attribute) || attribute === 'attach')
			) {
				context.skip();
				return;
			}
			const tag = context
				.ancestors()
				.map((ancestor) => ('openingElement' in ancestor ? tagOf(ancestor) : undefined))
				.findLast((name) => name !== undefined);
			found = { attribute, tag: tag ?? '' };
			context.stop();
		},
	});
	return found;
}

function readsOnlyRouteInvariantProps([param, ...rest]: FunctionNode['params']): boolean {
	if (!param) return true;
	const pattern = param.type === 'AssignmentPattern' ? param.left : param;
	if (rest.length > 0 || pattern.type !== 'ObjectPattern') return false;
	return pattern.properties.every((property) => {
		if (property.type !== 'Property' || property.computed) return false;
		const { key } = property;
		const name = key.type === 'Identifier' ? key.name : is.StringLiteral(key) && key.value;
		return typeof name === 'string' && ROUTE_INVARIANT_DOCUMENT_PROPS.has(name);
	});
}

function defaultExportedFunction(file: SourceFile): FunctionNode | undefined {
	const exported = file.program.body.find((node) => node.type === 'ExportDefaultDeclaration');
	const value = unwrap(exported?.declaration);
	if (value?.type !== 'Identifier') return is.Function(value) ? value : undefined;
	const name = file.referenceOf(value)?.binding?.declarations[0];
	const declaration = name && file.parentOf(name);
	const held =
		declaration?.type === 'VariableDeclarator' ? unwrap(declaration.init) : declaration;
	return is.Function(held) ? held : undefined;
}
