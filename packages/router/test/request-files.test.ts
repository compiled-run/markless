import { describe, expect, test } from 'vitest';
import {
	parseRequestFile,
	requestFileModule,
	requestHandlerModuleSource,
} from '../src/vite/request-file-exports.ts';

test('classifies non-request files as neither API nor middleware', () => {
	expect(parseRequestFile('pages/index.tsui', 'export default function Page() {}')).toEqual({
		diagnostics: [],
		file: 'pages/index.tsui',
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
		handlerModule(
			'api/users/[id].get.ts',
			'export default async function (http) { return http.params.id; }',
		),
	).toBe(`import handler from "/app/api/users/[id].get.ts";
import { endpointHandler } from "@markless/router/vite/runtime/request-handler";
export default endpointHandler(handler);
`);
	expect(
		handlerModule(
			'api/posts.get.ts',
			'export const cache = { maxAge: 60 }; export default function () {}',
		),
	).toBe(`import handler, { cache } from "/app/api/posts.get.ts";
import { cachedEndpointHandler } from "@markless/router/vite/runtime/cached-request-handler";
export default cachedEndpointHandler(handler, cache);
`);
	expect(
		handlerModule(
			'middleware/01.auth.ts',
			'const auth = (http) => { http.locals.user = {}; }; export default auth;',
		),
	).toBe(`import handler from "/app/middleware/01.auth.ts";
import { middlewareHandler } from "@markless/router/vite/runtime/request-handler";
export default middlewareHandler(handler);
`);
	expect(
		requestHandlerModuleSource(
			parseRequestFile('middleware/01.auth.ts', 'export default (http) => {};'),
			'/app/middleware/01.auth.ts',
			'/shop/',
		),
	).toContain('middlewareHandler(handler, "/shop/_markless/values")');
	// A file the router cannot wrap, such as one exporting a ready Nitro handler, is served as it is.
	expect(handlerModule('api/raw.ts', 'export default defineHandler(() => "raw");')).toBe(
		'export { default } from "/app/api/raw.ts";\n',
	);
});

test('reads the default export and cache metadata from the module, whatever its shape', () => {
	expect(
		parseRequestFile('api/a.ts', 'function answer(http) {}\nexport { answer as default };'),
	).toMatchObject({
		defaultExport: { kind: 'function', parameterName: 'http' },
		diagnostics: [],
	});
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
	).toMatchObject({
		defaultExport: { kind: 'function', parameterName: 'http' },
		diagnostics: [],
	});
	expect(parseRequestFile('api/c.ts', 'export default function real() {}')).not.toHaveProperty(
		'cache',
	);
	expect(
		parseRequestFile('api/d.ts', 'export let cache = { maxAge: 1 }; export default () => 1;')
			.diagnostics,
	).toEqual([
		{
			code: 'invalid-cache-metadata',
			message: 'Use export const cache for endpoint cache metadata.',
		},
	]);
});

test('reads cache metadata and handlers written with a type or parentheses', () => {
	expect(
		parseRequestFile(
			'api/e.ts',
			'export const cache = { maxAge: 60 } as const;\nexport default (<T,>(http: T) => http) satisfies Handler;',
		),
	).toMatchObject({
		cache: { maxAge: 60 },
		defaultExport: { kind: 'function', parameterName: 'http' },
		diagnostics: [],
	});
	expect(
		parseRequestFile(
			'api/f.ts',
			'function read(http: string): string;\nfunction read(http: unknown) { return http; }\nexport default read;',
		),
	).toMatchObject({ defaultExport: { kind: 'function' }, diagnostics: [] });
});

describe('a default export written in another module', () => {
	const sources: Record<string, string> = {
		'/app/features/ledger/endpoints.ts':
			"export async function listEndpoint(http) { return http.params.id; }\nexport const total = 3;\nexport { listEndpoint as renamed };\nexport * from './more.ts';",
		'/app/features/ledger/more.ts':
			"export const detailEndpoint = (http) => http.url;\nexport { rawEndpoint } from './raw.ts';\nexport { missingName } from './nowhere.ts';",
		'/app/features/ledger/raw.ts':
			"import { defineHandler } from 'nitro';\nexport const rawEndpoint = defineHandler(() => 'raw');",
		'/app/features/ledger/default.ts':
			'const run = async (request) => request;\nexport default run;',
		'/app/features/loop/a.ts': "export { b as a } from './b.ts';",
		'/app/features/loop/b.ts': "export { a as b } from './a.ts';",
	};
	const modules = {
		resolve: async (specifier: string, importer: string) => {
			if (specifier.startsWith('#features/')) return `/app/features/${specifier.slice(10)}`;
			if (!specifier.startsWith('.')) return undefined;
			const resolved = new URL(specifier, `file://${importer}`).pathname;
			return resolved in sources ? resolved : undefined;
		},
		read: async (file: string) => sources[file]!,
	};
	const moduleFor = (file: string, source: string) =>
		requestFileModule(file, `/app/${file}`, source, modules);
	const wrapped = (file: string) => `import handler from "/app/${file}";
import { endpointHandler } from "@markless/router/vite/runtime/request-handler";
export default endpointHandler(handler);
`;

	test.each([
		["export { listEndpoint as default } from '#features/ledger/endpoints.ts';"],
		[
			"import { listEndpoint } from '#features/ledger/endpoints.ts';\nexport default listEndpoint;",
		],
		[
			"import { listEndpoint as list } from '#features/ledger/endpoints.ts';\nexport { list as default };",
		],
		["import { renamed } from '#features/ledger/endpoints.ts';\nexport default (renamed);"],
		[
			"import * as ledger from '#features/ledger/endpoints.ts';\nexport default ledger.listEndpoint;",
		],
		["export { detailEndpoint as default } from '#features/ledger/endpoints.ts';"],
		["export { default } from '#features/ledger/default.ts';"],
		[
			"import run from '../../../features/ledger/default.ts';\nconst handler = run;\nexport default handler;",
		],
	])('wraps it as it wraps one written in place: %s', async (source) => {
		expect(await moduleFor('api/jobs/[id]/ledger.get.ts', source)).toEqual({
			source: wrapped('api/jobs/[id]/ledger.get.ts'),
		});
	});

	test('serves a ready Nitro handler from another module as it is', async () => {
		expect(
			await moduleFor(
				'api/raw.ts',
				"export { rawEndpoint as default } from '#features/ledger/endpoints.ts';",
			),
		).toEqual({ source: 'export { default } from "/app/api/raw.ts";\n' });
	});

	test.each([
		[
			"export { total as default } from '#features/ledger/endpoints.ts';",
			'its default export is total in /app/features/ledger/endpoints.ts, which is not a function',
		],
		[
			"export { nothing as default } from '#features/ledger/endpoints.ts';",
			'its default export is nothing in /app/features/ledger/endpoints.ts, which that module does not export',
		],
		[
			"export { missingName as default } from '#features/ledger/endpoints.ts';",
			'its default export is missingName from "./nowhere.ts" in /app/features/ledger/more.ts, which names no file the build can read',
		],
		[
			"import { handler } from 'some-package';\nexport default handler;",
			'its default export is handler from "some-package" in /app/api/jobs.get.ts, which names no file the build can read',
		],
		[
			"export { a as default } from '#features/loop/a.ts';",
			'its default export is b in /app/features/loop/b.ts, which leads back to an export already followed',
		],
		[
			"import { make } from '#features/ledger/endpoints.ts';\nexport default make();",
			'its default export is the result of a call the build cannot see is a function',
		],
		['export const value = 1;', 'it has no default export'],
	])(
		'refuses with the file and what to write when it is not a function: %s',
		async (source, reason) => {
			const result = await moduleFor('api/jobs.get.ts', source);
			expect(result).toEqual({
				error: `Markless Router: api/jobs.get.ts must default export a function, written in the file or imported from another module, but ${reason}. Write \`export default function handler(http) { ... }\` in the file, or \`export { name as default } from './module.ts'\` naming a function that module exports.`,
			});
		},
	);

	test.each(['api/jobs.get.ts', 'middleware/request.ts'])(
		'names the place of a syntax error instead of a missing default export: %s',
		async (file) => {
			const result = await moduleFor(
				file,
				"const session = 1;\nexport default function handler(http { return 'x'; }\n",
			);
			expect(result).toEqual({
				error: expect.stringMatching(
					new RegExp(`^Markless Router: ${file.replaceAll('.', '\\.')}:2:\\d+ has a syntax error: .+`),
				),
			});
			expect(result).not.toHaveProperty('error', expect.stringContaining('default export'));
		},
	);

	test('names the file with the syntax error when the default export is imported from it', async () => {
		const result = await requestFileModule(
			'api/jobs.ts',
			'/app/api/jobs.ts',
			"export { run as default } from './run.ts';",
			{ resolve: async () => '/app/api/run.ts', read: async () => 'let a = 1;\nexport function run( {\n' },
		);
		expect(result).toEqual({
			error: expect.stringMatching(/^Markless Router: \/app\/api\/run\.ts:\d+:\d+ has a syntax error: /),
		});
	});

	test('a request file with another diagnostic fails rather than being served unwrapped', async () => {
		expect(
			await moduleFor(
				'api/posts.ts',
				'export async function GET() {}\nexport default function () {}',
			),
		).toEqual({
			error: 'Markless Router: api/posts.ts: Do not export GET; the HTTP method comes from the filename.',
		});
	});
});
