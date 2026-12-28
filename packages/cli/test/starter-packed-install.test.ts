import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
	cp,
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	realpath,
	rm,
	symlink,
	writeFile,
} from 'node:fs/promises';
import { availableParallelism, tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { RELEASED_ELSEWHERE, releasePackages } from '../../../scripts/release/release-packages.mjs';
import { STARTER_CHOICES, type Starter } from '../src/index.ts';
import { addHostPages, checkEveryHost } from '../../router/test/support/every-host.ts';
import { startBuiltServer } from '../../../scripts/test-utils/built-server.ts';
import { servePackedRegistry, type PackedPackage } from './support/packed-registry.ts';
import { startWeight } from './support/start-weight.ts';

// Packs every release package, then follows a visitor: create each starter, install again, add a package, run every script.
const enabled = process.env.MARKLESS_STARTER_INSTALL === '1';

const repoRoot = resolve(import.meta.dirname, '../../..');
const pnpm12 = join(repoRoot, 'scripts/pnpm-12/node_modules/.bin/pnpm');
const STEP_TIMEOUT_MS = 300_000;

type Manager = 'npm' | 'pnpm' | 'bun';
type Run = { readonly status: number | null; readonly output: string };

const ADD: Record<Manager, string> = { npm: 'install', pnpm: 'add', bun: 'add' };

let root = '';
let version = '';
let registry: Awaited<ReturnType<typeof servePackedRegistry>> | undefined;
let releaseDay: Awaited<ReturnType<typeof servePackedRegistry>> | undefined;

// A visitor's shell: none of the variables or binaries this test's own package manager and vitest add.
function visitorEnv(): NodeJS.ProcessEnv {
	const env = Object.fromEntries(
		Object.entries(process.env).filter(
			([name]) => !/^(npm_|pnpm_|bun_|vp_|vite|node_env$|node_path$|test$|path$)/i.test(name),
		),
	);
	const path = (process.env.PATH ?? '')
		.split(delimiter)
		.filter((dir) => !resolve(dir).startsWith(`${repoRoot}/`));
	return {
		...env,
		// pnpm 12 first on PATH, so the app's scripts that call pnpm get the same one.
		PATH: [dirname(pnpm12), ...path].join(delimiter),
		CI: '',
		NO_COLOR: '1',
		FORCE_COLOR: '0',
		npm_config_registry: registry!.url,
		pnpm_config_registry: registry!.url,
		// npx and bun reuse a cached package by name and version, which would be the published one.
		npm_config_cache: join(root, 'npm-cache'),
		pnpm_config_cache_dir: join(root, 'pnpm-cache'),
		BUN_INSTALL_CACHE_DIR: join(root, 'bun-cache'),
	};
}

function run(
	command: string,
	args: readonly string[],
	cwd: string,
	env: NodeJS.ProcessEnv = visitorEnv(),
): Promise<Run> {
	return new Promise((done, fail) => {
		const child = spawn(command, args, {
			cwd,
			env,
			stdio: ['ignore', 'pipe', 'pipe'],
			// npm, pnpm and bun are .cmd files on Windows, which only a shell starts.
			shell: process.platform === 'win32',
			timeout: STEP_TIMEOUT_MS,
		});
		let output = '';
		child.stdout.on('data', (chunk) => (output += chunk));
		child.stderr.on('data', (chunk) => (output += chunk));
		child.on('error', fail);
		child.on('close', (status) => done({ status, output }));
	});
}

async function succeed(step: string, running: Promise<Run>): Promise<Run> {
	const result = await running;
	expect(result.status, `${step}\n${result.output}`).toBe(0);
	return result;
}

async function pack(destination: string): Promise<PackedPackage[]> {
	const packed: PackedPackage[] = [];
	for (const entry of releasePackages()) {
		await succeed(
			`pack ${entry.name}`,
			run('pnpm', ['pack', '--pack-destination', destination], entry.packageDir, process.env),
		);
		const file = `${entry.name.replace('@', '').replace('/', '-')}-${entry.version}.tgz`;
		const files = await readdir(destination);
		if (!files.includes(file)) throw new Error(`no tarball for ${entry.name} in ${files}`);
		const tarball = join(destination, file);
		const { output } = await succeed(
			`read ${file}`,
			run('tar', ['-xOzf', tarball, 'package/package.json'], destination, process.env),
		);
		packed.push({
			name: entry.name,
			version: entry.version,
			manifest: JSON.parse(output),
			tarball,
		});
	}
	return packed;
}

beforeAll(async () => {
	if (!enabled) return;
	root = await mkdtemp(join(await realpath(tmpdir()), 'markless-starter-packed-'));
	await succeed('pnpm build', run('pnpm', ['build'], repoRoot, process.env));
	const destination = join(root, 'packed');
	await mkdir(destination);
	const packed = await pack(destination);
	version = packed.find((entry) => entry.name === 'create-markless')!.version;
	registry = await servePackedRegistry(packed);
	releaseDay = await servePackedRegistry(packed, new Date().toISOString());
	// npm and bun unpack the CLI into one shared folder, where a case could read a package another is still writing.
	await Promise.all(
		(['npm', 'bun'] as const).map((manager) =>
			succeed(
				`${manager} fills its cache`,
				run(
					manager,
					[
						'create',
						`markless@${version}`,
						...(manager === 'npm' ? ['--'] : []),
						'--help',
					],
					root,
				),
			),
		),
	);
}, 900_000);

afterAll(async () => {
	await registry?.close();
	await releaseDay?.close();
	if (root) await rm(root, { force: true, recursive: true });
}, 300_000);

// A visitor's own monorepo, whose root never gets the new app's overrides.
async function hostWorkspace(manager: Manager): Promise<string> {
	const home = join(root, 'hosts', manager, 'packages');
	await mkdir(home, { recursive: true });
	const workspaces = manager === 'pnpm' ? undefined : ['packages/*'];
	await writeFile(
		join(home, '../package.json'),
		JSON.stringify({ name: 'host', private: true, workspaces }),
	);
	if (manager === 'pnpm') {
		await writeFile(join(home, '../pnpm-workspace.yaml'), "packages:\n  - 'packages/*'\n");
	}
	return home;
}

async function create(
	manager: Manager,
	starter: Starter,
	home: string,
): Promise<{ app: string; install: Run }> {
	await mkdir(home, { recursive: true });
	const format = manager === 'bun' ? 'bun' : 'node';
	const options = ['--yes', '--starter', starter, '--format', format, '--editor', 'vscode'];
	const install = await succeed(
		`${manager} create ${starter}`,
		run(
			manager,
			[
				'create',
				`markless@${version}`,
				starter,
				...(manager === 'npm' ? ['--'] : []),
				...options,
				'--agents',
				'none',
				'--no-git',
			],
			home,
		),
	);
	return { app: join(home, starter), install };
}

async function expectCleanPnpmInstall(starter: Starter, app: string, install: Run): Promise<void> {
	expect(install.output, `${starter} install`).not.toMatch(/\bWARN\b/);

	const peers = await run('pnpm', ['peers', 'check', '--json'], app);
	const issues = Object.values(
		JSON.parse(peers.output || '{}') as Record<
			string,
			{ bad?: Record<string, Array<{ parents: Array<{ name: string }> }>> }
		>,
	).flatMap((project) =>
		Object.entries(project.bad ?? {}).flatMap(([peer, wanted]) =>
			wanted.map((entry) => ({ peer, parent: entry.parents[0]?.name })),
		),
	);
	expect(issues, `${starter} unmet peers`).toEqual([]);

	const deprecations = await run('pnpm', ['audit', 'deprecations', '--json'], app);
	const deprecated = JSON.parse(deprecations.output || '[]') as Array<{
		name: string;
		via: string[];
	}>;
	// Vite+'s own core, which the starter installs as `vite`, still depends on these.
	expect(
		deprecated.filter((entry) => !entry.via.includes('@voidzero-dev/vite-plus-core')),
		`${starter} deprecated packages`,
	).toEqual([]);
}

async function expectFirstInstallNote(install: Run): Promise<void> {
	const npm = (await run('npm', ['--version'], root)).output.trim();
	const [major = 0, minor = 0] = npm.split('.').map(Number);
	const note =
		`npm ${npm} stops with an error on the first install of Vite+ in a workspace; npm 11.6 fixed that. ` +
		'So this first install runs with npm 11: npx npm@11.21.3 install. ' +
		`npm ${npm} works after it, as long as you keep package-lock.json.`;
	expect(install.output.includes(note), install.output).toBe(
		major < 11 || (major === 11 && minor < 6),
	);
}

async function expectLintReadsPages(manager: Manager, app: string): Promise<void> {
	const probe = join(app, 'pages/probe.tsui');
	await writeFile(probe, 'export default function Probe() @{\n\tdebugger;\n\t<main />\n}\n');
	const lint = await run(manager, ['run', 'lint'], app);
	expect(lint.status, lint.output).not.toBe(0);
	expect(lint.output).toContain('probe.tsui');
	expect(lint.output).toContain('no-debugger');
	await rm(probe);
}

async function expectTypecheckRefusesWrongProp(manager: Manager, app: string): Promise<void> {
	const files = {
		'pages/probe-badge.tsui':
			'export function Badge({ label }: { label: string }) @{\n\t<b>{label}</b>\n}\n',
		'pages/probe.tsui':
			"import { Badge } from './probe-badge.tsui';\n\nexport default function Probe() @{\n\t<Badge label={3} />\n}\n",
	};
	for (const [file, text] of Object.entries(files)) await writeFile(join(app, file), text);
	const typecheck = await run(manager, ['run', 'typecheck'], app);
	for (const file of Object.keys(files)) await rm(join(app, file));
	expect(typecheck.status, typecheck.output).not.toBe(0);
	expect(typecheck.output).toContain(
		"pages/probe.tsui(4,9): error TS2322: Type 'number' is not assignable to type 'string'.",
	);
}

async function useApp(manager: Manager, app: string): Promise<void> {
	await succeed('second install', run(manager, ['install'], app));
	await succeed('add a package', run(manager, [ADD[manager], 'is-number@7.0.0'], app));
	for (const script of ['typecheck', 'lint', 'check', 'test', 'build']) {
		await succeed(script, run(manager, ['run', script], app));
	}
	// Both installs can put the plain oxlint back, which passes every page unread.
	await expectLintReadsPages(manager, app);
	await expectTypecheckRefusesWrongProp(manager, app);
}

const visits = (['npm', 'pnpm', 'bun'] as const).flatMap((manager) =>
	STARTER_CHOICES.map((choice) => [manager, choice.value] as const),
);

test.skipIf(!enabled).concurrent.each(visits)(
	'%s: a new %s app installs, installs again, takes another package and passes every script',
	async (manager, starter) => {
		const { app, install } = await create(manager, starter, join(root, 'apps', manager));
		// The app's `check` type-checks its .tsui markup, whose types must come from a package the app lists.
		expect(existsSync(join(app, 'node_modules/@markless/typescript-plugin'))).toBe(false);
		if (manager === 'pnpm') await expectCleanPnpmInstall(starter, app, install);

		await useApp(manager, app);
	},
	STEP_TIMEOUT_MS * 3,
);

test.skipIf(!enabled).concurrent.each(['npm', 'pnpm', 'bun'] as const)(
	'%s: a new app inside a workspace installs twice, takes another package and passes every script',
	async (manager) => {
		const { app, install } = await create(manager, 'minimal', await hostWorkspace(manager));
		if (manager === 'npm') await expectFirstInstallNote(install);
		await useApp(manager, app);
	},
	STEP_TIMEOUT_MS * 3,
);

test.skipIf(!enabled)(
	'pnpm: on a release day a new app installs where pnpm refuses young packages, and only because of its settings',
	async () => {
		const home = join(root, 'release-day');
		await mkdir(home, { recursive: true });
		const options = ['--yes', '--no-install', '--no-git', '--agents', 'none'];
		await succeed(
			'create',
			run('pnpm', ['create', `markless@${version}`, 'app', ...options], home),
		);
		const app = join(home, 'app');
		const settings = await readFile(join(app, 'pnpm-workspace.yaml'), 'utf8');
		const env = {
			...visitorEnv(),
			npm_config_registry: releaseDay!.url,
			pnpm_config_registry: releaseDay!.url,
			pnpm_config_cache_dir: join(root, 'pnpm-cache-release-day'),
			// pnpm refuses only under an age the user set; its default writes the exceptions itself.
			pnpm_config_minimum_release_age: '1440',
		};
		const refused = join(home, 'refused');
		await cp(app, refused, { recursive: true });
		await writeFile(
			join(refused, 'pnpm-workspace.yaml'),
			settings.slice(0, settings.indexOf('minimumReleaseAgeExclude:')),
		);
		const without = await run('pnpm', ['install'], refused, env);
		expect(without.status, without.output).not.toBe(0);
		expect(without.output).toContain('ERR_PNPM_NO_MATURE_MATCHING_VERSION');

		await succeed('install', run('pnpm', ['install'], app, env));
		expect(await readFile(join(app, 'pnpm-workspace.yaml'), 'utf8')).toBe(settings);
	},
	STEP_TIMEOUT_MS * 2,
);

// CI installs nothing during a build, so what Nitro loads on demand has to come with @markless/router.
test.skipIf(!enabled).concurrent.each(['npm', 'pnpm', 'bun'] as const)(
	'%s: in CI a new app uses storage and a database, and its Worker imports a node: module Cloudflare lacks',
	async (manager) => {
		const { app } = await create(manager, 'minimal', join(root, 'optional', manager));
		await mkdir(join(app, 'api'), { recursive: true });
		await writeFile(
			join(app, 'api/note.ts'),
			[
				"import { useStorage } from 'nitro/storage';",
				'',
				'export default async function note() {',
				"\tawait useStorage().setItem('note', 'kept');",
				"\treturn Response.json({ note: await useStorage().getItem('note') });",
				'}',
				'',
			].join('\n'),
		);
		const manifest = await readFile(join(app, 'package.json'), 'utf8');
		const ci = { ...visitorEnv(), CI: 'true' };
		const build = (env = {}) => run(manager, ['run', 'build'], app, { ...ci, ...env });
		const answer = async (path: string) => {
			const server = await startBuiltServer(join(app, '.output/server/index.mjs'), {
				cwd: app,
				env: ci,
			});
			try {
				return await (await fetch(server.origin + path)).json();
			} finally {
				await server.close();
			}
		};
		await succeed('typecheck', run(manager, ['run', 'typecheck'], app, ci));
		await succeed('build', build());
		expect(await answer('/api/note')).toEqual({ note: 'kept' });

		await writeFile(
			join(app, 'api/repl.ts'),
			"import * as repl from 'node:repl';\n\nexport default function names() {\n\treturn Response.json(Object.keys(repl));\n}\n",
		);
		await succeed('Cloudflare build', build({ NITRO_PRESET: 'cloudflare-module' }));

		await writeFile(
			join(app, 'api/rows.ts'),
			[
				"import { useDatabase } from 'nitro/database';",
				'',
				'export default async function rows() {',
				'\tconst db = useDatabase();',
				'\tawait db.sql`CREATE TABLE IF NOT EXISTS notes (text TEXT)`;',
				"\tawait db.sql`INSERT INTO notes VALUES (${'kept'})`;",
				'\treturn Response.json((await db.sql`SELECT text FROM notes`).rows);',
				'}',
				'',
			].join('\n'),
		);
		const config = await readFile(join(app, 'vite.config.ts'), 'utf8');
		await writeFile(
			join(app, 'vite.config.ts'),
			config.replace(
				'\tplugins:',
				'\tnitro: { experimental: { database: true } },\n\tplugins:',
			),
		);
		await succeed('database typecheck', run(manager, ['run', 'typecheck'], app, ci));
		await succeed('database build', build());
		expect(await answer('/api/rows')).toEqual([{ text: 'kept' }]);
		expect(await readFile(join(app, 'package.json'), 'utf8')).toBe(manifest);
	},
	STEP_TIMEOUT_MS * 3,
);

// What a new app's owner meets on each host: the app builds, starts the way that host starts it, and answers.
test.skipIf(!enabled)(
	'a new app builds, starts and answers on every host',
	async () => {
		const { app } = await create('npm', 'full-stack', join(root, 'every-host'));
		await addHostPages(app);
		// An Azure build stops and asks for this package.
		await succeed('add @azure/functions', run('npm', ['install', '@azure/functions'], app));
		const config = await readFile(join(app, 'vite.config.ts'), 'utf8');
		await writeFile(
			join(app, 'vite.config.ts'),
			// Nitro takes today's date, which the installed wrangler refuses until its next release.
			config.replace(
				'\tplugins:',
				"\tnitro: { compatibilityDate: '2026-10-01' },\n\tplugins:",
			),
		);
		const build = (copy: string, env: NodeJS.ProcessEnv) =>
			run('npm', ['run', 'build'], copy, { ...visitorEnv(), ...env });
		expect(await checkEveryHost(app, build, availableParallelism() > 8 ? 5 : 3)).toEqual({});
	},
	STEP_TIMEOUT_MS * 3,
);

// Our own size guards build from source files, an app builds from the packed ones. A build step that knows runtime
// modules by their source path does nothing in an installed app, and only this comparison shows it.
test.skipIf(!enabled)(
	'an app on the packed packages loads no more than the same app on their source',
	async () => {
		const { app: packed } = await create('npm', 'minimal', join(root, 'same-start'));
		await cp(join(import.meta.dirname, 'fixtures/same-start'), join(packed, 'pages'), {
			recursive: true,
		});
		const source = join(root, 'same-start', 'source');
		await cp(packed, source, { recursive: true, verbatimSymlinks: true });
		const installed = await readdir(join(source, 'node_modules/@markless'));
		const dirs = new Map(releasePackages().map((entry) => [entry.name, entry.packageDir]));
		// The parser, the linter and their per-platform packages have no source in this repository.
		const fromNpm = new Set<string>(RELEASED_ELSEWHERE);
		for (const name of RELEASED_ELSEWHERE) {
			const manifest = await readFile(
				join(source, 'node_modules', name, 'package.json'),
				'utf8',
			);
			const { optionalDependencies = {} } = JSON.parse(manifest);
			for (const platform of Object.keys(optionalDependencies)) fromNpm.add(platform);
		}
		for (const folder of installed) {
			const name = `@markless/${folder}`;
			if (fromNpm.has(name)) continue;
			const packageDir = dirs.get(name);
			if (!packageDir) throw new Error(`${name} is installed but is not a release package`);
			const link = join(source, 'node_modules/@markless', folder);
			await rm(link, { recursive: true });
			await symlink(packageDir, link, 'dir');
		}
		await Promise.all(
			[packed, source].map((app) =>
				succeed(`build ${app}`, run('npm', ['run', 'build'], app)),
			),
		);
		const paths = ['/plain', '/form'];
		const [ours, theirs] = await Promise.all([
			startWeight(source, paths),
			startWeight(packed, paths),
		]);

		// File names and the order of code differ a little, never by a percent.
		const heavier = (theirSize: number, ourSize: number) => theirSize > ourSize * 1.01;
		for (const path of paths) {
			const report = JSON.stringify(
				{ source: ours.modules[path], packed: theirs.modules[path] },
				null,
				2,
			);
			expect(
				heavier(theirs.pages[path]!, ours.pages[path]!),
				`${path} starts with ${theirs.pages[path]} bytes on the packed packages and ${ours.pages[path]} from source\n${report}`,
			).toBe(false);
		}
		expect(
			heavier(theirs.everything, ours.everything),
			`all scripts: ${theirs.everything} bytes on the packed packages, ${ours.everything} from source`,
		).toBe(false);
	},
	STEP_TIMEOUT_MS * 2,
);
