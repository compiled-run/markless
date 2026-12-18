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
type Binding = NonNullable<Export['local']>;
type Import = NonNullable<Binding['import']>;

/** A request file's route from its path, and its default export, cache metadata and diagnostics from the module's export facts. */
export function parseRequestFile(fileId: string, sourceText: string): RequestFileParseResult {
	return parseRequestModule(fileId, sourceText).request;
}

/** What a module export is, as far as one module's analysis says: a function, a ready Nitro handler, an export of another module, or none of these. */
type ExportOrigin =
	| { readonly kind: 'function'; readonly parameterName: string | undefined }
	| { readonly kind: 'nitro' }
	| { readonly kind: 'import'; readonly specifier: string; readonly name: string }
	| { readonly kind: 'stars'; readonly specifiers: readonly string[]; readonly name: string }
	| { readonly kind: 'refused'; readonly why: string };

function parseRequestModule(
	fileId: string,
	sourceText: string,
): { readonly request: RequestFileParseResult; readonly origin: ExportOrigin } {
	const route = requestFileRoute(fileId);
	if (route.kind === 'none')
		return { request: { ...route, diagnostics: [] }, origin: { kind: 'refused', why: '' } };

	const module = analyzeModule(sourceText, { path: route.file });
	const origin = exportOrigin(module, 'default');
	return { request: requestFileFacts(route, module, origin), origin };
}

function requestFileFacts(
	route: Exclude<ReturnType<typeof requestFileRoute>, { kind: 'none' }>,
	module: AnalyzedModule,
	origin: ExportOrigin,
): RequestFileParseResult {
	const exports = new Map(
		module.exports.flatMap((entry) => (entry.name ? [[entry.name, entry]] : [])),
	);
	const defaultExport: RequestFileDefaultExport | undefined =
		origin.kind === 'function'
			? { kind: 'function', parameterName: origin.parameterName }
			: undefined;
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
export function requestHandlerModuleSource(request: RequestFileParseResult, file: string): string {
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

// Packages whose calls return a handler Nitro runs as it is.
const NITRO_HANDLER_PACKAGES = new Set(['nitro', 'h3']);
const NOT_EXPORTED = 'that module does not export';

/** Reads and resolves the modules a request file's default export leads to. */
export interface RequestFileModules {
	/** The file an import specifier names from `importer`, or undefined when it names no file the build can read. */
	resolve(specifier: string, importer: string): Promise<string | undefined>;
	read(file: string): Promise<string>;
}

/**
 * The module the server imports for a request file, following its default export into the modules it is imported
 * from, or the build error for a request file whose default export does not lead to a function.
 */
export async function requestFileModule(
	fileId: string,
	file: string,
	sourceText: string,
	modules: RequestFileModules,
): Promise<{ readonly source: string } | { readonly error: string }> {
	const { request, origin } = parseRequestModule(fileId, sourceText);
	if (request.kind === 'none') return { source: requestHandlerModuleSource(request, file) };
	const handler = await followExport(origin, file, undefined, new Set(), modules);
	const others = request.diagnostics.filter((entry) => entry.code !== 'missing-default-function');
	if (others.length > 0)
		return {
			error: `Markless Router: ${request.file}: ${others.map((entry) => entry.message).join(' ')}`,
		};
	if (handler.kind === 'refused') return { error: refusedDefaultMessage(request.file, handler) };
	if (handler.kind === 'nitro')
		return { source: `export { default } from ${JSON.stringify(file)};\n` };
	return {
		source: requestHandlerModuleSource(
			{
				...request,
				defaultExport: { kind: 'function', parameterName: handler.parameterName },
				diagnostics: [],
			},
			file,
		),
	};
}

type FollowedExport =
	| Extract<ExportOrigin, { kind: 'function' | 'nitro' }>
	| { readonly kind: 'refused'; readonly subject: string | undefined; readonly why: string };

async function followExport(
	origin: ExportOrigin,
	importer: string,
	subject: string | undefined,
	followed: Set<string>,
	modules: RequestFileModules,
): Promise<FollowedExport> {
	if (origin.kind === 'function' || origin.kind === 'nitro') return origin;
	if (origin.kind === 'refused') return { kind: 'refused', subject, why: origin.why };
	if (origin.kind === 'stars') {
		for (const specifier of origin.specifiers) {
			const found = await followExport(
				{ kind: 'import', specifier, name: origin.name },
				importer,
				subject,
				followed,
				modules,
			);
			if (found.kind !== 'refused' || found.why !== NOT_EXPORTED) return found;
		}
		return { kind: 'refused', subject, why: NOT_EXPORTED };
	}
	const target = await modules.resolve(origin.specifier, importer);
	if (!target)
		return {
			kind: 'refused',
			subject: `${origin.name} from ${JSON.stringify(origin.specifier)} in ${importer}`,
			why: 'names no file the build can read',
		};
	const key = `${target}\0${origin.name}`;
	if (followed.has(key))
		return { kind: 'refused', subject, why: 'leads back to an export already followed' };
	followed.add(key);
	const module = analyzeModule(await modules.read(target), { path: target });
	return followExport(
		exportOrigin(module, origin.name),
		target,
		`${origin.name} in ${target}`,
		followed,
		modules,
	);
}

function refusedDefaultMessage(
	file: string,
	refused: Extract<FollowedExport, { kind: 'refused' }>,
): string {
	const reason =
		refused.why === NOT_EXPORTED && refused.subject === undefined
			? 'it has no default export'
			: refused.subject === undefined
				? `its default export ${refused.why}`
				: `its default export is ${refused.subject}, which ${refused.why}`;
	return `Markless Router: ${file} must default export a function, written in the file or imported from another module, but ${reason}. Write \`export default function handler(http) { ... }\` in the file, or \`export { name as default } from './module.ts'\` naming a function that module exports.`;
}

/** What the module's export `name` is, from its export, import and binding facts. */
function exportOrigin(module: AnalyzedModule, name: string): ExportOrigin {
	const entry = module.exports.find((candidate) => candidate.name === name);
	if (!entry) {
		const specifiers = module.exports.flatMap((candidate) =>
			candidate.kind === 'star' && candidate.specifier && name !== 'default'
				? [candidate.specifier]
				: [],
		);
		return specifiers.length > 0
			? { kind: 'stars', specifiers, name }
			: { kind: 'refused', why: NOT_EXPORTED };
	}
	if (entry.typeOnly) return { kind: 'refused', why: 'is only a type' };
	if (entry.kind === 'reExport' && entry.specifier && entry.fromName)
		return { kind: 'import', specifier: entry.specifier, name: entry.fromName };
	if (entry.kind !== 'named')
		return { kind: 'refused', why: 'is a whole module, not a function' };
	if (entry.local) return bindingOrigin(module, entry.local, new Set());
	const exported = view(entry.node);
	return exported.type === 'ExportDefaultDeclaration'
		? valueOrigin(module, exported.declaration as Node, new Set())
		: { kind: 'refused', why: 'is not a function' };
}

function bindingOrigin(module: AnalyzedModule, binding: Binding, seen: Set<Binding>): ExportOrigin {
	if (binding.import) return importOrigin(binding.import);
	if (seen.has(binding)) return { kind: 'refused', why: 'is not a function' };
	seen.add(binding);
	const value = declaredValue(module, binding);
	return value ? valueOrigin(module, value, seen) : { kind: 'refused', why: 'is not a function' };
}

function importOrigin(entry: Import): ExportOrigin {
	if (entry.typeOnly) return { kind: 'refused', why: 'is only a type' };
	return entry.name === null
		? { kind: 'refused', why: 'is a whole module, not a function' }
		: { kind: 'import', specifier: entry.specifier, name: entry.name };
}

const TYPE_WRAPPERS = new Set(['TSAsExpression', 'TSSatisfiesExpression', 'TSNonNullExpression']);

function valueOrigin(module: AnalyzedModule, node: Node, seen: Set<Binding>): ExportOrigin {
	let value = withoutParens(node);
	while (TYPE_WRAPPERS.has(value.type)) value = withoutParens(value.expression as Node);
	if (FUNCTION_TYPES.has(value.type)) {
		const [first] = value.params as readonly Node[];
		return {
			kind: 'function',
			parameterName: first?.type === 'Identifier' ? (first.name as string) : undefined,
		};
	}
	if (value.type === 'Identifier') {
		const binding = module.referenceOf(value as never)?.binding;
		return binding
			? bindingOrigin(module, binding, seen)
			: { kind: 'refused', why: 'is not a function' };
	}
	if (value.type === 'MemberExpression' && !value.computed) {
		const namespace = importOf(module, value.object as Node);
		if (namespace?.kind === 'namespace' && !namespace.typeOnly)
			return {
				kind: 'import',
				specifier: namespace.specifier,
				name: (value.property as Node).name as string,
			};
	}
	if (value.type === 'CallExpression') {
		const callee = importOf(module, value.callee as Node);
		return callee && NITRO_HANDLER_PACKAGES.has(packageName(callee.specifier))
			? { kind: 'nitro' }
			: {
					kind: 'refused',
					why: 'is the result of a call the build cannot see is a function',
				};
	}
	return { kind: 'refused', why: 'is not a function' };
}

function importOf(module: AnalyzedModule, node: Node): Import | null {
	if (node.type !== 'Identifier') return null;
	return module.referenceOf(node as never)?.binding?.import ?? null;
}

const packageName = (specifier: string) =>
	specifier
		.split('/')
		.slice(0, specifier.startsWith('@') ? 2 : 1)
		.join('/');

/** The function or initializer a module-level binding was declared with. */
function declaredValue(module: AnalyzedModule, binding: Binding): Node | undefined {
	const name = binding.declarations[0];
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
