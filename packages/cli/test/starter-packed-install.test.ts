import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { parse, stringify } from 'yaml';
import { releasePackages } from '../../../scripts/release/release-packages.mjs';
import { STARTER_CHOICES, type Starter } from '../src/index.ts';

// Packs every release package, installs each starter from those tarballs with pnpm 12 and the registry, then runs the app's own scripts.
const enabled = process.env.MARKLESS_STARTER_INSTALL === '1';

const repoRoot = resolve(import.meta.dirname, '../../..');
const pnpm12 = join(repoRoot, 'scripts/pnpm-12/node_modules/.bin/pnpm');
const STEP_TIMEOUT_MS = 300_000;

type Run = { readonly status: number | null; readonly output: string };

let root = '';
let tarballs = new Map<string, string>();

function run(command: string, args: readonly string[], cwd: string, inApp = true): Run {
	const result: SpawnSyncReturns<string> = spawnSync(command, args, {
		cwd,
		encoding: 'utf8',
		env: inApp
			? {
					...process.env,
					// pnpm 12 first on PATH, so the app's scripts that call pnpm get the same one.
					PATH: `${dirname(pnpm12)}${delimiter}${process.env.PATH ?? ''}`,
					CI: '',
					NO_COLOR: '1',
					FORCE_COLOR: '0',
				}
			: process.env,
		timeout: STEP_TIMEOUT_MS,
	});
	return { status: result.status, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
}

function expectSuccess(step: string, result: Run): void {
	expect(result.status, `${step}\n${result.output}`).toBe(0);
}

beforeAll(async () => {
	if (!enabled) return;
	root = await mkdtemp(join(await realpath(tmpdir()), 'markless-starter-packed-'));
	expectSuccess('pnpm build', run('pnpm', ['build'], repoRoot, false));
	const packed = join(root, 'packed');
	await mkdir(packed);
	for (const entry of releasePackages()) {
		expectSuccess(
			`pack ${entry.name}`,
			run('pnpm', ['pack', '--pack-destination', packed], entry.packageDir, false),
		);
	}
	const files = await readdir(packed);
	tarballs = new Map(
		releasePackages().map((entry) => {
			const prefix = `${entry.name.replace('@', '').replace('/', '-')}-${entry.version}.tgz`;
			const file = files.find((name) => name === prefix);
			if (!file) throw new Error(`no tarball for ${entry.name} in ${files.join(', ')}`);
			return [entry.name, join(packed, file)] as const;
		}),
	);

	const tool = join(root, 'tool');
	await mkdir(tool);
	await writeFile(join(tool, 'package.json'), '{ "name": "tool", "private": true }\n');
	await writeFile(join(tool, 'pnpm-workspace.yaml'), '');
	expectSuccess(
		'install create-markless',
		run(pnpm12, ['add', `create-markless@file:${tarballs.get('create-markless')}`], tool),
	);
}, 900_000);

afterAll(async () => {
	if (root) await rm(root, { force: true, recursive: true });
});

type Manifest = {
	readonly dependencies?: Record<string, string>;
	readonly devDependencies?: Record<string, string>;
};

// Only the Markless packages the app reaches, because pnpm warns about an override that matches nothing.
function marklessClosure(app: Manifest): Set<string> {
	const manifests = new Map(
		releasePackages().map((entry) => [entry.name, entry.manifest as Manifest]),
	);
	const reached = new Set<string>();
	const visit = (manifest: Manifest) => {
		for (const name of Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })) {
			const next = manifests.get(name);
			if (!next || reached.has(name)) continue;
			reached.add(name);
			visit({ dependencies: next.dependencies });
		}
	};
	visit(app);
	return reached;
}

async function createAndInstall(starter: Starter): Promise<{ app: string; install: Run }> {
	const app = join(root, 'apps', starter);
	await mkdir(dirname(app), { recursive: true });
	expectSuccess(
		`create ${starter}`,
		run(
			pnpm12,
			[
				'exec',
				'create-markless',
				app,
				'--starter',
				starter,
				'--format',
				'node',
				'--editor',
				'vscode',
				'--agents',
				'none',
				'--no-git',
				'--no-install',
			],
			join(root, 'tool'),
		),
	);
	// The registry has not published this checkout, so every Markless package resolves to its tarball.
	const settingsPath = join(app, 'pnpm-workspace.yaml');
	const settings = parse(await readFile(settingsPath, 'utf8')) as {
		overrides: Record<string, string>;
	};
	const manifest = JSON.parse(await readFile(join(app, 'package.json'), 'utf8')) as Manifest;
	for (const name of marklessClosure(manifest)) {
		settings.overrides[name] = `file:${tarballs.get(name)}`;
	}
	await writeFile(settingsPath, stringify(settings));
	const install = run(pnpm12, ['install'], app);
	expectSuccess(`install ${starter}`, install);
	return { app, install };
}

async function expectCleanInstall(starter: Starter, app: string, install: Run): Promise<void> {
	expect(install.output, `${starter} install`).not.toMatch(/\bWARN\b/);
	// The app's `check` type-checks its .tsrx markup, whose types must come from a package the app lists.
	expect(existsSync(join(app, 'node_modules/@markless/typescript-plugin')), starter).toBe(false);

	const peers = run(pnpm12, ['peers', 'check', '--json'], app);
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

	const deprecations = run(pnpm12, ['audit', 'deprecations', '--json'], app);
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

test.skipIf(!enabled).each(STARTER_CHOICES.map((choice) => choice.value))(
	'a fresh %s app installs without our warnings and passes its own check',
	async (starter) => {
		const { app, install } = await createAndInstall(starter);
		await expectCleanInstall(starter, app, install);
		expectSuccess(`${starter} check`, run(pnpm12, ['run', 'check'], app));
	},
	STEP_TIMEOUT_MS * 3,
);

test.skipIf(!enabled)(
	'a fresh full-stack app lints, type-checks, tests and builds, and lint reads its .tsrx pages',
	async () => {
		const app = join(root, 'apps', 'full-stack');
		for (const script of ['typecheck', 'lint', 'check', 'test', 'build']) {
			expectSuccess(`full-stack ${script}`, run(pnpm12, ['run', script], app));
		}

		const probe = join(app, 'pages/probe.tsrx');
		await writeFile(probe, 'export default function Probe() @{\n\tdebugger;\n\t<main />\n}\n');
		const lint = run(pnpm12, ['run', 'lint'], app);
		expect(lint.status, lint.output).not.toBe(0);
		expect(lint.output).toContain('probe.tsrx');
		expect(lint.output).toContain('no-debugger');
		await rm(probe);
	},
	STEP_TIMEOUT_MS * 5,
);
