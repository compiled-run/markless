// Builds the same apps under Node, Bun and Deno and fails when a build stops, a browser file differs or a page does.
// Usage: node scripts/ci/runtime-builds.ts [runtime...]; Node always runs, as the build the others are compared with.
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { differingFiles, type Page, type RuntimeOutput, samePage } from './runtime-output.ts';

const repoRoot = resolve(import.meta.dirname, '../..');
const BUILD = join(import.meta.dirname, 'runtime-build.mjs');
const COMMANDS = new Map<string, readonly [string, ...string[]]>([
	['node', [process.execPath, BUILD]],
	['bun', ['bun', '--bun', BUILD]],
	['deno', ['deno', 'run', '--allow-all', '--node-modules-dir=manual', BUILD]],
]);
type App = { readonly folder: string; readonly output: string; readonly pages: readonly string[] };
const APPS: readonly App[] = [
	{ folder: 'demos/live-feed', output: 'dist', pages: [] },
	{ folder: 'demos/music-player-ssr', output: '.output', pages: ['/', '/no-such-page'] },
	{
		folder: 'packages/router/fixtures/router-app',
		output: '.output',
		pages: ['/', '/no-such-page'],
	},
];

type Built = RuntimeOutput & { readonly pages: readonly Page[]; readonly seconds: number };

async function build(app: App, runtime: string, port: number): Promise<Built> {
	const root = join(repoRoot, app.folder);
	for (const folder of [app.output, 'node_modules/.vite', 'node_modules/.nitro'])
		rmSync(join(root, folder), { recursive: true, force: true });
	const [command, ...args] = COMMANDS.get(runtime)!;
	const started = performance.now();
	const { status, error } = spawnSync(command, args, {
		cwd: root,
		stdio: ['ignore', 'inherit', 'inherit'],
		// Nitro otherwise writes a server for the runtime that builds.
		env: { ...process.env, NITRO_PRESET: 'node-server' },
	});
	if (status !== 0)
		throw new Error(
			`${app.folder} does not build under ${runtime}${error ? `: ${error.message}` : ''}`,
		);
	const seconds = (performance.now() - started) / 1000;
	const output = join(root, app.output);
	const browser = app.pages.length > 0 ? join(output, 'public') : output;
	const files = new Map(
		readdirSync(browser, { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile())
			.map((entry) => join(entry.parentPath, entry.name))
			.map((path) => [relative(browser, path), readFileSync(path)]),
	);
	for (const [path, bytes] of files) {
		const unpack = path.endsWith('.gz')
			? gunzipSync
			: path.endsWith('.br')
				? brotliDecompressSync
				: undefined;
		const original = files.get(path.slice(0, -3));
		if (unpack && !(original && unpack(bytes).equals(original)))
			throw new Error(
				`${app.folder} under ${runtime}: ${path} does not unpack to the file it stands for`,
			);
	}
	const file = [...files.keys()].find((path) => /^build\/page-scripts-[\w-]+\.js$/.test(path));
	const listed: { heldScripts: string[] } | undefined =
		file && (await import(`${pathToFileURL(join(browser, file)).href}?${runtime}`));
	return {
		files,
		seconds,
		...(file && listed && { inlineScripts: { file, texts: listed.heldScripts } }),
		pages: app.pages.length > 0 ? await serve(output, app.pages, port) : [],
	};
}

async function serve(output: string, paths: readonly string[], port: number): Promise<Page[]> {
	const server = spawn(process.execPath, ['server/index.mjs'], {
		cwd: output,
		env: { ...process.env, PORT: String(port) },
		stdio: ['ignore', 'pipe', 'inherit'],
	});
	const stopped = once(server, 'exit');
	try {
		await Promise.race([
			once(server.stdout, 'data'),
			stopped.then(() =>
				Promise.reject(new Error(`the server in ${output} stopped before it listened`)),
			),
		]);
		return await Promise.all(
			paths.map(async (path) => {
				const response = await fetch(`http://localhost:${port}${path}`);
				return { status: response.status, html: await response.text() };
			}),
		);
	} finally {
		server.kill();
		await stopped;
	}
}

/** One port for every server, because a page can carry its own address. */
async function freePort(): Promise<number> {
	const probe = createServer().listen(0);
	await once(probe, 'listening');
	const address = probe.address();
	probe.close();
	await once(probe, 'close');
	if (address === null || typeof address === 'string') throw new Error('no free port');
	return address.port;
}

const asked = process.argv.slice(2);
const runtimes = (asked.length > 0 ? asked : [...COMMANDS.keys()]).filter((name) => name !== 'node');
const unknown = runtimes.filter((name) => !COMMANDS.has(name));
if (unknown.length > 0) throw new Error(`unknown runtime: ${unknown.join(', ')}`);
const port = await freePort();
const problems: string[] = [];
for (const app of APPS) {
	const reference = await build(app, 'node', port);
	console.log(
		`${app.folder}: node ${reference.seconds.toFixed(1)} s, ${reference.files.size} browser files`,
	);
	for (const runtime of runtimes) {
		try {
			const built = await build(app, runtime, port);
			const differing = differingFiles(reference, built);
			for (const [index, path] of app.pages.entries())
				if (!samePage(reference.pages[index]!, reference, built.pages[index]!, built))
					differing.push(`the page ${path}`);
			console.log(
				`${app.folder}: ${runtime} ${built.seconds.toFixed(1)} s, ${differing.length} differences from node`,
			);
			problems.push(...differing.map((what) => `${app.folder} under ${runtime}: ${what}`));
		} catch (error) {
			problems.push(error instanceof Error ? error.message : String(error));
		}
	}
}
for (const problem of problems) console.error(`::error::${problem}`);
process.exitCode = problems.length > 0 ? 1 : 0;
