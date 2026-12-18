import { expect, test } from 'vitest';
import {
	parseRequestFile,
	requestHandlerModuleSource,
} from '../src/vite/request-file-exports.ts';

test('classifies non-request files as neither API nor middleware', () => {
	expect(parseRequestFile('pages/index.tsrx', 'export default function Page() {}')).toEqual({
		diagnostics: [],
		file: 'pages/index.tsrx',
		kind: 'none',
	});
});

test('parses API method suffixes, route params, and default functions', () => {
	expect(
		parseRequestFile(
			'api/users/[id].get.ts',
			'export default async function (http) { return http.params.id; }',
		),
	).toMatchObject({
		defaultExport: {
			kind: 'function',
			parameterName: 'http',
		},
		diagnostics: [],
		file: 'api/users/[id].get.ts',
		kind: 'api',
		method: 'get',
		route: {
			params: [{ kind: 'dynamic', name: 'id' }],
			pathname: '/api/users/:id',
			pattern: '/api/users/[id]',
		},
	});
});

test('parses catch-all API params and all-method endpoints', () => {
	expect(
		parseRequestFile(
			'api/proxy/[...path].ts',
			'const route = async (http) => http.params.path; export default route;',
		),
	).toMatchObject({
		defaultExport: { kind: 'function', parameterName: 'http' },
		diagnostics: [],
		kind: 'api',
		method: 'all',
		route: {
			params: [{ kind: 'catch-all', name: 'path' }],
			pathname: '/api/proxy/**',
			pattern: '/api/proxy/[...path]',
		},
	});
});

test('parses endpoint cache metadata and middleware default functions', () => {
	expect(
		parseRequestFile(
			'api/posts.get.ts',
			'export const cache = { maxAge: 60 }; export default function () {}',
		),
	).toMatchObject({
		cache: { maxAge: 60 },
		diagnostics: [],
		kind: 'api',
		method: 'get',
	});
	expect(
		parseRequestFile(
			'middleware/01.auth.ts',
			'export default async (http) => { http.locals.user = {}; };',
		),
	).toMatchObject({
		defaultExport: { kind: 'function', parameterName: 'http' },
		diagnostics: [],
		file: 'middleware/01.auth.ts',
		kind: 'middleware',
	});
});

test('diagnoses invalid request files', () => {
	expect(parseRequestFile('api/posts.get.ts', 'export const value = 1;').diagnostics).toEqual([
		{ code: 'missing-default-function', message: 'API files must default export a function.' },
	]);
	expect(
		parseRequestFile(
			'api/posts.ts',
			'export async function GET() { return {}; } export default function () {}',
		).diagnostics,
	).toEqual([
		{
			code: 'http-method-export',
			message: 'Do not export GET; the HTTP method comes from the filename.',
		},
	]);
	expect(
		parseRequestFile(
			'api/posts.get.ts',
			'export const cache = 60; export default function () {}',
		).diagnostics,
	).toEqual([
		{
			code: 'invalid-cache-metadata',
			message: 'Use export const cache for endpoint cache metadata.',
		},
	]);
});

test('serves API and middleware files through the router handler, importing the author file as written', () => {
	const handlerModule = (file: string, source: string) =>
		requestHandlerModuleSource(parseRequestFile(file, source), `/app/${file}`);
	expect(
		handlerModule('api/users/[id].get.ts', 'export default async function (http) { return http.params.id; }'),
	).toBe(`import handler from "/app/api/users/[id].get.ts";
import { endpointHandler } from "@markless/router/vite/runtime/request-handler";
import { changesRelayReady } from "virtual:markless-router/changes-relay";
export default endpointHandler(handler, undefined, changesRelayReady);
`);
	expect(
		handlerModule('api/posts.get.ts', 'export const cache = { maxAge: 60 }; export default function () {}'),
	).toBe(`import handler, { cache } from "/app/api/posts.get.ts";
import { cachedEndpointHandler } from "@markless/router/vite/runtime/cached-request-handler";
export default cachedEndpointHandler(handler, cache);
`);
	expect(
		handlerModule('middleware/01.auth.ts', 'const auth = (http) => { http.locals.user = {}; }; export default auth;'),
	).toBe(`import handler from "/app/middleware/01.auth.ts";
import { middlewareHandler } from "@markless/router/vite/runtime/request-handler";
export default middlewareHandler(handler);
`);
	// A file the router cannot wrap, such as one exporting a ready Nitro handler, is served as it is.
	expect(handlerModule('api/raw.ts', 'export default defineHandler(() => "raw");')).toBe(
		'export { default } from "/app/api/raw.ts";\n',
	);
});

test('reads the default export and cache metadata from the module, whatever its shape', () => {
	expect(
		parseRequestFile('api/a.ts', 'function answer(http) {}\nexport { answer as default };'),
	).toMatchObject({ defaultExport: { kind: 'function', parameterName: 'http' }, diagnostics: [] });
	expect(
		parseRequestFile(
			'api/b.get.ts',
			'const cache = { maxAge: 5 };\nexport { cache };\nexport default (http) => http;',
		),
	).toMatchObject({ cache: { maxAge: 5 }, diagnostics: [] });
	// A comment or string that looks like an export is not one.
	expect(
		parseRequestFile(
			'api/c.ts',
			'// export default function fake() {}\nconst text = "export const cache = { maxAge: 1 };";\nexport default function real(http) { return text; }',
		),
	).toMatchObject({ defaultExport: { kind: 'function', parameterName: 'http' }, diagnostics: [] });
	expect(parseRequestFile('api/c.ts', 'export default function real() {}')).not.toHaveProperty('cache');
	expect(
		parseRequestFile('api/d.ts', 'export let cache = { maxAge: 1 }; export default () => 1;').diagnostics,
	).toEqual([{ code: 'invalid-cache-metadata', message: 'Use export const cache for endpoint cache metadata.' }]);
});
