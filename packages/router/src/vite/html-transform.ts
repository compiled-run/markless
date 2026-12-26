/**
 * Users write one document boundary with <Html> for SSR and CSR. SSR needs
 * those attributes before Markless renders the page, so this transform extracts
 * root <Html> props into a helper while runtime Html stays children-only.
 */

import type { Plugin } from 'vite';
import type {
	ArrowFunctionExpression,
	FunctionExpression,
	JSXAttribute,
	JSXElement,
	JSXSpreadAttribute,
	Node,
	SourceFile,
	Span,
} from '@markless/yuku/yuku';
import { unwrap } from '@markless/yuku/yuku/utils';
import { jsxName, parseSource } from './tsrx-ast.ts';

const HELPER = '__marklessRouterHtmlAttributes';
const SAFE_GLOBALS = new Set(['String', 'Number', 'Boolean', 'Math', 'JSON']);
const DOCUMENT_FILE_LABEL = 'document.tsx or document.jsx';
const DOCUMENT_FILE_FILTER = /(?:^|\/)document\.[tj]sx(?:$|\?)/;

type DocumentFunction = ArrowFunctionExpression | FunctionExpression;

export function htmlTransformPlugin(): Plugin {
	return {
		name: 'markless-router:html',
		transform: {
			order: 'pre',
			filter: {
				id: DOCUMENT_FILE_FILTER,
			},
			handler(code, id) {
				return transformHtmlSource(code, parseSource(code, id));
			},
		},
	};
}

export function transformHtmlSource(code: string, file: SourceFile) {
	const fn = findDefaultDocumentFunction(file);
	const [props] = fn.params;
	const propsSource = props ? slice(code, props) : '';
	const html = findReturnedHtml(fn);
	const attrs = html.openingElement.attributes.map((attr) => htmlAttr(code, file, fn, attr));

	const body = attrs.length
		? `{\n${attrs.map(([name, value]) => `    ${JSON.stringify(name)}: ${value}`).join(',\n')}\n  }`
		: '{}';
	const helper = `export function ${HELPER}(${propsSource}) {\n  return ${body};\n}\n`;

	return code.endsWith('\n') ? `${code}\n${helper}` : `${code}\n\n${helper}`;
}

function findDefaultDocumentFunction(file: SourceFile): DocumentFunction {
	for (const statement of file.program.body) {
		if (statement.type !== 'ExportDefaultDeclaration') continue;
		const declaration = unwrap(statement.declaration);
		if (
			declaration.type === 'ArrowFunctionExpression' ||
			declaration.type === 'FunctionExpression'
		)
			return declaration;
	}

	fail(
		`MarklessRouter could not find the document function. ${DOCUMENT_FILE_LABEL} must default export \`() => <Html>...</Html>\`.`,
	);
}

function findReturnedHtml(fn: DocumentFunction): JSXElement {
	const body = unwrap(fn.body);
	const returned =
		body?.type === 'BlockStatement'
			? unwrap(body.body.find((item) => item.type === 'ReturnStatement')?.argument)
			: body;

	if (returned?.type !== 'JSXElement') {
		fail(
			`MarklessRouter expected ${DOCUMENT_FILE_LABEL} to return <Html> at the top level. Wrap your document shell in \`<Html>...</Html>\`.`,
		);
	}

	if (jsxName(returned.openingElement.name) !== 'Html') {
		fail(
			`MarklessRouter expected ${DOCUMENT_FILE_LABEL} to return <Html> at the top level. Put <head> and <body> inside \`<Html>...</Html>\`.`,
		);
	}

	return returned;
}

function htmlAttr(
	code: string,
	file: SourceFile,
	fn: DocumentFunction,
	attr: JSXAttribute | JSXSpreadAttribute,
) {
	if (attr.type === 'JSXSpreadAttribute') {
		fail(
			'MarklessRouter does not support spreading props onto <Html> yet. Write each html attribute directly, like `<Html lang="en">`.',
		);
	}

	const name = jsxName(attr.name);
	if (!name) {
		fail(
			'MarklessRouter found an unsupported <Html> attribute name. Use plain html attributes like `lang`, `class`, or `data-theme`.',
		);
	}

	const { value } = attr;
	if (!value) {
		return [name, 'true'] as const;
	}

	if (value.type === 'Literal') {
		return [name, JSON.stringify(value.value)] as const;
	}

	if (value.type !== 'JSXExpressionContainer') {
		fail(
			`MarklessRouter could not understand the <Html> "${name}" attribute. Use a string or JSX expression, like \`${name}="value"\` or \`${name}={props.url.pathname}\`.`,
		);
	}

	const expression = unwrap(value.expression);
	if (expression.type === 'JSXEmptyExpression') {
		fail(
			`MarklessRouter found an empty <Html> "${name}" attribute expression. Add a value or remove the attribute.`,
		);
	}

	const ref = unsupportedName(file, fn, expression);
	if (ref) {
		fail(
			`MarklessRouter cannot use "${ref}" in <Html ${name}={...}> because html attributes are read before Markless renders ${DOCUMENT_FILE_LABEL}. Use props directly, like \`${name}={props.url.pathname}\`, or a literal value.`,
		);
	}

	return [name, slice(code, expression)] as const;
}

// The helper has the document function's parameters and nothing else of the module.
function unsupportedName(file: SourceFile, fn: DocumentFunction, expression: Node) {
	return file.references.find(({ node, name, binding, inTypePosition }) => {
		if (inTypePosition || !within(expression, node)) return false;
		if (!binding) return !SAFE_GLOBALS.has(name);
		return !binding.declarations.some((declaration) =>
			[...fn.params, expression].some((owner) => within(owner, declaration)),
		);
	})?.name;
}

function within(outer: Span, inner: Span) {
	return outer.start <= inner.start && inner.end <= outer.end;
}

function slice(code: string, { start, end }: Span) {
	return code.slice(start, end);
}

function fail(message: string): never {
	throw new Error(message);
}
