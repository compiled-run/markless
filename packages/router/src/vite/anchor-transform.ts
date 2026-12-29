import { ELEMENT_ONLY_ATTRIBUTE_MISPLACED_CODE, type CompilerDiagnostic } from '@markless/compiler';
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
import { __marklessFolderHref } from '../folder-href.ts';
import { __marklessRouteHref } from './entries/route-href.ts';
import {
	LINK_ATTRIBUTE,
	PREFETCH_ATTRIBUTE,
	PREFETCH_LINK_CHOICES,
	REPLACE_ATTRIBUTE,
	SCROLL_ATTRIBUTE,
} from '../link-attributes.ts';

const ROUTE_HREF_HELPER_ID = 'virtual:markless-router/route-href';
const PREFETCH_HELPER = '__marklessPrefetchAttribute';
const FOLDER_HELPER = '__marklessFolderHref';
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

export const LINK_ROUTE_MISMATCH_CODE = 'MARKLESS_LINK_ROUTE_MISMATCH';

/** A link that matches no page, before the file it stands in is known. */
class LinkRefusal extends Error {
	readonly at: Span;
	readonly suggestion: string;

	constructor(message: string, at: Span, suggestion: string) {
		super(message);
		this.at = at;
		this.suggestion = suggestion;
	}
}

type ReportRefusal = (
	file: { readonly filename: string; readonly source: string },
	diagnostics: readonly CompilerDiagnostic[],
) => Promise<void>;

/** Takes the page files' lister and the build's report of a refusal, since the docs' in-browser compiler shares this file and has neither. */
export function anchorTransformPlugin(
	discoverPageFiles: (root: string) => Promise<string[]>,
	reportRefusal: ReportRefusal,
): Plugin {
	let root = '';
	let folder = '';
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

	const reportLink = ({ message, at, suggestion }: LinkRefusal, source: string, id: string) => {
		const filename = id.replace(/[?#].*$/s, '');
		return reportRefusal({ filename, source }, [
			{
				code: LINK_ROUTE_MISMATCH_CODE,
				severity: 'error',
				phase: 'semantic-graph',
				title: 'A link matches no page',
				message,
				why: 'An address with a [name] in it names a page file in pages/, and params gives each name its value.',
				primarySpan: { filename, start: at.start, end: at.end },
				suggestions: [{ message: suggestion }],
				docsUrl: 'https://markless.dev/errors/MARKLESS_LINK_ROUTE_MISMATCH',
			},
		]);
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
					const program = parseModule(code, id);
					// The compiler reads the file next and reports the mistake with its code, line and fix.
					if (!program) return;
					try {
						transformed = transformAnchorSource(code, program, routePatterns, {
							folder,
							lowersLinks: isMarklessModule(id),
						});
					} catch (error) {
						if (error instanceof LinkRefusal) await reportLink(error, code, id);
						throw error;
					}
					if (isMarklessModule(id)) {
						const linked =
							transformed === code ? program : parseModule(transformed, id);
						if (!linked) return;
						transformed = lowerRouterLinks(transformed, linked);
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
			folder = (config.nitro?.baseURL ?? '').replace(/\/$/, '');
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

/** The module's tree; undefined for a Markless module that does not parse. */
function parseModule(code: string, id: string): Program | undefined {
	try {
		return parseSource(code, id).program;
	} catch (error) {
		if (isMarklessModule(id) && error instanceof SyntaxError) return undefined;
		throw error;
	}
}

function isTransformCandidateCode(code: string) {
	return (
		code.includes('<a') ||
		code.includes('prefetch') ||
		[...ROUTER_IMPORT_SOURCES].some((importSource) => code.includes(importSource))
	);
}

/** A Link the build writes as an <a>; one that spreads its props or is given children as one renders itself. */
function lowersToAnchor({ attributes }: JSXOpeningElement) {
	return !attributes.some(
		(attribute) =>
			attribute.type === 'JSXSpreadAttribute' || jsxName(attribute.name) === 'children',
	);
}

/**
 * Lowers route-pattern links to addresses, and puts them and every `Link` in the folder the app is served in.
 * A `Link` that stays a component adds the folder itself when it renders.
 */
export function transformAnchorSource(
	code: string,
	program: Program,
	routePatterns: RoutePatternMap,
	{ folder = '', lowersLinks = false } = {},
) {
	const edits: Edit[] = [];
	let needsHrefHelper = false;
	let needsFolderHelper = false;
	const linkNames = marklessRouterLinkImportNames(program);

	walk(program, {
		JSXOpeningElement(opening) {
			const name = jsxName(opening.name);
			if (name !== 'a' && (!name || !linkNames.has(name))) return;
			const inFolder = name === 'a' || (lowersLinks && lowersToAnchor(opening)) ? folder : '';

			const href = findJsxAttribute(opening, 'href');
			const written = is.StringLiteral(href?.value) ? href.value.value : undefined;
			// A query after the pattern is kept as written; only the path names a route.
			const queryAt = written?.indexOf('?') ?? -1;
			const hrefValue = queryAt === -1 ? written : written!.slice(0, queryAt);
			const query = queryAt === -1 ? '' : written!.slice(queryAt);
			if (!href || !hrefValue || !isRoutePatternHref(hrefValue)) {
				const edit =
					href && inFolder && name !== 'a' ? folderEdit(code, href, inFolder) : undefined;
				if (!edit) return;
				edits.push(edit);
				needsFolderHelper ||= edit.text.includes(FOLDER_HELPER);
				return;
			}

			const routeParams = routePatterns.get(hrefValue);
			if (!routeParams) {
				const nearest = nearestRoute(hrefValue, routePatterns.keys());
				throw new LinkRefusal(
					`Typed route error: ${hrefValue} does not match any route in pages/.${nearest ? ` Did you mean ${nearest}?` : ''}`,
					href,
					nearest
						? `Write \`href="${nearest}${query}"\`, or add a page for ${hrefValue} to pages/.`
						: `Add a page for ${hrefValue} to pages/, or link to a page that is there.`,
				);
			}

			const refuseParams = (message: string, at: Span): never => {
				const values = routeParams.map(({ name }) => `${keySource(name)}: ...`).join(', ');
				throw new LinkRefusal(message, at, `Write \`params={{ ${values} }}\`.`);
			};
			const params = findJsxAttribute(opening, 'params');
			if (!params) return refuseParams(missingParamsMessage(hrefValue, routeParams), href);
			const paramsExpression = params.value && jsxExpression(params.value);
			if (!paramsExpression)
				return refuseParams(missingParamsMessage(hrefValue, routeParams), params);

			const literal = unwrap(paramsExpression);
			const problem =
				literal.type === 'ObjectExpression' &&
				objectLiteralParamsProblem(hrefValue, routeParams, literal);
			if (problem) return refuseParams(problem, params);

			const staticParams = staticObjectValue(literal);
			if (staticParams) {
				edits.push({
					...rangeOf(href),
					text: `href=${JSON.stringify(inFolder + __marklessRouteHref(hrefValue, staticParams) + query)}`,
				});
			} else {
				needsHrefHelper = true;
				edits.push({
					...rangeOf(href),
					text: `href={${inFolder ? `${JSON.stringify(inFolder)} + ` : ''}__marklessRouteHref(${JSON.stringify(hrefValue)}, ${slice(
						code,
						paramsExpression,
					)})${query ? ` + ${JSON.stringify(query)}` : ''}}`,
				});
			}
			edits.push({ ...attributeRemovalRange(code, params), text: '' });
		},
	});

	if (edits.length === 0) {
		return code;
	}

	return `${needsFolderHelper ? `import { ${FOLDER_HELPER} } from "@markless/router";` : ''}${needsHrefHelper ? helperImport() : ''}${applyEdits(code, edits)}`;
}

function folderEdit(code: string, href: JSXAttribute, folder: string): Edit | undefined {
	const value = href.value && (jsxExpression(href.value) ?? href.value);
	if (!value) return undefined;
	if (is.StringLiteral(value)) {
		if (__marklessFolderHref(folder, value.value) === value.value) return undefined;
		const afterQuote = value.start + 1;
		return { start: afterQuote, end: afterQuote, text: folder };
	}
	return {
		...rangeOf(href),
		text: `href={${FOLDER_HELPER}(${JSON.stringify(folder)}, (${slice(code, value)}))}`,
	};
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

/** A param's name as an object key; a page file may name one `post-id`. */
function keySource(name: string) {
	return /^[\p{ID_Start}$_][\p{ID_Continue}$]*$/u.test(name) ? name : `'${name}'`;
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
	paramsExpression: ObjectExpression,
): string | undefined {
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
