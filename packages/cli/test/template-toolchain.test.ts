import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'pathe';
import { satisfies } from 'semver';
import { expect, test } from 'vitest';
import { parse } from 'yaml';
import { repoRoot, workspacePackages } from '../../../scripts/release/release-packages.mjs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const json = (path: string) => JSON.parse(read(path));

const root = json('../../../package.json');
const typescript7 = json('../../../scripts/typescript-7/package.json');

interface Manifest {
	name: string;
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	peerDependencies?: Record<string, string>;
	overrides?: Record<string, string>;
}

function installedPackageDir(name: string, fromDir: string): string | undefined {
	for (let dir = fromDir; ; dir = dirname(dir)) {
		const candidate = join(dir, 'node_modules', name);
		if (existsSync(join(candidate, 'package.json'))) return realpathSync(candidate);
		if (dirname(dir) === dir) return undefined;
	}
}

// What npm checks at install: every required peer anywhere in the tree must accept the version the app pins.
function unmetPeers(app: Manifest): string[] {
	const catalog = parse(readFileSync(join(repoRoot, 'pnpm-workspace.yaml'), 'utf8')).catalogs
		.default as Record<string, string>;
	const workspace = new Map(workspacePackages().map((entry) => [entry.name, entry.packageDir]));
	const pinned = { ...app.dependencies, ...app.devDependencies };
	const unmet: string[] = [];
	const seen = new Set<string>();
	const pending = Object.keys(pinned).map((name) => {
		const dir = workspace.get(name) ?? installedPackageDir(name, repoRoot);
		if (!dir)
			throw new Error(`this checkout does not install ${name}, so its peers cannot be read`);
		return dir;
	});
	while (pending.length > 0) {
		const dir = pending.pop()!;
		if (seen.has(dir)) continue;
		seen.add(dir);
		const manifest = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Manifest;
		for (const [peer, declared] of Object.entries(manifest.peerDependencies ?? {})) {
			const version = pinned[peer];
			// An optional peer is still checked when the app installs it.
			if (!version || app.overrides?.[peer]) continue;
			const range = declared === 'catalog:' ? catalog[peer]! : declared;
			// As npm reads it: `^7.0.0` does not take the release candidate 7.1.1-rc.
			if (!satisfies(version, range))
				unmet.push(`${manifest.name} wants ${peer}@${range}, the app pins ${version}`);
		}
		for (const dependency of Object.keys(manifest.dependencies ?? {})) {
			const next = workspace.get(dependency) ?? installedPackageDir(dependency, dir);
			if (next) pending.push(next);
		}
	}
	return unmet;
}

test('every starter format pins the vite-plus, vite alias and TypeScript 7 the workspace checks with, lists its content mapper, and leaves nitro to the router', () => {
	const tsconfig: { contentMappers: { package: string }[] } = json(
		'../templates/common/tsconfig.json',
	);
	expect(tsconfig.contentMappers).toHaveLength(1);
	for (const format of ['node', 'bun']) {
		const manifest = json(`../templates/formats/${format}/package.json`);
		expect(manifest.dependencies['vite-plus'], format).toBe(root.devDependencies['vite-plus']);
		expect(manifest.devDependencies.vite, format).toBe(root.devDependencies.vite);
		expect(manifest.dependencies.nitro, format).toBeUndefined();
		expect(manifest.devDependencies.typescript, format).toBe(
			typescript7.devDependencies.typescript,
		);
		expect(manifest.devDependencies['@markless/compiler'], format).toBe('{{marklessVersion}}');
		for (const mapper of tsconfig.contentMappers) {
			expect(manifest.devDependencies, format).toHaveProperty([mapper.package]);
		}
	}
});

test('every peer the node starter installs accepts what the starter pins, so npm installs it without --legacy-peer-deps', () => {
	const starter = json('../templates/formats/node/package.json');
	expect(unmetPeers(starter)).toEqual([]);

	const candidate = {
		...starter,
		devDependencies: { ...starter.devDependencies, typescript: '7.1.1-rc' },
	};
	expect(unmetPeers(candidate).join('\n')).toContain(
		'@voidzero-dev/vite-plus-core wants typescript@',
	);
});
