import { ELEMENT_ONLY_ATTRIBUTE_MISPLACED_CODE } from '@markless/compiler';
import {
	MARKLESS_SOURCE_ENDING_PATTERN,
	MARKLESS_SOURCE_ENDINGS,
} from '@markless/compiler/source-files';
import { parseTsrxModule } from './tsrx-ast.ts';
import type { RouteManifestRoute } from '../route-manifest.ts';
import { buildRouteManifestFromFileIds } from '../route-manifest.ts';
import type { Plugin } from 'vite';
import { __marklessRouteHref } from './entries/route-href.ts';
import {
	LINK_ATTRIBUTE,
	PREFETCH_ATTRIBUTE,
	PREFETCH_LINK_CHOICES,
	REPLACE_ATTRIBUTE,
	type PrefetchLinkChoice,
	SCROLL_ATTRIBUTE,
} from '../link-attributes.ts';

const ROUTE_HREF_HELPER_ID = 'virtual:markless-router/route-href';
const PREFETCH_HELPER = '__marklessPrefetchAttribute';
const JSX_FILE_FILTER = new RegExp(`\\.(?:[jt]sx|${MARKLESS_SOURCE_ENDING_PATTERN})(?:$|\\?)`);
const isMarklessModule = (id: string) =>
	MARKLESS_SOURCE_ENDINGS.some((ending) => id.includes(ending));
const VIRTUAL_MODULE_ID = /^\0/;
const REWRITE_CACHE_LIMIT = 2048;
const ROUTER_IMPORT_SOURCES = new Set(['@markless/router', '@markless/core/router']);

type RouteParam = RouteManifestRoute['params'][number];
export type RoutePatternMap = ReadonlyMap<string, readonly RouteParam[]>;

type Node = {
	readonly type?: string;
	readonly start?: number;
	readonly end?: number;
	readonly range?: readonly [number, number];
	readonly [key: string]: unknown;
};

type Edit = {
	readonly start: number;
	readonly end: number;
	readonly text: string;
};

/** Takes the page files' lister, since the docs' in-browser compiler shares this file and has no folders to list. */
export function anchorTransformPlugin(
	discoverPageFiles: (root: string) => Promise<string[]>,
): Plugin {
	let root = '';
	let routePatterns: RoutePatternMap = new Map();
	// The latest listing of the pages; a transform waits for it.
	let listed: Promise<void> | undefined;
	let routeFingerprint = '';
	// Query variants and both environments hand the same text through here; the rewrite is pure in it.
	const rewrites = new Map<string, string>();

	const refreshRoutes = async () => {
		routePatterns = routePatternMap(
			buildRouteManifestFromFileIds(await discoverPageFiles(root)),
		);
		const fingerprint = JSON.stringify([...routePatterns]);
		if (fingerprint !== routeFingerprint) rewrites.clear();
		routeFingerprint = fingerprint;
	};

	return {
		name: 'markless-router:anchors',
		transform: {
			order: 'pre',
			filter: {
				// A virtual module is another plugin's output, never authored markup, and render data alone is megabytes.
				id: { include: JSX_FILE_FILTER, exclude: VIRTUAL_MODULE_ID },
			},
			async handler(code, id) {
				if (!isTransformCandidateCode(code)) {
					return;
				}

				await (listed ??= refreshRoutes());

				const key = `${isMarklessModule(id) ? 'tsrx' : id.includes('.jsx') ? 'jsx' : 'tsx'}\0${code}`;
				let transformed = rewrites.get(key);
				if (transformed === undefined) {
					const ast = parseTransformAst(code, id, (source, options) =>
						this.parse(source, options),
					);
					// The compiler reads the file next and reports the mistake with its code, line and fix.
					if (!ast) return;
					transformed = transformAnchorSource(code, ast, routePatterns, id);
					if (isMarklessModule(id)) {
						const linkedAst =
							transformed === code
								? ast
								: parseTransformAst(transformed, id, (source, options) =>
										this.parse(source, options),
									);
						if (!linkedAst) return;
						transformed = lowerRouterLinks(transformed, linkedAst);
					}
					if (rewrites.size >= REWRITE_CACHE_LIMIT)
						rewrites.delete(rewrites.keys().next().value!);
					rewrites.set(key, transformed);
				}

				return transformed === code ? undefined : { code: transformed, map: null };
			},
		},
		configResolved(config) {
			root = config.root;
		},
		async buildStart() {
			await (listed = refreshRoutes());
		},
		// Vite serves a deleted page until this hook is done, so it does not wait for the listing.
		watchChange(_file, { event }) {
			if (event === 'update') return;
			// A page file the router refuses is reported by the route types plugin; links keep the pages known so far.
			listed = Promise.resolve(listed)
				.catch(() => {})
				.then(refreshRoutes)
				.catch(() => {});
		},
	};
}

function lowerRouterLinks(code: string, ast: Node): string {
	const linkNames = marklessRouterLinkImportNames(ast);
	const edits: Edit[] = [];
	walk(ast, (current) => {
		if (current.type !== 'JSXElement') return;
		const opening = node(current.openingElement);
		const name = opening && node(opening.name);
		if (!name || !linkNames.has(jsxName(name) ?? '')) {
			lowerElementPrefetch(code, opening, name, edits);
			return;
		}
		const attributes = nodes(opening?.attributes);
		if (attributes.some((attribute) => attribute.type === 'JSXSpreadAttribute')) return;
		if (findJsxAttribute(attributes, 'children')) return;
		// Link.renderSsr writes href="#" for a link without one.
		const href = findJsxAttribute(attributes, 'href') ? '' : ' href="#"';
		edits.push({ ...rangeOf(name), text: `a ${LINK_ATTRIBUTE}${href}` });
		const closingName = node(node(current.closingElement)?.name);
		if (closingName) edits.push({ ...rangeOf(closingName), text: 'a' });
		for (const attribute of attributes) {
			const attributeName = jsxName(node(attribute.name));
			if (attributeName === 'params') {
				edits.push({ ...attributeRemovalRange(code, attribute), text: '' });
			} else if (attributeName === 'prefetch') {
				edits.push(prefetchEdit(code, attribute));
			} else if (attributeName === 'replace' || attributeName === 'scroll') {
				const value = node(attribute.value);
				const expression = value ? slice(code, jsxExpression(value) ?? value) : 'true';
				edits.push({
					...rangeOf(attribute),
					text:
						attributeName === 'replace'
							? `${REPLACE_ATTRIBUTE}={(${expression}) ? '' : undefined}`
							: `${SCROLL_ATTRIBUTE}={(${expression}) === false ? 'manual' : undefined}`,
				});
			}
		}
	});
	const lowered = applyEdits(code, edits);
	// No line break, so every line the build reports in this file is the line written.
	return edits.some((edit) => edit.text.includes(PREFETCH_HELPER))
		? `import { ${PREFETCH_HELPER} } from "@markless/router";${lowered}`
		: lowered;
}

/**
 * `prefetch` on a plain <a>, or on a component the compiler then checks passes it
 * to one (the attribute is declared element-only), lowers the way it does on <Link>.
 * On any other element nothing would act on it, so the build stops here.
 */
function lowerElementPrefetch(
	code: string,
	opening: Node | undefined,
	name: Node | undefined,
	edits: Edit[],
) {
	const attribute = findJsxAttribute(nodes(opening?.attributes), 'prefetch');
	if (!attribute || !name) return;
	const tag = jsxName(name);
	if (tag !== undefined && tag !== 'a' && /^[a-z]/.test(tag)) {
		fail(
			`${ELEMENT_ONLY_ATTRIBUTE_MISPLACED_CODE}: \`${slice(code, attribute)}\` on <${tag}> does nothing: only an <a>, or a component that spreads its props onto one, acts on prefetch. Put it on the link itself.`,
		);
	}
	edits.push(prefetchEdit(code, attribute));
}

function prefetchEdit(code: string, attribute: Node): Edit {
	if (!attribute.value) return { ...attributeRemovalRange(code, attribute), text: '' };
	const value = node(attribute.value)!;
	const literal = jsxExpression(value) ?? value;
	if (['Literal', 'StringLiteral', 'BooleanLiteral'].includes(literal.type ?? '')) {
		if (literal.value === false)
			return { ...rangeOf(attribute), text: `${PREFETCH_ATTRIBUTE}="none"` };
		if (PREFETCH_LINK_CHOICES.includes(literal.value as PrefetchLinkChoice))
			return { ...rangeOf(attribute), text: `${PREFETCH_ATTRIBUTE}="${literal.value}"` };
		return { ...attributeRemovalRange(code, attribute), text: '' };
	}
	return {
		...rangeOf(attribute),
		text: `${PREFETCH_ATTRIBUTE}={${PREFETCH_HELPER}(${slice(code, jsxExpression(value) ?? value)})}`,
	};
}

/** The module's tree; undefined for a Markless module that does not parse. */
function parseTransformAst(
	code: string,
	id: string,
	parse: (source: string, options: Record<string, unknown>) => unknown,
): Node | undefined {
	if (isMarklessModule(id)) {
		try {
			return parseTsrxModule(code) as unknown as Node;
		} catch (error) {
			if (error instanceof SyntaxError) return undefined;
			throw error;
		}
	}

	return parse(code, {
		astType: 'ts',
		lang: id.includes('.jsx') ? 'jsx' : 'tsx',
		range: true,
	}) as unknown as Node;
}

function isTransformCandidateCode(code: string) {
	return (
		code.includes('<a') ||
		code.includes('prefetch') ||
		[...ROUTER_IMPORT_SOURCES].some((importSource) => code.includes(importSource))
	);
}

/** Lowers route-pattern links to addresses; `file` puts the link's place on an error. */
export function transformAnchorSource(
	code: string,
	astInput: unknown,
	routePatterns: RoutePatternMap,
	file?: string,
) {
	const ast = node(astInput);
	if (!ast) {
		return code;
	}

	const edits: Edit[] = [];
	let needsHrefHelper = false;
	const linkNames = marklessRouterLinkImportNames(ast);

	walk(ast, (current) => {
		if (current.type !== 'JSXOpeningElement') {
			return;
		}

		const name = jsxName(node(current.name));
		if (name !== 'a' && (!name || !linkNames.has(name))) {
			return;
		}

		const attributes = nodes(current.attributes);
		const href = findJsxAttribute(attributes, 'href');
		const written = href ? stringLiteralValue(node(href.value)) : undefined;
		// A query after the pattern is kept as written; only the path names a route.
		const queryAt = written?.indexOf('?') ?? -1;
		const hrefValue = queryAt === -1 ? written : written!.slice(0, queryAt);
		const query = queryAt === -1 ? '' : written!.slice(queryAt);
		if (!href || !hrefValue || !isRoutePatternHref(hrefValue)) {
			return;
		}

		const refuse = (message: string, at: Node): never =>
			fail(file ? `${message}\nat ${placeOf(code, at, file)}` : message);
		const routeParams = routePatterns.get(hrefValue);
		if (!routeParams) {
			const nearest = nearestRoute(hrefValue, routePatterns.keys());
			return refuse(
				`Typed route error: ${hrefValue} does not match any route in pages/.${nearest ? ` Did you mean ${nearest}?` : ''}`,
				href,
			);
		}

		const params = findJsxAttribute(attributes, 'params');
		if (!params) {
			return refuse(missingParamsMessage(hrefValue, routeParams), href);
		}

		const paramsExpression = jsxExpression(node(params.value));
		if (!paramsExpression) {
			return refuse(missingParamsMessage(hrefValue, routeParams), params);
		}

		const problem = objectLiteralParamsProblem(hrefValue, routeParams, paramsExpression);
		if (problem) return refuse(problem, params);

		const staticParams = staticObjectValue(paramsExpression);
		if (staticParams) {
			edits.push({
				...rangeOf(href),
				text: `href=${JSON.stringify(__marklessRouteHref(hrefValue, staticParams) + query)}`,
			});
		} else {
			needsHrefHelper = true;
			edits.push({
				...rangeOf(href),
				text: `href={__marklessRouteHref(${JSON.stringify(hrefValue)}, ${slice(
					code,
					paramsExpression,
				)})${query ? ` + ${JSON.stringify(query)}` : ''}}`,
			});
		}
		edits.push({ ...attributeRemovalRange(code, params), text: '' });
	});

	if (edits.length === 0) {
		return code;
	}

	return `${needsHrefHelper ? helperImport() : ''}${applyEdits(code, edits)}`;
}

function staticObjectValue(expression: Node): Readonly<Record<string, unknown>> | undefined {
	if (expression.type !== 'ObjectExpression') return undefined;
	const value: Record<string, unknown> = {};
	for (const property of nodes(expression.properties)) {
		if (property.type !== 'Property' || property.computed === true) return undefined;
		const key = node(property.key);
		const name = key?.type === 'Identifier' ? string(key.name) : literalString(key);
		const propertyValue = staticExpressionValue(node(property.value));
		if (!name || !propertyValue.known) return undefined;
		value[name] = propertyValue.value;
	}
	return value;
}

function staticExpressionValue(expression: Node | undefined): { known: boolean; value?: unknown } {
	if (!expression) return { known: false };
	if (expression.type === 'Literal') return { known: true, value: expression.value };
	if (expression.type === 'ArrayExpression') {
		const values: unknown[] = [];
		for (const element of nodes(expression.elements)) {
			const value = staticExpressionValue(element);
			if (!value.known) return { known: false };
			values.push(value.value);
		}
		return { known: true, value: values };
	}
	return { known: false };
}

function marklessRouterLinkImportNames(ast: Node) {
	const names = new Set<string>();

	walk(ast, (current) => {
		if (
			current.type !== 'ImportDeclaration' ||
			!ROUTER_IMPORT_SOURCES.has(literalString(node(current.source)) ?? '')
		) {
			return;
		}

		for (const specifier of nodes(current.specifiers)) {
			if (
				specifier.type === 'ImportSpecifier' &&
				identifierName(node(specifier.imported)) === 'Link'
			) {
				const localName = identifierName(node(specifier.local));
				if (localName) {
					names.add(localName);
				}
			}
		}
	});

	return names;
}

function routePatternMap(manifest: { routes: readonly RouteManifestRoute[] }) {
	return new Map(
		manifest.routes
			.filter((route) => route.params.length > 0)
			.map((route) => [route.pattern, route.params] as const),
	);
}

/** `file:line:column` of a node in the module `id`. */
function placeOf(code: string, at: Node, id: string) {
	const lines = code.slice(0, rangeOf(at).start).split('\n');
	return `${id.replace(/[?#].*$/s, '')}:${lines.length}:${lines.at(-1)!.length + 1}`;
}

/** The route a mistyped pattern most likely meant; a parameter's own name does not count against it. */
function nearestRoute(written: string, patterns: Iterable<string>) {
	const spelling = (pattern: string) => pattern.replace(/\[[^\]]*\]/g, '[]');
	const target = spelling(written);
	let nearest: string | undefined;
	let fewest = Math.floor(target.length / 3) + 1;
	for (const pattern of patterns) {
		const distance = editDistance(target, spelling(pattern));
		if (distance < fewest) [nearest, fewest] = [pattern, distance];
	}
	return nearest;
}

function editDistance(left: string, right: string) {
	let row = Array.from({ length: right.length + 1 }, (_, index) => index);
	for (let i = 1; i <= left.length; i++) {
		const next = [i];
		for (let j = 1; j <= right.length; j++)
			next[j] = Math.min(
				row[j]! + 1,
				next[j - 1]! + 1,
				row[j - 1]! + (left[i - 1] === right[j - 1] ? 0 : 1),
			);
		row = next;
	}
	return row[right.length]!;
}

function objectLiteralParamsProblem(
	pattern: string,
	routeParams: readonly RouteParam[],
	paramsExpression: Node,
): string | undefined {
	if (paramsExpression.type !== 'ObjectExpression') {
		return undefined;
	}

	const expected = new Set(routeParams.map((param) => param.name));
	const actual = objectLiteralKeys(paramsExpression);
	const unknown = actual.filter((param) => !expected.has(param));
	if (unknown.length > 0) {
		return `Typed route error: ${pattern} does not define param:\n${list(unknown)}`;
	}

	const missing = routeParams
		.map((param) => param.name)
		.filter((param) => !actual.includes(param));
	if (missing.length > 0) {
		return `Typed route error: ${pattern} requires params:\n${list(missing)}`;
	}
	return undefined;
}

function objectLiteralKeys(expression: Node) {
	return nodes(expression.properties).flatMap((property) => {
		if (property.type !== 'Property') {
			return [];
		}

		const key = node(property.key);
		const name = key?.type === 'Identifier' ? string(key.name) : literalString(key);
		return name ? [name] : [];
	});
}

function helperImport() {
	// No line break, so every line the build reports in this file is the line written.
	return `import { __marklessRouteHref } from "${ROUTE_HREF_HELPER_ID}";`;
}

function missingParamsMessage(pattern: string, routeParams: readonly RouteParam[]) {
	return `Typed route error: ${pattern} requires params:\n${list(
		routeParams.map((param) => param.name),
	)}`;
}

function list(items: readonly string[]) {
	return items.map((item) => `- ${item}`).join('\n');
}

function findJsxAttribute(attributes: readonly Node[], name: string) {
	return attributes.find(
		(attr) => attr.type === 'JSXAttribute' && jsxName(node(attr.name)) === name,
	);
}

function stringLiteralValue(value: Node | undefined) {
	return value?.type === 'Literal' ? string(value.value) : undefined;
}

function literalString(value: Node | undefined) {
	return value?.type === 'Literal' ? string(value.value) : undefined;
}

function identifierName(value: Node | undefined) {
	return value?.type === 'Identifier' ? string(value.name) : undefined;
}

function jsxExpression(value: Node | undefined) {
	if (value?.type !== 'JSXExpressionContainer') {
		return undefined;
	}

	const expression = node(value.expression);
	return expression?.type === 'JSXEmptyExpression' ? undefined : expression;
}

function isRoutePatternHref(href: string) {
	return href.includes('[') && href.includes(']');
}

function attributeRemovalRange(code: string, attribute: Node) {
	const range = rangeOf(attribute);
	let start = range.start;

	// Spaces and tabs only: a removed line break would move every later line the build reports.
	while (start > 0 && (code[start - 1] === ' ' || code[start - 1] === '\t')) {
		start--;
	}

	return { start, end: range.end };
}

function applyEdits(code: string, edits: readonly Edit[]) {
	let transformed = code;

	for (const edit of [...edits].toSorted((left, right) => right.start - left.start)) {
		transformed = transformed.slice(0, edit.start) + edit.text + transformed.slice(edit.end);
	}

	return transformed;
}

function walk(root: Node, visit: (node: Node) => void) {
	const stack: unknown[] = [root];

	while (stack.length > 0) {
		const current = node(stack.pop());
		if (!current) {
			continue;
		}

		visit(current);

		for (const child of Object.values(current)) {
			if (Array.isArray(child)) {
				stack.push(...child);
			} else {
				stack.push(child);
			}
		}
	}
}

function jsxName(name: Node | undefined): string | undefined {
	return name?.type === 'JSXIdentifier' ? string(name.name) : undefined;
}

function slice(code: string, value: Node) {
	const range = rangeOf(value);
	return code.slice(range.start, range.end);
}

function rangeOf(value: Node) {
	const range = value.range;
	if (range) {
		return { start: range[0], end: range[1] };
	}

	return { start: value.start!, end: value.end! };
}

function nodes(value: unknown): Node[] {
	return Array.isArray(value) ? value.filter((item): item is Node => !!node(item)) : [];
}

function node(value: unknown): Node | undefined {
	return typeof value === 'object' && value !== null ? (value as Node) : undefined;
}

function string(value: unknown) {
	return typeof value === 'string' ? value : undefined;
}

function fail(message: string): never {
	throw new Error(message);
}
