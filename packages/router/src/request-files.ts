import { basename, extname, join, normalize, relative } from 'pathe';
import { joinURL, withLeadingSlash, withoutLeadingSlash } from 'ufo';

export const API_DIR = 'api';
const MIDDLEWARE_DIR = 'middleware';
export const REQUEST_FILE_EXTENSION = '.ts';
export const HTTP_METHODS: ReadonlySet<string> = new Set([
	'connect',
	'delete',
	'get',
	'head',
	'options',
	'patch',
	'post',
	'put',
	'query',
	'trace',
]);

export type RequestFileDiagnosticCode =
	| 'http-method-export'
	| 'invalid-cache-metadata'
	| 'missing-default-function';

export interface RequestFileDiagnostic {
	readonly code: RequestFileDiagnosticCode;
	readonly message: string;
}

export interface RequestFileDefaultExport {
	readonly kind: 'function';
	readonly parameterName?: string;
}

export interface RequestFileParam {
	readonly name: string;
	readonly kind: 'dynamic' | 'catch-all';
}

export interface ApiRequestFileRoute {
	readonly pathname: string;
	readonly pattern: string;
	readonly params: readonly RequestFileParam[];
}

export interface ApiRequestFileCache {
	readonly maxAge: number;
}

interface NormalizedRequestRouteSegment {
	readonly params: readonly RequestFileParam[];
	readonly pathname: string;
	readonly pattern: string;
}

export type ApiRequestFileMethod =
	| 'all'
	| 'connect'
	| 'delete'
	| 'get'
	| 'head'
	| 'options'
	| 'patch'
	| 'post'
	| 'put'
	| 'query'
	| 'trace';

/** What a file's path says it is: an api/ route with its method and address, a middleware/ file, or neither. */
export type RequestFileRoute =
	| { readonly file: string; readonly kind: 'none' }
	| {
			readonly file: string;
			readonly kind: 'api';
			readonly method: ApiRequestFileMethod;
			readonly route: ApiRequestFileRoute;
	  }
	| { readonly file: string; readonly kind: 'middleware' };

export type RequestFileParseResult =
	| {
			readonly diagnostics: readonly [];
			readonly file: string;
			readonly kind: 'none';
	  }
	| {
			readonly cache?: ApiRequestFileCache;
			readonly defaultExport?: RequestFileDefaultExport;
			readonly diagnostics: readonly RequestFileDiagnostic[];
			readonly file: string;
			readonly kind: 'api';
			readonly method: ApiRequestFileMethod;
			readonly route: ApiRequestFileRoute;
	  }
	| {
			readonly defaultExport?: RequestFileDefaultExport;
			readonly diagnostics: readonly RequestFileDiagnostic[];
			readonly file: string;
			readonly kind: 'middleware';
	  };

export function requestFileRoute(fileId: string): RequestFileRoute {
	const file = normalizeRequestFileId(fileId);
	const apiFile = apiRelativeFile(file);
	if (apiFile) return { file, kind: 'api', ...apiRouteFromFile(apiFile) };
	if (middlewareRelativeFile(file)) return { file, kind: 'middleware' };
	return { file, kind: 'none' };
}

export function normalizeRequestFileId(fileId: string): string {
	return withoutLeadingSlash(normalize(fileId));
}

function apiRouteFromFile(apiFile: string): {
	readonly method: ApiRequestFileMethod;
	readonly route: ApiRequestFileRoute;
} {
	const withoutExtension = apiFile.slice(0, -REQUEST_FILE_EXTENSION.length);
	const rawSegments = normalize(join(withoutExtension)).split('/');
	const finalSegment = rawSegments.at(-1)!;
	const method = methodSuffix(finalSegment);

	if (method !== 'all') {
		rawSegments[rawSegments.length - 1] = finalSegment.slice(0, -(method.length + 1));
	}

	if (rawSegments.at(-1) === 'index') {
		rawSegments.pop();
	}

	const segments = rawSegments.filter(Boolean);
	const normalizedSegments = segments.map(normalizeRouteSegment);
	const pathnameSegments = normalizedSegments.map((segment) => segment.pathname);
	const patternSegments = normalizedSegments.map((segment) => segment.pattern);

	return {
		method,
		route: {
			params: normalizedSegments.flatMap((segment) => segment.params),
			pathname: requestPathname([API_DIR, ...pathnameSegments]),
			pattern: requestPathname([API_DIR, ...patternSegments]),
		},
	};
}

function normalizeRouteSegment(segment: string): NormalizedRequestRouteSegment {
	const catchAll = segment.match(/^\[\.\.\.([A-Za-z_$][\w$]*)\]$/);
	if (catchAll) {
		return {
			params: [{ kind: 'catch-all', name: catchAll[1]! }],
			pathname: '**',
			pattern: `[...${catchAll[1]}]`,
		};
	}

	const dynamic = segment.match(/^\[([A-Za-z_$][\w$]*)\]$/);
	if (dynamic) {
		return {
			params: [{ kind: 'dynamic', name: dynamic[1]! }],
			pathname: `:${dynamic[1]}`,
			pattern: `[${dynamic[1]}]`,
		};
	}

	return {
		params: [],
		pathname: segment,
		pattern: segment,
	};
}

function requestPathname(segments: readonly string[]): string {
	if (segments.length === 0) {
		return '/';
	}

	const [base, ...rest] = segments;
	return withLeadingSlash(joinURL(base!, ...rest));
}

function methodSuffix(finalSegment: string): ApiRequestFileMethod {
	const suffix = finalSegment.split('.').at(-1);
	return suffix && HTTP_METHODS.has(suffix) ? (suffix as ApiRequestFileMethod) : 'all';
}

function apiRelativeFile(file: string): string | undefined {
	if (!isRequestModuleFile(file) || file === API_DIR || !file.startsWith(`${API_DIR}/`)) {
		return undefined;
	}

	return relative(API_DIR, file);
}

function middlewareRelativeFile(file: string): string | undefined {
	if (
		!isRequestModuleFile(file) ||
		file === MIDDLEWARE_DIR ||
		!file.startsWith(`${MIDDLEWARE_DIR}/`)
	) {
		return undefined;
	}

	return relative(MIDDLEWARE_DIR, file);
}

function isRequestModuleFile(file: string): boolean {
	return extname(file) === REQUEST_FILE_EXTENSION && basename(file) !== REQUEST_FILE_EXTENSION;
}
