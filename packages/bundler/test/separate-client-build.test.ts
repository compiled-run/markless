import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { inspect } from 'node:util';
import { join } from 'pathe';
import { createBuilder } from 'vite';
import { expect, onTestFinished, test } from 'vitest';
import { generateBuildScaleApp } from '../../../scripts/benchmarks/build-scale/generate.mjs';
import {
	buildClientInChildProcess,
	clientBuildFailureReason,
	clientBuildRequest,
	clientConfigDiffersMessage,
	configDifferences,
	parseInlineConfig,
	readableBuildFailure,
	SEPARATE_CLIENT_BUILD_ENV,
	waitForClientBuildProcess,
} from '../src/vite/separate-client-build.ts';

const packages = join(import.meta.dirname, '../..');

async function writeConfig(app: string, pidLog: string, logLevel = 'silent') {
	await writeFile(
		join(app, 'vite.config.ts'),
		`import { appendFileSync } from 'node:fs';
import { markless } from ${JSON.stringify(join(packages, 'core/src/vite.ts'))};
import { router } from ${JSON.stringify(join(packages, 'router/src/vite/index.ts'))};
export default {
	logLevel: '${logLevel}',
	plugins: [
		markless(),
		router(),
		{ name: 'pid-log', buildStart() { appendFileSync(${JSON.stringify(pidLog)}, this.environment.name + ' ' + process.pid + '\\n'); } },
	],
};
`,
	);
}

async function build(app: string, pidLog: string, separate: boolean) {
	await rm(pidLog, { force: true });
	await rm(join(app, '.output'), { recursive: true, force: true });
	await rm(join(app, 'node_modules/.vite'), { recursive: true, force: true });
	const before = process.env[SEPARATE_CLIENT_BUILD_ENV];
	if (separate) delete process.env[SEPARATE_CLIENT_BUILD_ENV];
	else process.env[SEPARATE_CLIENT_BUILD_ENV] = '0';
	try {
		const builder = await createBuilder({ root: app, configFile: join(app, 'vite.config.ts') });
		await builder.buildApp();
	} finally {
		if (before === undefined) delete process.env[SEPARATE_CLIENT_BUILD_ENV];
		else process.env[SEPARATE_CLIENT_BUILD_ENV] = before;
	}
	const pids = Object.fromEntries(
		(await readFile(pidLog, 'utf8'))
			.trim()
			.split('\n')
			.map((line) => line.split(' ')),
	);
	const files = new Map<string, string>();
	const output = join(app, '.output');
	for (const entry of await readdir(output, { recursive: true, withFileTypes: true }))
		if (entry.isFile()) {
			const path = join(entry.parentPath, entry.name);
			const name = path.slice(output.length);
			files.set(
				name,
				createHash('sha256')
					.update(await comparable(name, path))
					.digest('hex'),
			);
		}
	const compiles = (await readdir(join(app, 'node_modules/.vite/markless-compile'), { recursive: true })).sort();
	return { pids, files, compiles };
}

// Nitro stamps its build time, and its public asset table lists each file's write time in completion order.
async function comparable(name: string, path: string): Promise<string> {
	const text = await readFile(path, 'latin1');
	if (name === '/nitro.json') return text.replace(/"date": "[^"]*"/, '');
	if (name !== '/server/index.mjs') return text;
	return text
		.replace(/"mtime": "[^"]*"/g, '')
		.split('\n')
		.sort()
		.join('\n');
}

// First: once this process has built an app itself, a child no longer resolves the same config.
test('a failed client build ends with the error itself, once per file', { timeout: 120_000 }, async () => {
	const scratch = await realpath(await mkdtemp(join(tmpdir(), 'markless-client-failure-')));
	try {
		const app = join(scratch, 'app');
		await generateBuildScaleApp({ dir: app, pages: 2, components: 2, perPage: 1, layers: 1 });
		await writeConfig(app, join(scratch, 'pids.txt'));
		await writeFile(
			join(app, 'pages/broken.tsui'),
			'export default function Broken() @{\n\t<p>one</p>\n\t<p>two</p>\n}\n',
		);
		const failure = await build(app, join(scratch, 'pids.txt'), true).then(
			() => undefined,
			(error: Error) => error,
		);
		expect(failure?.message).toMatch(/^MARKLESS_CLIENT_BUILD_FAILED: the client build failed\.\n\n/);
		expect(failure?.message.match(/MARKLESS_BLOCK_SIBLING_NODES: /g)).toHaveLength(1);
		expect(failure?.message).toContain(join(app, 'pages/broken.tsui'));
		expect(failure?.message).not.toContain(SEPARATE_CLIENT_BUILD_ENV);
		expect(failure?.stack).toBe(failure?.message);
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
});

test.each(['1', '0'])(
	'what a failed build prints has its report once, with the line of code and no stack (own process: %s)',
	{ timeout: 120_000 },
	async (ownProcess) => {
		const scratch = await realpath(await mkdtemp(join(tmpdir(), 'markless-client-report-')));
		try {
			const app = join(scratch, 'app');
			await generateBuildScaleApp({ dir: app, pages: 1, components: 1, perPage: 1, layers: 1 });
			await writeConfig(app, join(scratch, 'pids.txt'), 'info');
			await writeFile(
				join(app, 'pages/broken.tsui'),
				'export default function Broken() @{\n\t<p>one</p>\n\t<p>two</p>\n}\n',
			);
			const { status, stdout, stderr } = spawnSync(
				process.execPath,
				[join(packages, '../node_modules/vite-plus/bin/vp'), 'build'],
				{ cwd: app, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1', [SEPARATE_CLIENT_BUILD_ENV]: ownProcess } },
			);
			const printed = stdout + stderr;
			expect(status).toBe(1);
			expect(printed.match(/MARKLESS_BLOCK_SIBLING_NODES: /g)).toHaveLength(1);
			expect(printed.match(/> 3 \| /g)).toHaveLength(1);
			expect(printed).not.toMatch(/^ +at /m);
		} finally {
			await rm(scratch, { recursive: true, force: true });
		}
	},
);

// Rolldown frees a build's native memory only when its process exits, so the client graph builds in a child process.
test(
	'a config-file build runs the client environment in its own process and ships the same files',
	{ timeout: 600_000 },
	async () => {
		const scratch = await realpath(await mkdtemp(join(tmpdir(), 'markless-client-process-')));
		try {
			const app = join(scratch, 'app');
			const pidLog = join(scratch, 'pids.txt');
			await generateBuildScaleApp({
				dir: app,
				pages: 3,
				components: 4,
				perPage: 2,
				layers: 1,
			});
			await writeConfig(app, pidLog);

			// The child's build first: built after the in-process one, it ran beside the memory that build keeps.
			const separate = await build(app, pidLog, true);
			expect(separate.pids.client).not.toBe(String(process.pid));
			expect(separate.pids.ssr).toBe(String(process.pid));
			expect(separate.pids.nitro).toBe(String(process.pid));

			const together = await build(app, pidLog, false);
			expect(together.pids.client).toBe(String(process.pid));
			expect(together.pids.ssr).toBe(String(process.pid));
			// The server build finds what the client's process compiled.
			expect(separate.compiles).toEqual(together.compiles);

			expect(together.files.size).toBeGreaterThan(0);
			expect(separate.files).toEqual(together.files);
		} finally {
			await rm(scratch, { recursive: true, force: true });
		}
	},
);

test('a build failure names a file its message leaves out, shows a stack only for errors that are not ours, and lists each once', () => {
	const loc = { line: 3, column: 4 };
	expect(
		clientBuildFailureReason({ message: 'all', errors: [{ message: 'bad link', id: '/app/a.tsui?x', loc }] }),
	).toBe('/app/a.tsui:3:4: bad link');
	expect(clientBuildFailureReason(new Error('no config'))).toMatch(/^no config\n    at /);
	expect(clientBuildFailureReason(new Error('MARKLESS_BAD: change it'))).toBe('MARKLESS_BAD: change it');
	const errors = Array.from({ length: 7 }, (_, index) => ({ message: `error ${index % 6}` }));
	expect(clientBuildFailureReason({ errors })).toBe([0, 1, 2, 3, 4, 5].map((index) => `error ${index}`).join('\n\n'));
});

test('a build failure keeps the single errors for callers and prints each once', () => {
	const errors = [new Error('MARKLESS_BAD: change it'), new Error('MARKLESS_BAD: change it')];
	const failure = readableBuildFailure(Object.assign(new Error('all'), { errors })) as { errors: unknown };
	expect(failure.errors).toBe(errors);
	expect(inspect(failure).match(/MARKLESS_BAD/g)).toHaveLength(1);
});

const fakeBuilder = (inlineConfig: Record<string, unknown>, build: Record<string, unknown> = {}) =>
	({
		environments: { client: {}, ssr: {} },
		config: {
			root: '/app',
			configFile: '/app/vite.config.ts',
			inlineConfig,
			plugins: [],
			build,
			environments: { client: { build }, ssr: { build: {} } },
		},
	}) as never;

test('a watching build keeps the client in this process', () => {
	expect(clientBuildRequest(fakeBuilder({}), 'client')).toBeDefined();
	expect(clientBuildRequest(fakeBuilder({}, { watch: {} }), 'client')).toBeUndefined();
});

test('an inline config holding a function builds the client in this process', () => {
	const scss = { additionalData: (source: string) => source };
	expect(
		clientBuildRequest(fakeBuilder({ css: { preprocessorOptions: { scss } } }), 'client'),
	).toBeUndefined();
});

test('regular expressions in the inline config reach the child as regular expressions', () => {
	const request = clientBuildRequest(
		fakeBuilder({ build: { rolldownOptions: { external: [/^node:/u, 'fs'] } } }),
		'client',
	);
	expect(parseInlineConfig(request!.inlineConfig)).toEqual({
		build: { rolldownOptions: { external: [/^node:/u, 'fs'] } },
	});
});

test('a build started with node --eval builds the client in this process, since a child would run the eval again', () => {
	const module = join(import.meta.dirname, '../src/vite/separate-client-build.ts');
	const source = `import { clientBuildRequest } from ${JSON.stringify(module)};
const builder = { environments: { client: {}, ssr: {} }, config: { root: '/app', configFile: '/app/vite.config.ts', inlineConfig: {}, plugins: [] } };
console.log(String(clientBuildRequest(builder, 'client')));`;
	expect(
		execFileSync(process.execPath, ['--input-type=module', '--eval', source], {
			encoding: 'utf8',
		}).trim(),
	).toBe('undefined');
});

test('a config that comes out differently in the child names the settings that differ, never their values', async () => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-config-differs-')));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	const configFile = join(root, 'vite.config.ts');
	await writeFile(
		configFile,
		`export default {
	define: { STARTED_BY: JSON.stringify('process ' + process.pid) },
	plugins: [{ name: 'stamp', api: { pid: process.pid } }],
	environments: { ssr: {} },
};
`,
	);
	const builder = await createBuilder({ root, configFile, logLevel: 'silent' });
	const child = await buildClientInChildProcess(clientBuildRequest(builder, 'client')!);
	const { differs } = child as { differs: string[] };
	expect(differs).toContain('define.STARTED_BY');
	expect(differs.some((name) => name.endsWith('plugins.stamp.api.pid'))).toBe(true);
	expect(differs.join()).not.toContain(String(process.pid));
});

test('settings that differ only in their order are named as such, and a long list is cut short', () => {
	expect(configDifferences('{"a":{"b":1,"c":2}}', '{"a":{"c":2,"b":1}}')).toEqual(['the order of a']);
	expect(clientConfigDiffersMessage(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toMatch(/: a, b, c, d, e and 2 more\.$/);
});

const stallChild = (mode: 'stall' | 'busy' | 'long-step' | 'io', ...args: string[]) =>
	spawn(
		process.execPath,
		[join(import.meta.dirname, 'fixtures/client-build-stall/child.ts'), mode, ...args],
		{
			stdio: ['ignore', 'inherit', 'inherit', 'pipe'],
		},
	);

test('a client build process that waits on something that never settles fails the build', async () => {
	const child = stallChild('stall');
	await expect(waitForClientBuildProcess(child, 4)).rejects.toThrow('MARKLESS_CLIENT_BUILD_STALLED');
	expect(child.killed).toBe(true);
}, 30_000);

test('a client build process that keeps working is never called stalled', async () => {
	await expect(waitForClientBuildProcess(stallChild('busy'))).resolves.toBeNull();
}, 30_000);

test('a step that works far longer than the stall window without yielding is never called stalled', async () => {
	await expect(waitForClientBuildProcess(stallChild('long-step'))).resolves.toBeNull();
}, 30_000);

test('a client build process waiting on a socket is never called stalled', async () => {
	const server = createServer(() => {});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	try {
		const { port } = server.address() as AddressInfo;
		await expect(waitForClientBuildProcess(stallChild('io', String(port)))).resolves.toBeNull();
	} finally {
		server.close();
	}
}, 30_000);
