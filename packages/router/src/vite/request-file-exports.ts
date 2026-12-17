import { normalize, relative } from 'pathe';
import { withoutLeadingSlash } from 'ufo';
import { analyzeModule, type AnalyzedModule } from '@markless/compiler';
import {
	HTTP_METHODS,
	requestFileRoute,
	type ApiRequestFileCache,
	type RequestFileDefaultExport,
	type RequestFileDiagnostic,
	type RequestFileParseResult,
} from '../request-files.ts';

type Node = { readonly type: string; readonly [key: string]: unknown };
type Export = AnalyzedModule['exports'][number];

/** A request file's route from its path, and its default export, cache metadata and diagnostics from the module's export facts. */
export function parseRequestFile(fileId: string, sourceText: string): RequestFileParseResult {
	const route = requestFileRoute(fileId);
	if (route.kind === 'none') return { ...route, diagnostics: [] };

	const module = analyzeModule(sourceText, { path: route.file });
	const exports = new Map(
		module.exports.flatMap((entry) => (entry.name ? [[entry.name, entry]] : [])),
	);
	const defaultExport = defaultFunction(module, exports.get('default'));
	const missingDefault: RequestFileDiagnostic[] = defaultExport
		? []
		: [
				{
					code: 'missing-default-function',
					message:
						route.kind === 'api'
							? 'API files must default export a function.'
							: 'Middleware files must default export a function.',
				},
			];
	if (route.kind === 'middleware')
		return { ...route, ...(defaultExport && { defaultExport }), diagnostics: missingDefault };

	const cacheExport = exports.get('cache');
	const cache = cacheExport && cacheMetadata(module, cacheExport);
	return {
		...route,
		...(cache && { cache }),
		...(defaultExport && { defaultExport }),
		diagnostics: [
			...missingDefault,
			...httpMethodExports(exports.keys()),
			...(cacheExport && !cache
				? [
						{
							code: 'invalid-cache-metadata' as const,
							message: 'Use export const cache for endpoint cache metadata.',
						},
					]
				: []),
		],
	};
}

/**
 * The module the server imports for a request file: the router's handler around the file's default export, with its
 * cache metadata when the file exports some. A file the router cannot wrap is served as it is.
 */
/** The module holding what the server build proved of each page's and write's data (`data-facts.ts`). */
export const DATA_FACTS_ID = 'virtual:markless-router/data-facts';

/** `dataFile` names the file in the build's data facts, so a write it answers says what it touched. */
export function requestHandlerModuleSource(request: RequestFileParseResult, file: string, dataFile?: string): string {
	const from = JSON.stringify(file);
	if (request.kind === 'none' || request.diagnostics.length > 0 || !request.defaultExport)
		return `export { default } from ${from};\n`;
	const runtime = (name: string) => JSON.stringify(`@markless/router/vite/runtime/${name}`);
	if (request.kind === 'middleware')
		return `import handler from ${from};
import { middlewareHandler } from ${runtime('request-handler')};
export default middlewareHandler(handler);
`;
	if (request.cache)
		return `import handler, { cache } from ${from};
import { cachedEndpointHandler } from ${runtime('cached-request-handler')};
export default cachedEndpointHandler(handler, cache);
`;
	if (dataFile !== undefined)
		return `import handler from ${from};
import { endpointHandler } from ${runtime('request-handler')};
import { dataFacts } from ${JSON.stringify(DATA_FACTS_ID)};
export default endpointHandler(handler, undefined, { facts: dataFacts, file: ${JSON.stringify(dataFile)} });
`;
	return `import handler from ${from};
import { endpointHandler } from ${runtime('request-handler')};
export default endpointHandler(handler);
`;
}

const FUNCTION_TYPES = new Set([
	'ArrowFunctionExpression',
	'FunctionDeclaration',
	'FunctionExpression',
]);

function defaultFunction(
	module: AnalyzedModule,
	entry: Export | undefined,
): RequestFileDefaultExport | undefined {
	if (!entry) return undefined;
	const exported = view(entry.node);
	const value =
		exported.type === 'ExportDefaultDeclaration' && !entry.local
			? (exported.declaration as Node)
			: declaredValue(module, entry);
	const fn = value && withoutParens(value);
	if (!fn || !FUNCTION_TYPES.has(fn.type)) return undefined;
	const [first] = fn.params as readonly Node[];
	return {
		kind: 'function',
		parameterName: first?.type === 'Identifier' ? (first.name as string) : undefined,
	};
}

/** The function or initializer a module-level binding was declared with. */
function declaredValue(module: AnalyzedModule, entry: Export): Node | undefined {
	const name = entry.local?.declarations[0];
	if (!name) return undefined;
	const found = module.parentOf(name);
	if (!found) return undefined;
	const declaration = view(found);
	if (declaration.type === 'VariableDeclarator')
		return (declaration.init as Node | null) ?? undefined;
	return declaration;
}

function cacheMetadata(module: AnalyzedModule, entry: Export): ApiRequestFileCache | undefined {
	const name = entry.local?.declarations[0];
	const found = name && module.parentOf(name);
	if (!found || view(found).type !== 'VariableDeclarator') return undefined;
	const declarator = view(found);
	const statement = module.parentOf(found);
	if (!statement || view(statement).kind !== 'const') return undefined;
	const init = declarator.init ? withoutParens(declarator.init as Node) : undefined;
	if (init?.type !== 'ObjectExpression') return undefined;
	const [property, ...rest] = init.properties as readonly Node[];
	if (!property || rest.length > 0 || property.type !== 'Property' || property.computed)
		return undefined;
	const key = property.key as Node;
	const keyName = key.type === 'Identifier' ? key.name : key.value;
	const value = withoutParens(property.value as Node);
	if (keyName !== 'maxAge' || value.type !== 'Literal' || typeof value.value !== 'number')
		return undefined;
	return value.value >= 0 ? { maxAge: value.value } : undefined;
}

function httpMethodExports(names: Iterable<string>): RequestFileDiagnostic[] {
	return [...names]
		.filter((name) => name === name.toUpperCase() && HTTP_METHODS.has(name.toLowerCase()))
		.toSorted()
		.map((method) => ({
			code: 'http-method-export' as const,
			message: `Do not export ${method}; the HTTP method comes from the filename.`,
		}));
}

const view = (node: object): Node => node as unknown as Node;

function withoutParens(node: Node): Node {
	let current = node;
	while (current.type === 'ParenthesizedExpression') current = current.expression as Node;
	return current;
}

/** A scanned handler's request file id (`api/...` or `middleware/...`) under the app root or another scan dir. */
export function requestFileId(root: string, file: string): string | undefined {
	const fileId = withoutLeadingSlash(normalize(relative(root, file)));
	if (fileId.startsWith('api/') || fileId.startsWith('middleware/')) return fileId;
	// A module beside the pages under pages/api/ is page code, not an endpoint.
	if (fileId.startsWith('pages/')) return undefined;
	return fileId.match(/(?:^|\/)((?:api|middleware)\/.+\.ts)$/)?.[1];
}
