import { spawn } from 'node:child_process';
import { readdir } from 'node:fs/promises';
import { delimiter, dirname, join, resolve } from 'pathe';
import { expect } from 'vitest';
import { releasePackages } from '../../../../scripts/release/release-packages.mjs';
import type { PackedPackage } from './packed-registry.ts';

export const repoRoot = resolve(import.meta.dirname, '../../../..');
export const STEP_TIMEOUT_MS = 300_000;
const pnpm12 = join(repoRoot, 'scripts/pnpm-12/node_modules/.bin/pnpm');

export type Run = { readonly status: number | null; readonly output: string };

// A visitor's shell: none of the variables or binaries this test's own package manager and vitest add.
export function visitorEnv(registry: string, caches: string): NodeJS.ProcessEnv {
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
		npm_config_registry: registry,
		pnpm_config_registry: registry,
		// npx and bun reuse a cached package by name and version, which would be the published one.
		npm_config_cache: join(caches, 'npm-cache'),
		pnpm_config_cache_dir: join(caches, 'pnpm-cache'),
		BUN_INSTALL_CACHE_DIR: join(caches, 'bun-cache'),
	};
}

export function run(
	command: string,
	args: readonly string[],
	cwd: string,
	env: NodeJS.ProcessEnv,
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

export async function succeed(step: string, running: Promise<Run>): Promise<Run> {
	const result = await running;
	expect(result.status, `${step}\n${result.output}`).toBe(0);
	return result;
}

/** Packs every release package as a release would. */
export async function pack(destination: string): Promise<PackedPackage[]> {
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
