import { builtinModules } from 'node:module';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'pathe';
import {
	build,
	createLogger,
	createServer,
	optimizeDeps,
	resolveConfig,
	type InlineConfig,
	type Plugin,
} from 'vite';
import { afterEach, beforeAll, describe, expect, test } from 'vitest';
import {
	browserNodeGuard,
	importChain,
	isNodeBuiltinSpecifier,
	isEnvFileIn,
	nodeGlobalUses,
	SERVER_ENV_READ_PATH,
	SERVER_IN_BROWSER_ERROR,
	serverEnvReads,
	serverInBrowserMessage,
	serverOnlyCodeIn,
} from '../src/vite/browser-node-guard.ts';
import { scanBrowserFile } from '../../../scripts/ci/browser-output-scan.mjs';

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
	for (const cleanup of cleanups.splice(0)) await cleanup();
});

async function app(files: Record<string, string>): Promise<string> {
	const root = await mkdtemp(join(await realpath(tmpdir()), 'markless-node-guard-'));
	cleanups.push(() => rm(root, { recursive: true, force: true }));
	for (const [file, source] of Object.entries(files)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
	return root;
}

const html = '<!doctype html><script type="module" src="./main.ts"></script>';

async function buildFailure(root: string, config: InlineConfig = {}): Promise<string> {
	try {
		await build({
			root,
			configFile: false,
			logLevel: 'silent',
			...config,
			build: { write: false, ...config.build },
			plugins: [browserNodeGuard(), ...(config.plugins ?? [])],
		});
	} catch (error) {
		return (error as Error).message;
	}
	return '';
}

describe('a browser build fails on Node code', () => {
	test('a direct node: import names the chain from the page entry', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { hostname } from 'node:os';\nconsole.log(hostname);",
		});
		const message = await buildFailure(root);
		expect(message).toContain('MARKLESS_NODE_IN_BROWSER');
		expect(message).toContain(
			['  index.html', '  → main.ts', '      imports "node:os", a Node built-in module'].join('\n'),
		);
		expect(message).toContain('Fix: move what the browser side needs');
	});

	test('a bare built-in hidden behind export * and a named re-export', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { PORT, isMac, run } from './cli/index.ts';\nconsole.log(PORT, isMac, run);",
			'cli/index.ts': "export * from './ports.ts';\nexport { run } from './spawn.ts';",
			'cli/ports.ts': "export * from './env.ts';\nexport const PORT = 5173;",
			'cli/env.ts': "import { platform } from 'os';\nexport const isMac = () => platform() === 'darwin';",
			'cli/spawn.ts': "import { spawn } from 'child_process';\nexport const run = () => spawn('ls');",
		});
		const message = await buildFailure(root);
		expect(message).toContain(
			[
				'  index.html',
				'  → main.ts',
				'  → cli/index.ts',
				'  → cli/ports.ts',
				'  → cli/env.ts',
				'      imports "os", a Node built-in module',
			].join('\n'),
		);
		expect(message).toContain(
			['  → cli/index.ts', '  → cli/spawn.ts', '      imports "child_process"'].join('\n'),
		);
	});

	test('a dynamic import() is marked in the chain', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "document.onclick = () => import('./lazy.ts');",
			'lazy.ts': "import { readFile } from 'node:fs/promises';\nexport { readFile };",
		});
		expect(await buildFailure(root)).toContain(
			['  → main.ts', '  → import() lazy.ts', '      imports "node:fs/promises"'].join('\n'),
		);
	});

	test('a package whose browser resolution is Node code', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { detect } from 'agent-detect';\nconsole.log(detect());",
			'node_modules/agent-detect/package.json': JSON.stringify({
				name: 'agent-detect',
				type: 'module',
				exports: { '.': './index.js' },
			}),
			'node_modules/agent-detect/index.js':
				"import { execFileSync } from 'node:child_process';\nexport const detect = () => execFileSync('ps');",
		});
		expect(await buildFailure(root)).toContain(
			[
				'  → main.ts',
				'  → node_modules/agent-detect/index.js',
				'      imports "node:child_process", a Node built-in module',
			].join('\n'),
		);
	});

	test('a package that reads a Node-only global', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { here } from 'cwd-pkg';\nconsole.log(here());",
			'node_modules/cwd-pkg/package.json': JSON.stringify({
				name: 'cwd-pkg',
				type: 'module',
				exports: './index.js',
			}),
			'node_modules/cwd-pkg/index.js': 'export const here = () => process.cwd();',
		});
		expect(await buildFailure(root)).toContain(
			['  → node_modules/cwd-pkg/index.js', '      uses `process` at 1:27'].join('\n'),
		);
	});

	test("a module its package's browser field removes is a Vite browser stand-in too", async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { load } from 'split-pkg';\nconsole.log(load);",
			'node_modules/split-pkg/package.json': JSON.stringify({
				name: 'split-pkg',
				main: './index.js',
				browser: { './server.js': false },
			}),
			'node_modules/split-pkg/index.js': "export { load } from './server.js';",
			'node_modules/split-pkg/server.js': 'export const load = () => 1;',
		});
		expect(await buildFailure(root)).toContain(
			['  → node_modules/split-pkg/index.js', '      imports a module its package removes'].join(
				'\n',
			),
		);
	});

	test('a built-in marked external still fails', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { cpus } from 'node:os';\nconsole.log(cpus);",
		});
		expect(
			await buildFailure(root, { build: { rolldownOptions: { external: ['node:os'] } } }),
		).toContain('imports "node:os"');
	});

	test('a web worker bundle', async () => {
		const root = await app({
			'index.html': html,
			'main.ts':
				"new Worker(new URL('./compile-worker.ts', import.meta.url), { type: 'module' });",
			'compile-worker.ts': "import { join } from 'node:path';\nself.postMessage(join('a', 'b'));",
		});
		expect(await buildFailure(root, { worker: { format: 'es' } })).toContain(
			['  compile-worker.ts', '      imports "node:path", a Node built-in module'].join('\n'),
		);
	});

	test('a library build for the browser, which leaves process.env to the app that bundles it', async () => {
		const root = await app({
			'index.ts': [
				"import { tmpdir } from 'node:os';",
				'export const debug = process.env.NODE_ENV !== "production";',
				'export const scratch = tmpdir;',
			].join('\n'),
		});
		const message = await buildFailure(root, {
			build: { lib: { entry: join(root, 'index.ts'), formats: ['es'] } },
		});
		expect(message).toContain('      imports "node:os", a Node built-in module');
		expect(message).not.toContain('uses `process`');
	});

	test('Node-only globals, each with its line and column', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': [
				'console.log(__dirname);',
				"export const bytes = Buffer.from('a');",
				'export const cwd = process.cwd();',
			].join('\n'),
		});
		const message = await buildFailure(root);
		expect(message).toContain('uses `__dirname` at 1:13');
		expect(message).toContain('uses `Buffer` at 2:22');
		expect(message).toContain('uses `process` at 3:20');
	});
});

describe('a browser build still passes', () => {
	let output: { output: Array<{ type: string; fileName: string; code?: string }> };
	// Builds a whole app from its own config file, which loads the plugins and the compiler.
	beforeAll(async () => {
		const fixture = join(import.meta.dirname, '../fixtures/vite-node-in-browser');
		output = (await build({
			root: fixture,
			configFile: join(fixture, 'vite.config.ts'),
			logLevel: 'silent',
			build: { write: false },
		})) as typeof output;
	}, 60_000);

	test("a page that uses one constant from a CLI barrel ships none of the CLI's Node code", () => {
		const chunks = output.output.filter((file) => file.type === 'chunk');
		expect(chunks.length).toBeGreaterThan(0);
		for (const chunk of chunks) expect(scanBrowserFile(chunk.code!), chunk.fileName).toEqual([]);
	});

	test('code that only tests for Node, and process.env reads Vite replaces', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': [
				"export const mode = process.env.NODE_ENV === 'production' ? 'prod' : 'dev';",
				"export const isNode = typeof process !== 'undefined' && process.versions?.node;",
				"export const bytes = typeof Buffer === 'undefined' ? new Uint8Array() : Buffer.from('a');",
				'export const own = ((process) => process.cwd())({ cwd: () => "/" });',
				"var use_buffer = typeof Buffer !== 'undefined';",
				'export function crc(bstr: string) {',
				'	if (use_buffer) return new Buffer(bstr).length;',
				'	return bstr.length;',
				'}',
			].join('\n'),
		});
		expect(await buildFailure(root)).toBe('');
	});

	test("a dependency that uses Buffer only where 'Buffer' in globalThis came out true", async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { indexOf } from 'search';\nexport const find = indexOf();",
			'node_modules/search/package.json': '{ "name": "search", "type": "module", "main": "index.js" }',
			'node_modules/search/index.js': [
				'export function indexOf() {',
				"	if ('Buffer' in globalThis && !('Bun' in globalThis || 'Deno' in globalThis)) {",
				'		return (chunk, needle) => Buffer.prototype.indexOf.call(chunk, needle);',
				'	}',
				'	return (chunk, needle) => chunk.indexOf(needle);',
				'}',
			].join('\n'),
		});
		expect(await buildFailure(root)).toBe('');
	});

	test('a typeof flag that can change, or tests another global, still fails', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': [
				"var reassigned = typeof Buffer !== 'undefined';",
				'reassigned = true;',
				"var otherGlobal = typeof process !== 'undefined';",
				"let twice = typeof Buffer !== 'undefined';",
				'export function setTwice(value: boolean) { twice = value; }',
				"export function byParameter(flag = typeof Buffer !== 'undefined') {",
				"	if (flag) return Buffer.from('a');",
				'}',
				"export const a = reassigned ? Buffer.from('a') : null;",
				"export const b = otherGlobal ? Buffer.from('b') : null;",
				"export const c = twice ? Buffer.from('c') : null;",
			].join('\n'),
		});
		const message = await buildFailure(root);
		expect(message).toContain('MARKLESS_NODE_IN_BROWSER');
		expect(message.match(/uses `Buffer` at \d+:\d+, a global only Node has/g)).toHaveLength(4);
	});

	test('a plugin that answers a built-in with a browser module', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { readFileSync } from 'node:fs';\nconsole.log(readFileSync('a'));",
			'memory-fs.ts': 'export const readFileSync = (path: string) => path;',
		});
		const swap: Plugin = {
			name: 'memory-fs',
			enforce: 'pre',
			resolveId: (source) => (source === 'node:fs' ? join(root, 'memory-fs.ts') : null),
		};
		expect(await buildFailure(root, { plugins: [swap] })).toBe('');
	});

	test('a resolve another plugin makes to read the graph, of a built-in no browser module imports', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': 'console.log(1);',
			'server/half.ts': "import { hostname } from 'os';\nexport const host = hostname;",
		});
		const reader: Plugin = {
			name: 'graph-reader',
			async transform(_code, id) {
				if (!id.endsWith('/main.ts')) return null;
				await this.resolve('os', join(root, 'server/half.ts'));
				await this.resolve('node:fs', id, { skipSelf: true });
				return null;
			},
		};
		expect(await buildFailure(root, { plugins: [reader] })).toBe('');
	});

	test('a server build may import Node built-ins', async () => {
		const root = await app({
			'server.ts': "import { readFileSync } from 'node:fs';\nexport const read = readFileSync;",
		});
		expect(
			await buildFailure(root, {
				build: { ssr: true, rolldownOptions: { input: join(root, 'server.ts') } },
			}),
		).toBe('');
	});
});

test('a dev server refuses the request with the chain it was reached through', async () => {
	const root = await app({
		'main.ts': "import { PORT } from './cli/index.ts';\nconsole.log(PORT);",
		'cli/index.ts': "export * from './agent.ts';\nexport const PORT = 5173;",
		'cli/agent.ts': "import { hostname } from 'node:os';\nexport const host = hostname;",
	});
	const server = await createServer({
		root,
		configFile: false,
		logLevel: 'silent',
		server: { middlewareMode: true, ws: false, watch: null },
		optimizeDeps: { noDiscovery: true, include: [] },
		plugins: [browserNodeGuard()],
	});
	cleanups.push(() => server.close());
	const client = server.environments.client!;
	await client.transformRequest('/main.ts');
	await client.transformRequest('/cli/index.ts');
	await expect(client.transformRequest('/cli/agent.ts')).rejects.toThrow(
		['  main.ts', '  → cli/index.ts', '  → cli/agent.ts', '      imports "node:os"'].join('\n'),
	);
});

test("the dev server's dependency pre-bundling refuses a package that reaches Node", async () => {
	const root = await app({
		'node_modules/agent-detect/package.json': JSON.stringify({
			name: 'agent-detect',
			type: 'module',
			exports: { '.': './index.js' },
		}),
		'node_modules/agent-detect/index.js':
			"export * from './probe.js';\nexport const name = 'agent-detect';",
		'node_modules/agent-detect/probe.js':
			"import { execFileSync } from 'node:child_process';\nexport const probe = () => execFileSync('ps');",
	});
	const config = await resolveConfig(
		{
			root,
			configFile: false,
			logLevel: 'silent',
			optimizeDeps: { include: ['agent-detect'], noDiscovery: true },
			plugins: [browserNodeGuard()],
		},
		'serve',
	);
	await expect(optimizeDeps(config, true)).rejects.toThrow(
		[
			'  node_modules/agent-detect/index.js',
			'  → node_modules/agent-detect/probe.js',
			'      imports "node:child_process", a Node built-in module',
		].join('\n'),
	);
});

describe('Node-only globals', () => {
	test.each([
		['__dirname', 'export const here = __dirname;'],
		['__filename', 'export const file = __filename;'],
		['global', 'export const root = global;'],
		['Buffer', "export const bytes = Buffer.from('a');"],
		['process', 'export const argv = process.argv;'],
		['require', "export const path = require.resolve('x');"],
		['require', 'export const load = (name) => require(name);'],
	])('%s in %s is a use', (name, code) => {
		expect(nodeGlobalUses(code).map((use) => use.name)).toEqual([name]);
	});

	test.each([
		"export const env = process.env.NODE_ENV;",
		"export const api = process.env.API_URL;",
		"export const hasBuffer = typeof Buffer !== 'undefined';",
		"export const node = typeof process === 'object' ? process.version : undefined;",
		"if (typeof __dirname === 'string') console.log(__dirname);",
		"export const dep = require('react');",
		'export function own(require, process) { return require(process.argv); }',
		'export const prop = { process: 1, Buffer: 2 }.process;',
		'// process.cwd() in a comment',
		"export const text = 'process.cwd()';",
	])('%s is not a use', (code) => {
		expect(nodeGlobalUses(code)).toEqual([]);
	});

	test.each([
		"var use_buffer = typeof Buffer !== 'undefined';\nexport function crc(s) { if (use_buffer) return new Buffer(s); return s; }",
		"const has = typeof Buffer < 'u';\nexport const b = has && Buffer.from('a');",
		"const has = typeof Buffer < 'u';\nexport const b = (ready && !(has)) ? null : Buffer.from('a');",
		"function f() { var has = typeof process === 'object'; return has || typeof window !== 'undefined' ? process : null; }",
	])('a never-reassigned typeof flag guards: %s', (code) => {
		expect(nodeGlobalUses(code)).toEqual([]);
	});

	test.each([
		["var flag = typeof Buffer !== 'undefined';\nflag = true;\nexport const b = flag ? Buffer.from('a') : null;", 'reassigned'],
		["let flag = typeof Buffer !== 'undefined';\nexport const off = () => { flag = false; };\nexport const b = flag && Buffer.from('a');", 'let written twice'],
		["var flag = typeof Buffer !== 'undefined';\nvar flag = true;\nexport const b = flag ? Buffer.from('a') : null;", 'declared twice'],
		["let flag;\nflag = typeof Buffer !== 'undefined';\nexport const b = flag ? Buffer.from('a') : null;", 'written after its declaration'],
		["var flag = typeof process !== 'undefined';\nexport const b = flag ? Buffer.from('a') : null;", 'tests another global'],
		["export function f(flag = typeof Buffer !== 'undefined') { if (flag) return Buffer.from('a'); }", 'parameter'],
		["import { flag } from './flags.js';\nexport const b = flag ? Buffer.from('a') : null;", 'imported'],
		["export let flag = typeof Buffer !== 'undefined';\nexport const b = flag ? Buffer.from('a') : null;", 'exported let'],
		["const flag = typeof Buffer !== 'undefined';\nexport const b = String(flag) ? Buffer.from('a') : null;", 'read through a call'],
		["const flag = typeof Buffer !== 'undefined';\nexport const b = flag ? null : 0;\nexport const c = Buffer.from('a');", 'outside the branch'],
	])('%s (%s) is still a use', (code) => {
		expect(nodeGlobalUses(code).map((use) => use.name)).toEqual(['Buffer']);
	});

	test.each([
		"export function indexOf() {\n\tif ('Buffer' in globalThis && !('Bun' in globalThis || 'Deno' in globalThis)) {\n\t\treturn (chunk, needle) => Buffer.prototype.indexOf.call(chunk, needle);\n\t}\n\treturn null;\n}",
		"export const b = 'Buffer' in globalThis ? Buffer.from('a') : null;",
		"export const b = ('Buffer' in window) && Buffer.from('a');",
		"export const b = !('Buffer' in self) ? null : Buffer.from('a');",
		"export const b = !('Buffer' in globalThis) || Buffer.from('a');",
		"export function f() { if (!('process' in globalThis)) { return null; } else { return process.version; } }",
	])('a test that the global object holds the name guards: %s', (code) => {
		expect(nodeGlobalUses(code)).toEqual([]);
	});

	test.each([
		["export const b = 'Buffer' in globalThis ? null : Buffer.from('a');", 'the branch where it is absent'],
		["export const b = ('Buffer' in globalThis || ready) && Buffer.from('a');", 'one side of ||'],
		["export const b = !('Buffer' in globalThis) && Buffer.from('a');", 'negated'],
		["const globalThis = {};\nexport const b = 'Buffer' in globalThis ? Buffer.from('a') : null;", 'a local named globalThis'],
		["export const b = 'process' in globalThis ? Buffer.from('a') : null;", 'tests another global'],
		["const box = { Buffer: 1 };\nexport const b = 'Buffer' in box ? Buffer.from('a') : null;", 'tests a local object'],
		["export const b = 'Buffer' in globalThis;\nexport const c = Buffer.from('a');", 'outside the branch'],
	])('%s (%s) is still a use', (code) => {
		expect(nodeGlobalUses(code).map((use) => use.name)).toEqual(['Buffer']);
	});
});

test('the chain is the shortest path from an entry, with each dynamic step marked', () => {
	const importers: Record<string, { static: string[]; dynamic: string[] }> = {
		leaf: { static: ['barrel', 'deep'], dynamic: [] },
		barrel: { static: [], dynamic: ['page'] },
		deep: { static: ['deeper'], dynamic: [] },
		deeper: { static: ['page'], dynamic: [] },
		page: { static: [], dynamic: [] },
	};
	expect(
		importChain(
			{
				importers: (id) => importers[id]!,
				isEntry: (id) => id === 'page',
			},
			'leaf',
		),
	).toEqual([
		{ id: 'page', dynamic: false },
		{ id: 'barrel', dynamic: true },
		{ id: 'leaf', dynamic: false },
	]);
});

test('a chain through browser-run code names that code, what runs it, and how to fix it', () => {
	const site = {
		symbolId: 'symbol:2',
		kind: 'async-computed-runner' as const,
		what: 'the async computed "total" (`async () => totalFor(rows)`)',
		runsWhen: 'it runs again in the browser when `rows` changes',
		importSources: ['../server/reads.ts'],
	};
	const message = serverInBrowserMessage(
		'client',
		[{ kind: 'server-env', importer: '/app/server/reads.ts', names: ['API_KEY'] }],
		() => [
			{ id: '/app/pages/report.tsui', dynamic: false },
			{
				id: '\0virtual:markless:symbol:%2Fapp%2Fpages%2Freport.tsui:symbol%3A2',
				dynamic: true,
			},
			{ id: '/app/server/reads.ts', dynamic: false },
		],
		'/app',
		undefined,
		(id) => (id.includes('symbol%3A2') ? site : undefined),
	);
	const lines = message.split('\n');
	expect(lines[0]).toBe(
		`MARKLESS_SERVER_IN_BROWSER: ${site.what} reads a server env value or env file, but ${site.runsWhen}.`,
	);
	const at = lines.findIndex((line) => line.includes('(Markless symbol module)'));
	expect(lines[at + 1]).toBe(`      ${site.what} is browser code: ${site.runsWhen}`);
	expect(message).toContain(
		`Fix for ${site.what}: code that runs in the browser after the page wakes`,
	);
});

test('server-only code is defined once: Node-only globals anywhere, server env reads in app code, env files in envDir', () => {
	expect(
		serverOnlyCodeIn('/app/lib/a.ts', 'export const key = process.env.API_KEY;', '/app'),
	).toBe('reads process.env.API_KEY');
	expect(
		serverOnlyCodeIn(
			'/app/node_modules/pkg/a.js',
			'export const key = process.env.API_KEY;',
			'/app',
		),
	).toBeUndefined();
	expect(serverOnlyCodeIn('/app/lib/b.ts', 'export const dir = __dirname;', '/app')).toContain(
		'__dirname',
	);
	expect(
		serverOnlyCodeIn('/app/lib/c.ts', 'export const mode = process.env.NODE_ENV;', '/app'),
	).toBeUndefined();
	expect(isEnvFileIn('/app', '/app/.env.local')).toBe(true);
	expect(isEnvFileIn('/app', '/app/lib/.env')).toBe(false);
});

test('built-in specifiers come from Node, so a package that shares a prefix is not one', () => {
	expect(['node:os', 'bun:sqlite', 'fs', 'fs/promises', 'child_process'].every(isNodeBuiltinSpecifier)).toBe(
		true,
	);
	expect(['fsevents', 'os-utils', 'pathe', './fs'].some(isNodeBuiltinSpecifier)).toBe(false);
});

describe('server env reads', () => {
	test.each([
		['export const key = process.env.API_KEY;', ['API_KEY']],
		['export const all = process.env;', ['process.env']],
		["export const one = process.env['API_KEY'];", ['process.env']],
		['export const key = () => process.env.API_KEY?.trim();', ['API_KEY']],
	])('%s reads %j', (code, names) => {
		expect(serverEnvReads(code).map((read) => read.name)).toEqual(names);
	});

	test.each([
		'export const mode = process.env.NODE_ENV;',
		"export const key = typeof process !== 'undefined' ? process.env.API_KEY : undefined;",
		"process.env.API_KEY = 'set';",
		"[process.env.API_KEY] = ['set'];",
		"for (process.env.API_KEY of ['set']);",
		'export function own(process) { return process.env.API_KEY; }',
	])('%s is not a read', (code) => {
		expect(serverEnvReads(code)).toEqual([]);
	});
});

describe('a browser build that keeps server code or a server env read', () => {
	async function guardedBuild(root: string): Promise<string> {
		try {
			await build({
				root,
				configFile: false,
				logLevel: 'silent',
				build: { write: false },
				plugins: [browserNodeGuard()],
			});
		} catch (error) {
			return (error as Error).message;
		}
		return '';
	}

	test('an env read the page keeps fails with the chain and the variable', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': "import { key } from './key.ts';\nconsole.log(key());",
			'key.ts': 'export const key = () => process.env.API_KEY;',
		});
		const message = await guardedBuild(root);
		expect(message).toContain(SERVER_IN_BROWSER_ERROR);
		expect(message).toContain('  → key.ts\n      reads process.env.API_KEY, which the browser gets as undefined');
	});

	test('an env read only under import.meta.env.SSR, or in a package, builds', async () => {
		const root = await app({
			'index.html': html,
			'main.ts': [
				"import { debug } from 'logger';",
				'export const key = () => (import.meta.env.SSR ? process.env.API_KEY : undefined);',
				'console.log(key(), debug);',
			].join('\n'),
			'node_modules/logger/package.json': '{ "name": "logger", "type": "module", "main": "index.js" }',
			'node_modules/logger/index.js': 'export const debug = process.env.LOG_LEVEL;',
		});
		expect(await guardedBuild(root)).toBe('');
	});

	test.each(['raw', 'url'])(
		'an env file imported with ?%s fails and its text ships nowhere',
		async (query) => {
			const root = await app({
				'index.html': html,
				'main.ts': `import env from './.env.local?${query}';\nconsole.log(env);`,
				'.env.local': 'VENDOR_API_KEY=dotenv-local-key-61f0',
			});
			const message = await guardedBuild(root);
			expect(message).toContain(SERVER_IN_BROWSER_ERROR);
			expect(message).toContain('  → .env.local\n      is an env file');
			expect(message).not.toContain('dotenv-local-key-61f0');
		},
	);

	test('a web worker bundle that keeps a server env read fails', async () => {
		const root = await app({
			'index.html': html,
			'main.ts':
				"new Worker(new URL('./total-worker.ts', import.meta.url), { type: 'module' });",
			'total-worker.ts': "import { total } from './total.ts';\nself.postMessage(total());",
			'total.ts': 'export const total = () => process.env.API_KEY;',
		});
		const message = await build({
			root,
			configFile: false,
			logLevel: 'silent',
			build: { write: false },
			worker: { format: 'es' },
			plugins: [browserNodeGuard()],
		}).then(
			() => '',
			(error: Error) => error.message,
		);
		expect(message).toContain(SERVER_IN_BROWSER_ERROR);
		expect(message).toContain(
			'  total-worker.ts\n  → total.ts\n      reads process.env.API_KEY, which the browser gets as undefined',
		);
	});
});

describe('the dev server', () => {
	async function devServer(root: string, printed: string[] = []) {
		const logger = createLogger('silent');
		const server = await createServer({
			root,
			configFile: false,
			customLogger: { ...logger, error: (message) => void printed.push(message) },
			server: { host: '127.0.0.1', port: 0, ws: false, watch: null },
			optimizeDeps: { noDiscovery: true, include: [] },
			plugins: [browserNodeGuard()],
		});
		cleanups.push(() => server.close());
		await server.listen();
		const { port } = server.httpServer!.address() as { port: number };
		return { server, origin: `http://127.0.0.1:${port}` };
	}

	test('refuses env files to every request', async () => {
		const root = await app({
			'main.ts': "import env from './.env?raw';\nconsole.log(env);",
			'.env': 'VENDOR_API_KEY=dotenv-key-0b3e',
		});
		const { server, origin } = await devServer(root);
		await server.environments.client!.transformRequest('/main.ts');
		const imported = await fetch(`${origin}/.env?raw`);
		const importedBody = await imported.text();
		expect(imported.status).toBe(500);
		expect(importedBody).toContain(SERVER_IN_BROWSER_ERROR);
		expect(importedBody).toContain('  .env\\n      is an env file');
		for (const path of ['/.env', '/.env?url', '/.env?import']) {
			const response = await fetch(`${origin}${path}`);
			const body = await response.text();
			expect(response.ok, path).toBe(false);
			expect(body, path).not.toContain('dotenv-key');
		}
	});

	test('a server env read throws when browser code performs it, not before, and its report prints the chain', async () => {
		const root = await app({
			'main.ts': "import { key, ssrKey } from './key.ts';\nconsole.log(ssrKey(), key());",
			'key.ts': [
				'export const key = () => process.env.API_KEY;',
				'export const ssrKey = () => (import.meta.env.SSR ? process.env.API_KEY : undefined);',
				"const fetch = () => { throw new Error('the module fetch, not the browser one'); };",
				'export const own = fetch;',
			].join('\n'),
		});
		const printed: string[] = [];
		const { server, origin } = await devServer(root, printed);
		const client = server.environments.client!;
		await client.transformRequest('/main.ts');
		const transformed = await client.transformRequest('/key.ts');
		expect(transformed!.code).not.toContain(root);
		const key = (await import(`data:text/javascript,${encodeURIComponent(transformed!.code)}`)) as {
			key: () => unknown;
			ssrKey: () => unknown;
		};
		expect(key.ssrKey()).toBeUndefined();
		expect(printed).toEqual([]);
		const browserFetch = globalThis.fetch;
		const reported: string[] = [];
		globalThis.fetch = (async (url: string) => {
			reported.push(url);
			return new Response(null, { status: 204 });
		}) as typeof fetch;
		try {
			expect(() => key.key()).toThrow(SERVER_IN_BROWSER_ERROR);
		} finally {
			globalThis.fetch = browserFetch;
		}
		expect(reported).toEqual([`${SERVER_ENV_READ_PATH}?from=key.ts&name=API_KEY`]);

		const report = await fetch(`${origin}${SERVER_ENV_READ_PATH}?from=key.ts&name=API_KEY`);
		expect(report.status).toBe(204);
		expect(await report.text()).toBe('');
		expect(printed.join('\n')).toContain(['  main.ts', '  → key.ts', '      reads process.env.API_KEY'].join('\n'));
		expect(printed.join('\n')).not.toContain(root);
		expect((await fetch(`${origin}${SERVER_ENV_READ_PATH}?from=other.ts&name=API_KEY`)).status).toBe(404);
		expect((await fetch(`${origin}//`)).status).not.toBe(500);
	});
});

describe('the guard judges what the browser keeps, through any shape of re-export', () => {
	type Rule = 'builtin' | 'global' | 'env read' | 'env file';
	type Mode = 'build' | 'worker' | 'dev';
	const rules: Rule[] = ['builtin', 'global', 'env read', 'env file'];
	const modes: Mode[] = ['build', 'worker', 'dev'];
	const leafSource: Record<Rule, string> = {
		builtin: "import { hostname } from 'node:os';\nexport const thing = () => hostname();",
		global: 'export const thing = () => process.cwd();',
		'env read': 'export const thing = () => process.env.API_KEY;',
		'env file': "import text from './.env.local?raw';\nexport const thing = () => text;",
	};
	const finding: Record<Rule, (module: string) => string> = {
		builtin: (module) => `  → ${module}\n      imports "node:os", a Node built-in module`,
		global: (module) => `  → ${module}\n      uses \`process\``,
		'env read': (module) => `  → ${module}\n      reads process.env.API_KEY`,
		'env file': () => '.env.local\n      is an env file',
	};

	type Shape = { files: Record<string, string>; uses: string; reported: string };
	function dropped(variant: 'own' | 're-export' | 'import', rule: Rule, keep: boolean): Shape {
		const label = "export const label = 'label';";
		const mixed = {
			own: `${leafSource[rule]}\n${label}`,
			're-export': `export { thing } from './leaf.ts';\n${label}`,
			import: `import { thing as leafThing } from './leaf.ts';\nexport const thing = () => leafThing();\n${label}`,
		}[variant];
		const owner = variant === 'own' ? 'mixed.ts' : 'leaf.ts';
		return {
			files: { 'mixed.ts': mixed, ...(variant === 'own' ? {} : { 'leaf.ts': leafSource[rule] }) },
			uses: keep
				? "import { thing } from './mixed.ts';\nconsole.log(thing());"
				: "import { label } from './mixed.ts';\nconsole.log(label);",
			reported: finding[rule](owner),
		};
	}
	function barrel(kind: 'export *' | 'named' | 'namespace', levels: 1 | 2, rule: Rule): Shape {
		const inner = {
			'export *': "export * from './leaf.ts';",
			named: "export { thing } from './leaf.ts';",
			namespace: "export * as ns from './leaf.ts';",
		}[kind];
		const outer = {
			'export *': "export * from './barrel.ts';",
			named: "export { thing } from './barrel.ts';",
			namespace: "export { ns } from './barrel.ts';",
		}[kind];
		const entry = levels === 1 ? 'barrel.ts' : 'outer.ts';
		const files: Record<string, string> = { 'leaf.ts': leafSource[rule], 'barrel.ts': inner };
		if (levels === 2) files['outer.ts'] = outer;
		return {
			files,
			uses:
				kind === 'namespace'
					? `import { ns } from './${entry}';\nconsole.log(ns.thing());`
					: `import { thing } from './${entry}';\nconsole.log(thing());`,
			reported: finding[rule]('leaf.ts'),
		};
	}

	async function outcome(mode: Mode, rule: Rule, shape: Shape): Promise<string> {
		const entry = mode === 'worker' ? 'worker.ts' : 'main.ts';
		const root = await app({
			'index.html': html,
			...(mode === 'worker'
				? { 'main.ts': "new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });" }
				: {}),
			[entry]: shape.uses,
			'.env.local': 'API_KEY=env-file-secret-90ab',
			...shape.files,
		});
		const guard = browserNodeGuard();
		if (mode !== 'dev') {
			return build({
				root,
				configFile: false,
				logLevel: 'silent',
				build: { write: false },
				worker: { format: 'es', plugins: () => [] },
				plugins: [guard],
			}).then(
				() => '',
				(error: Error) => error.message,
			);
		}
		const server = await createServer({
			root,
			configFile: false,
			logLevel: 'silent',
			server: { host: '127.0.0.1', port: 0, ws: false, watch: null },
			optimizeDeps: { noDiscovery: true, include: [] },
			plugins: [guard],
		});
		cleanups.push(() => server.close());
		await server.listen();
		const { port } = server.httpServer!.address() as { port: number };
		const client = server.environments.client!;
		// A browser requests the entry, then every module each response imports.
		const queue = [`/${entry}`];
		for (const url of queue) {
			const response = await fetch(`http://127.0.0.1:${port}${url}`);
			if (!response.ok) return (await response.text()).replaceAll('\\n', '\n').replaceAll('\\"', '"');
			const module = await client.moduleGraph.getModuleByUrl(url);
			for (const imported of module?.importedModules ?? [])
				if (!queue.includes(imported.url)) queue.push(imported.url);
		}
		return '';
	}

	const expectFailure = (message: string, rule: Rule, shape: Shape) => {
		expect(message).toContain(rule.startsWith('env') ? SERVER_IN_BROWSER_ERROR : 'MARKLESS_NODE_IN_BROWSER');
		expect(message).toContain(shape.reported);
	};

	for (const mode of modes)
		for (const rule of rules) {
			// Dev does not tree-shake: the browser requests the whole module, and an env read throws only when it runs.
			const devLoadsAll = mode === 'dev' && rule !== 'env read';
			for (const variant of ['own', 're-export', 'import'] as const) {
				test(`${mode}, ${rule}: an export the browser drops, ${variant}`, async () => {
					const shape = dropped(variant, rule, false);
					const message = await outcome(mode, rule, shape);
					if (devLoadsAll) expectFailure(message, rule, shape);
					else expect(message).toBe('');
				});
				test(`${mode}, ${rule}: the same export kept, ${variant}`, async () => {
					const shape = dropped(variant, rule, true);
					const message = await outcome(mode, rule, shape);
					if (mode === 'dev' && rule === 'env read') expect(message).toBe('');
					else expectFailure(message, rule, shape);
				});
			}
			for (const kind of ['export *', 'named', 'namespace'] as const)
				for (const levels of [1, 2] as const)
					test(`${mode}, ${rule}: kept through ${levels} ${kind} barrel${levels === 2 ? 's' : ''}`, async () => {
						const shape = barrel(kind, levels, rule);
						const message = await outcome(mode, rule, shape);
						if (mode === 'dev' && rule === 'env read') expect(message).toBe('');
						else expectFailure(message, rule, shape);
					});
		}
});

test('every module Node offers without a `node:` prefix counts as a Node built-in, and no other bare name does', () => {
	const bare = builtinModules.filter((name) => !name.includes(':'));
	expect(bare.filter((name) => !isNodeBuiltinSpecifier(name))).toEqual([]);
	for (const name of ['node:sqlite', 'bun:test']) expect(isNodeBuiltinSpecifier(name)).toBe(true);
	for (const name of ['fsevents', 'events-lite', 'url-join', './fs']) expect(isNodeBuiltinSpecifier(name)).toBe(false);
});
