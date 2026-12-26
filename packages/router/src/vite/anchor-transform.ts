import { ELEMENT_ONLY_ATTRIBUTE_MISPLACED_CODE } from '@markless/compiler';
import {
	MARKLESS_SOURCE_ENDING_PATTERN,
	MARKLESS_SOURCE_ENDINGS,
} from '@markless/compiler/source-files';
import {
	walk,
	type Expression,
	type JSXAttribute,
	type JSXOpeningElement,
	type Node,
	type ObjectExpression,
	type Program,
	type PropertyKey,
	type Span,
} from '@markless/yuku/yuku';
import { is, unwrap } from '@markless/yuku/yuku/utils';
import { jsxName, parseSource } from './tsrx-ast.ts';
import type { RouteManifestRoute } from '../route-manifest.ts';
import { buildRouteManifestFromFileIds } from '../route-manifest.ts';
import type { Plugin } from 'vite';
import { __marklessRouteHref } from './entries/route-href.ts';
import { discoverPageFiles, type RouteTypegenFileSystem } from './route-typegen.ts';
import {
	LINK_ATTRIBUTE,
	PREFETCH_ATTRIBUTE,
	PREFETCH_LINK_CHOICES,
	REPLACE_ATTRIBUTE,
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

type Edit = {
	readonly start: number;
	readonly end: number;
	readonly text: string;
};

export function anchorTransformPlugin(): Plugin {
	let root = '';
	let routePatterns: RoutePatternMap = new Map();
	let routesLoaded = false;
	let routeFingerprint = '';
	// Query variants and both environments hand the same text through here; the rewrite is pure in it.
	const rewrites = new Map<string, string>();

	const refreshRoutes = async (fs: RouteTypegenFileSystem) => {
		routePatterns = routePatternMap(
			buildRouteManifestFromFileIds(await discoverPageFiles(fs, root)),
		);
		routesLoaded = true;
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

				if (!routesLoaded) {
					await refreshRoutes(this.fs);
				}

				const key = `${isMarklessModule(id) ? 'tsrx' : id.includes('.jsx') ? 'jsx' : 'tsx'}\0${code}`;
				let transformed = rewrites.get(key);
				if (transformed === undefined) {
					const { program } = parseSource(code, id);
					transformed = transformAnchorSource(code, program, routePatterns);
					if (isMarklessModule(id))
						transformed = lowerRouterLinks(
							transformed,
							transformed === code ? program : parseSource(transformed, id).program,
						);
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
			await refreshRoutes(this.fs);
		},
		async watchChange() {
			// The route types plugin reports a refused page file; links keep the routes known before it.
			await refreshRoutes(this.fs).catch(() => {});
		},
	};
}

function lowerRouterLinks(code: string, program: Program): string {
	const linkNames = marklessRouterLinkImportNames(program);
	const edits: Edit[] = [];
	walk(program, {
		JSXElement({ openingElement, closingElement }) {
			const { name, attributes } = openingElement;
			if (!linkNames.has(jsxName(name) ?? '')) {
				lowerElementPrefetch(code, openingElement, edits);
				return;
			}
			if (attributes.some((attribute) => attribute.type === 'JSXSpreadAttribute')) return;
			if (findJsxAttribute(openingElement, 'children')) return;
			// Link.renderSsr writes href="#" for a link without one.
			const href = findJsxAttribute(openingElement, 'href') ? '' : ' href="#"';
			edits.push({ ...rangeOf(name), text: `a ${LINK_ATTRIBUTE}${href}` });
			if (closingElement) edits.push({ ...rangeOf(closingElement.name), text: 'a' });
			for (const attribute of attributes) {
				if (attribute.type !== 'JSXAttribute') continue;
				const attributeName = jsxName(attribute.name);
				if (attributeName === 'params') {
					edits.push({ ...attributeRemovalRange(code, attribute), text: '' });
				} else if (attributeName === 'prefetch') {
					edits.push(prefetchEdit(code, attribute));
				} else if (attributeName === 'replace' || attributeName === 'scroll') {
					const { value } = attribute;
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
		},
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
function lowerElementPrefetch(code: string, opening: JSXOpeningElement, edits: Edit[]) {
	const attribute = findJsxAttribute(opening, 'prefetch');
	if (!attribute) return;
	const tag = jsxName(opening.name);
	if (tag !== undefined && tag !== 'a' && /^[a-z]/.test(tag)) {
		fail(
			`${ELEMENT_ONLY_ATTRIBUTE_MISPLACED_CODE}: \`${slice(code, attribute)}\` on <${tag}> does nothing: only an <a>, or a component that spreads its props onto one, acts on prefetch. Put it on the link itself.`,
		);
	}
	edits.push(prefetchEdit(code, attribute));
}

function prefetchEdit(code: string, attribute: JSXAttribute): Edit {
	const { value } = attribute;
	if (!value) return { ...attributeRemovalRange(code, attribute), text: '' };
	const literal = jsxExpression(value) ?? value;
	if (literal.type === 'Literal') {
		if (literal.value === false)
			return { ...rangeOf(attribute), text: `${PREFETCH_ATTRIBUTE}="none"` };
		const choice = PREFETCH_LINK_CHOICES.find((name) => name === literal.value);
		if (choice) return { ...rangeOf(attribute), text: `${PREFETCH_ATTRIBUTE}="${choice}"` };
		return { ...attributeRemovalRange(code, attribute), text: '' };
	}
	return {
		...rangeOf(attribute),
		text: `${PREFETCH_ATTRIBUTE}={${PREFETCH_HELPER}(${slice(code, literal)})}`,
	};
}

function isTransformCandidateCode(code: string) {
	return (
		code.includes('<a') ||
		code.includes('prefetch') ||
		[...ROUTER_IMPORT_SOURCES].some((importSource) => code.includes(importSource))
	);
}

export function transformAnchorSource(
	code: string,
	program: Program,
	routePatterns: RoutePatternMap,
) {
	const edits: Edit[] = [];
	let needsHrefHelper = false;
	const linkNames = marklessRouterLinkImportNames(program);

	walk(program, {
		JSXOpeningElement(opening) {
			const name = jsxName(opening.name);
			if (name !== 'a' && (!name || !linkNames.has(name))) return;

			const href = findJsxAttribute(opening, 'href');
			const written = is.StringLiteral(href?.value) ? href.value.value : undefined;
			// A query after the pattern is kept as written; only the path names a route.
			const queryAt = written?.indexOf('?') ?? -1;
			const hrefValue = queryAt === -1 ? written : written!.slice(0, queryAt);
			const query = queryAt === -1 ? '' : written!.slice(queryAt);
			if (!href || !hrefValue || !isRoutePatternHref(hrefValue)) return;

			const routeParams = routePatterns.get(hrefValue);
			if (!routeParams)
				fail(`Typed route error: ${hrefValue} does not match any route in pages/.`);

			const params = findJsxAttribute(opening, 'params');
			const paramsExpression = params?.value && jsxExpression(params.value);
			if (!paramsExpression) fail(missingParamsMessage(hrefValue, routeParams));

			const literal = unwrap(paramsExpression);
			if (literal.type === 'ObjectExpression')
				validateObjectLiteralParams(hrefValue, routeParams, literal);

			const staticParams = staticObjectValue(literal);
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
			edits.push({ ...attributeRemovalRange(code, params!), text: '' });
		},
	});

	if (edits.length === 0) {
		return code;
	}

	return `${needsHrefHelper ? helperImport() : ''}${applyEdits(code, edits)}`;
}

function staticObjectValue(expression: Expression): Readonly<Record<string, unknown>> | undefined {
	if (expression.type !== 'ObjectExpression') return undefined;
	const value: Record<string, unknown> = {};
	for (const property of expression.properties) {
		if (property.type !== 'Property' || property.computed) return undefined;
		const name = keyName(property.key);
		const propertyValue = staticExpressionValue(property.value);
		if (!name || !propertyValue.known) return undefined;
		value[name] = propertyValue.value;
	}
	return value;
}

function staticExpressionValue(expression: Node | null): { known: boolean; value?: unknown } {
	if (expression?.type === 'Literal') return { known: true, value: expression.value };
	if (expression?.type !== 'ArrayExpression') return { known: false };
	const values: unknown[] = [];
	for (const element of expression.elements) {
		const value = staticExpressionValue(element);
		if (!value.known) return { known: false };
		values.push(value.value);
	}
	return { known: true, value: values };
}

function keyName(key: PropertyKey): string | undefined {
	if (key.type === 'Identifier') return key.name;
	return is.StringLiteral(key) ? key.value : undefined;
}

function marklessRouterLinkImportNames(program: Program) {
	const names = new Set<string>();
	for (const statement of program.body) {
		if (
			statement.type !== 'ImportDeclaration' ||
			!ROUTER_IMPORT_SOURCES.has(statement.source.value)
		)
			continue;
		for (const specifier of statement.specifiers)
			if (specifier.type === 'ImportSpecifier' && keyName(specifier.imported) === 'Link')
				names.add(specifier.local.name);
	}
	return names;
}

function routePatternMap(manifest: { routes: readonly RouteManifestRoute[] }) {
	return new Map(
		manifest.routes
			.filter((route) => route.params.length > 0)
			.map((route) => [route.pattern, route.params] as const),
	);
}

function validateObjectLiteralParams(
	pattern: string,
	routeParams: readonly RouteParam[],
	paramsExpression: ObjectExpression,
) {
	const expected = new Set(routeParams.map((param) => param.name));
	const actual = objectLiteralKeys(paramsExpression);
	const unknown = actual.filter((param) => !expected.has(param));
	if (unknown.length > 0) {
		fail(`Typed route error: ${pattern} does not define param:\n${list(unknown)}`);
	}

	const missing = routeParams
		.map((param) => param.name)
		.filter((param) => !actual.includes(param));
	if (missing.length > 0) {
		fail(`Typed route error: ${pattern} requires params:\n${list(missing)}`);
	}
}

function objectLiteralKeys(expression: ObjectExpression) {
	return expression.properties.flatMap((property) => {
		const name = property.type === 'Property' ? keyName(property.key) : undefined;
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

function findJsxAttribute(opening: JSXOpeningElement, name: string): JSXAttribute | undefined {
	return opening.attributes.find(
		(attribute): attribute is JSXAttribute =>
			attribute.type === 'JSXAttribute' && jsxName(attribute.name) === name,
	);
}

function jsxExpression(value: NonNullable<JSXAttribute['value']>) {
	return value.type === 'JSXExpressionContainer' && value.expression.type !== 'JSXEmptyExpression'
		? value.expression
		: undefined;
}

function isRoutePatternHref(href: string) {
	return href.includes('[') && href.includes(']');
}

function attributeRemovalRange(code: string, attribute: Span) {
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

function slice(code: string, { start, end }: Span) {
	return code.slice(start, end);
}

function rangeOf({ start, end }: Span) {
	return { start, end };
}

function fail(message: string): never {
	throw new Error(message);
}
