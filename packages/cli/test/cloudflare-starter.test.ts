import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { join } from 'pathe';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { buildWarnings } from '../../../scripts/ci/build-warnings.mjs';
import { workspacePackages } from '../../../scripts/release/release-packages.mjs';
import { CreateProgram } from '../src/index.ts';
import { createNodeRuntime } from '../src/node-runtime.ts';

// A Cloudflare starter installed from this checkout's packed tarballs, built by its own script and run in wrangler's
// local Workers runtime. Opt-in: the cloudflare-starter CI job builds every package's dist first and sets the flag.
const enabled = process.env.MARKLESS_CLOUDFLARE_STARTER === '1';

const execFileAsync = promisify(execFile);
let root = '';
let appRoot = '';
let worker: ChildProcess | undefined;

async function run(command: string, args: readonly string[], cwd: string): Promise<string> {
	const result = await execFileAsync(command, [...args], {
		cwd,
		env: { ...process.env, NO_COLOR: '1' },
		maxBuffer: 64 * 1024 * 1024,
	}).catch((error: { stdout?: string; stderr?: string }) => {
		throw new Error(
			`${command} ${args.join(' ')} failed in ${cwd}:\n${error.stdout ?? ''}${error.stderr ?? ''}`,
		);
	});
	return result.stderr;
}

// Every workspace package the starter's manifest reaches through @markless/* dependencies.
function packedClosure(manifest: Record<string, Record<string, string> | undefined>): string[] {
	const packages = new Map(workspacePackages().map((entry) => [entry.name, entry]));
	const reached = new Set<string>();
	const visit = (dependencies: Record<string, string> | undefined) => {
		for (const name of Object.keys(dependencies ?? {})) {
			if (reached.has(name) || !packages.has(name)) continue;
			reached.add(name);
			visit(packages.get(name)!.manifest.dependencies);
		}
	};
	visit(manifest.dependencies);
	visit(manifest.devDependencies);
	return [...reached].toSorted();
}

function startPreview(cwd: string): Promise<string> {
	const child = spawn(
		'pnpm',
		[
			'run',
			'preview',
			'--ip',
			'127.0.0.1',
			'--port',
			'0',
			'--inspector-port',
			'0',
			'--show-interactive-dev-session=false',
		],
		{
			cwd,
			detached: true,
			env: { ...process.env, CI: '1', NO_COLOR: '1', WRANGLER_SEND_METRICS: 'false' },
			stdio: ['ignore', 'pipe', 'pipe'],
		},
	);
	worker = child;
	let output = '';
	return new Promise((ready, fail) => {
		const read = (chunk: Buffer) => {
			output += chunk.toString();
			const listening = /Ready on (http:\/\/\S+)/.exec(output);
			if (listening) ready(listening[1]!);
		};
		child.stdout!.on('data', read);
		child.stderr!.on('data', read);
		child.once('exit', (code) => fail(new Error(`preview exited (${code}):\n${output}`)));
	});
}

describe.skipIf(!enabled)('a Cloudflare starter from packed packages', () => {
	let origin = '';
	let buildStderr = '';

	beforeAll(async () => {
		root = await mkdtemp(join(await realpath(tmpdir()), 'markless-cloudflare-starter-'));
		await new CreateProgram().run(
			[
				'app',
				'--format',
				'cloudflare',
				'--starter',
				'full-stack',
				'--no-install',
				'--no-git',
				'--agents',
				'none',
				'--editor',
				'none',
			],
			createNodeRuntime({
				cwd: root,
				env: { npm_config_user_agent: 'pnpm/10.33.2' },
				isTTY: false,
				stdout: { write: () => true },
				stderr: { write: () => true },
			}),
		);
		appRoot = join(root, 'app');

		const manifestPath = join(appRoot, 'package.json');
		const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
		const packs = join(root, 'packs');
		await mkdir(packs);
		const overrides: Record<string, string> = {};
		for (const name of packedClosure(manifest)) {
			const entry = workspacePackages().find((candidate) => candidate.name === name)!;
			if (!existsSync(join(entry.packageDir, 'dist')))
				throw new Error(`${name} has no dist; run \`pnpm run build\` first`);
			const before = new Set(await readdir(packs));
			await run('pnpm', ['pack', '--pack-destination', packs], entry.packageDir);
			const tarball = (await readdir(packs)).find((file) => !before.has(file))!;
			overrides[name] = `file:${join(packs, tarball)}`;
		}
		manifest.pnpm = { ...manifest.pnpm, overrides };
		await writeFile(manifestPath, `${JSON.stringify(manifest, null, '\t')}\n`);

		await run('pnpm', ['install', '--ignore-workspace', '--no-frozen-lockfile'], appRoot);
		buildStderr = await run('pnpm', ['run', 'build'], appRoot);
		origin = await startPreview(appRoot);
	}, 600_000);

	afterAll(async () => {
		if (worker?.pid) process.kill(-worker.pid, 'SIGTERM');
		if (root) await rm(root, { recursive: true, force: true });
	});

	test('its own build writes a Worker config from the scaffolded wrangler.jsonc', async () => {
		// The published nitro names its library chunk group without a debugName; this checkout's patch adds one, so only an installed app prints it.
		expect(buildWarnings(buildStderr)).toEqual([
			'`output.codeSplitting.groups[0].name` is a function. Set `output.codeSplitting.groups[0].debugName` so the bundler timing report can identify this group.',
		]);
		const config = JSON.parse(
			await readFile(join(appRoot, '.output/server/wrangler.json'), 'utf8'),
		) as Record<string, unknown>;
		expect(config).toMatchObject({
			name: 'app',
			compatibility_date: '2026-10-01',
			main: 'index.mjs',
		});
	});

	test('its preview script serves a page and an api route in the local Workers runtime', async () => {
		const page = await fetch(new URL('/', origin));
		expect(page.status).toBe(200);
		expect(await page.text()).toContain('<title>app</title>');

		const api = await fetch(new URL('/api/health', origin));
		expect(api.status).toBe(200);
		expect(await api.text()).toBe('ok');
	});
});
