import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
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

// Set by the CI job to a folder holding initdb, pg_ctl and postgres: the Postgres checks need a real server.
const postgresBin = process.env.MARKLESS_POSTGRES_BIN;

const execFileAsync = promisify(execFile);
const stops: Array<() => unknown> = [];

async function run(
	command: string,
	args: readonly string[],
	cwd: string,
	env: Record<string, string> = {},
): Promise<string> {
	const result = await execFileAsync(command, [...args], {
		cwd,
		env: { ...process.env, NO_COLOR: '1', ...env },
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
	stops.push(() => child.pid && process.kill(-child.pid, 'SIGTERM'));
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

// Scaffolds a full-stack cloudflare starter under `root` and installs it from this checkout's packed packages.
async function installedStarter(root: string): Promise<string> {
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
	const appRoot = join(root, 'app');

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
	return appRoot;
}

afterAll(async () => {
	for (const stop of stops.splice(0).reverse()) await Promise.resolve(stop()).catch(() => {});
});

describe.skipIf(!enabled)('a Cloudflare starter from packed packages', () => {
	let origin = '';
	let buildStderr = '';
	let appRoot = '';

	beforeAll(async () => {
		const root = await mkdtemp(join(await realpath(tmpdir()), 'markless-cloudflare-starter-'));
		stops.push(() => rm(root, { recursive: true, force: true }));
		appRoot = await installedStarter(root);
		buildStderr = await run('pnpm', ['run', 'build'], appRoot);
		origin = await startPreview(appRoot);
	}, 600_000);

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

const freePort = () =>
	new Promise<number>((done) => {
		const probe = createServer().listen(0, '127.0.0.1', () => {
			const { port } = probe.address() as AddressInfo;
			probe.close(() => done(port));
		});
	});

// The deploy guide's way to reach Postgres: a client opened from the binding where the query runs, ended after it.
const DATABASE_MODULE = `import { env, waitUntil } from 'cloudflare:workers';
import postgres from 'postgres';

export async function withDatabase(work) {
	const sql = postgres(env.HYPERDRIVE.connectionString, { max: 1, fetch_types: false });
	try {
		return await work(sql);
	} finally {
		waitUntil(sql.end());
	}
}
`;

const TASKS_ROUTE = `import { withDatabase } from '../server/db.ts';

export default () =>
	withDatabase(async (sql) => {
		const inside = await sql.begin(async (tx) => {
			await tx\`SET LOCAL statement_timeout = '4321ms'\`;
			const [{ statement_timeout }] = await tx\`SHOW statement_timeout\`;
			const [claimed] = await tx\`UPDATE tasks SET done = true WHERE id = (SELECT id FROM tasks WHERE NOT done ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED) RETURNING id\`;
			return { timeout: statement_timeout, claimed: claimed?.id ?? null };
		});
		const [{ statement_timeout: after }] = await sql\`SHOW statement_timeout\`;
		return Response.json({ ...inside, after });
	});
`;

describe.skipIf(!enabled || !postgresBin)('a Cloudflare starter reaching Postgres', () => {
	let origin = '';

	beforeAll(async () => {
		const root = await mkdtemp(join(await realpath(tmpdir()), 'markless-cloudflare-postgres-'));
		stops.push(() => rm(root, { recursive: true, force: true }));
		const data = join(root, 'pg');
		const password = join(root, 'pg-password');
		const port = await freePort();
		await writeFile(password, 'local-only\n');
		await run(
			join(postgresBin!, 'initdb'),
			['-D', data, '-U', 'markless', `--pwfile=${password}`, '-A', 'scram-sha-256'],
			root,
		);
		await run(
			join(postgresBin!, 'pg_ctl'),
			[
				'-D',
				data,
				'-l',
				join(root, 'pg.log'),
				'-w',
				'-o',
				// TCP only: a socket path under the test's temporary folder can pass the 103-byte limit.
				`-p ${port} -c unix_socket_directories= -c listen_addresses=127.0.0.1`,
				'start',
			],
			root,
		);
		stops.push(() =>
			run(join(postgresBin!, 'pg_ctl'), ['-D', data, '-m', 'fast', 'stop'], root),
		);
		await run(
			join(postgresBin!, 'psql'),
			[
				'-h',
				'127.0.0.1',
				'-p',
				String(port),
				'-U',
				'markless',
				'-d',
				'postgres',
				'-c',
				'CREATE TABLE tasks (id int PRIMARY KEY, done boolean NOT NULL DEFAULT false); INSERT INTO tasks (id) SELECT generate_series(1, 20);',
			],
			root,
			{ PGPASSWORD: 'local-only' },
		);

		const appRoot = await installedStarter(root);
		await run('pnpm', ['add', 'postgres@4.3.0', '--ignore-workspace'], appRoot);
		await writeFile(
			join(appRoot, 'wrangler.jsonc'),
			JSON.stringify({
				name: 'app',
				compatibility_date: '2026-10-01',
				hyperdrive: [
					{
						binding: 'HYPERDRIVE',
						id: '00000000000000000000000000000000',
						localConnectionString: `postgres://markless:local-only@127.0.0.1:${port}/postgres`,
					},
				],
			}),
		);
		await mkdir(join(appRoot, 'server'));
		await writeFile(join(appRoot, 'server/db.ts'), DATABASE_MODULE);
		await writeFile(join(appRoot, 'api/tasks.ts'), TASKS_ROUTE);
		origin = await startPreview(appRoot);
	}, 600_000);

	test('20 concurrent requests each open their own client, claim a different task, and SET LOCAL lasts one transaction', async () => {
		const answers = await Promise.all(
			Array.from({ length: 20 }, () => fetch(new URL('/api/tasks', origin))),
		);
		expect(answers.map((answer) => answer.status)).toEqual(Array(20).fill(200));
		const bodies = (await Promise.all(answers.map((answer) => answer.json()))) as {
			timeout: string;
			claimed: number | null;
			after: string;
		}[];
		expect(bodies.map((body) => body.claimed).toSorted((a, b) => a! - b!)).toEqual(
			Array.from({ length: 20 }, (_, index) => index + 1),
		);
		for (const body of bodies) expect(body).toMatchObject({ timeout: '4321ms', after: '0' });
	});
});
