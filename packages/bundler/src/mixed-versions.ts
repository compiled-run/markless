import { dirname, join, resolve } from 'pathe';
import type { Plugin } from 'vite';
import { readableTextFiles } from './build/folder-files.ts';
import { createInstalledFiles } from './installed-files.ts';
import { manifestFrom, nearestManifest } from './optimized-deps.ts';

const ADD_COMMANDS = [
	['pnpm-lock.yaml', 'pnpm add'],
	['bun.lock', 'bun add'],
	['bun.lockb', 'bun add'],
	['yarn.lock', 'yarn add'],
	['package-lock.json', 'npm install'],
] as const;

const MIXED_VERSIONS_WARNING =
	'MARKLESS_MIXED_VERSIONS: Markless packages only work together on one version.';

// A build resolves its config again for each extra client build it needs.
const warnedRoots = new Set<string>();
let toldElsewhere = false;

/** For a process that builds part of an app whose own build already warns. */
export function leaveMixedVersionsToTheParent(): void {
	toldElsewhere = true;
}

export function mixedVersionsPlugin(): Plugin {
	return {
		name: 'markless:mixed-versions',
		async configResolved({ root, logger }) {
			if (toldElsewhere || warnedRoots.has(root)) return;
			warnedRoots.add(root);
			const mixed = await mixedVersions(root);
			if (mixed) logger.warn(`${MIXED_VERSIONS_WARNING} ${mixed}`);
		},
	};
}

/**
 * What to tell the author when the Markless packages the app names are not of one release, or undefined.
 * One that needs another at exactly its own version is of the same release as that other one.
 */
export async function mixedVersions(root: string): Promise<string | undefined> {
	const app = await nearestManifest(resolve(root));
	if (!app) return undefined;
	const installed = createInstalledFiles();
	const names = Object.keys({ ...app.manifest.dependencies, ...app.manifest.devDependencies });
	const files = new Map<string, string>();
	for (const name of names) {
		if (!name.startsWith('@markless/')) continue;
		const folder = installed.packageFolder(name, app.directory);
		if (folder !== undefined) files.set(name, join(folder, 'package.json'));
	}
	const texts = await readableTextFiles([...files.values()]);
	const manifests = new Map(
		[...files].flatMap(([name, file]) => {
			const manifest = manifestFrom(texts.get(file));
			return manifest?.version === undefined
				? []
				: [[name, { ...manifest, version: manifest.version }] as const];
		}),
	);
	const released = new Map<string, string>();
	for (const [name, { version, dependencies }] of manifests)
		for (const [needed, wanted] of Object.entries(dependencies ?? {})) {
			const found = manifests.get(needed)?.version;
			if (found !== undefined && wanted === version)
				released.set(name, version).set(needed, found);
		}
	const [newest, ...older] = [...released].sort(([, a], [, b]) => compareVersions(b, a));
	if (!newest) return undefined;
	const behind = older.filter(([, version]) => version !== newest[1]);
	if (behind.length === 0) return undefined;
	const left = behind.map(([name, version]) => `${name} is ${version}`).join(' and ');
	const wanted = behind.map(([name]) => `${name}@${newest[1]}`).join(' ');
	return `${left}, but ${newest[0]} is ${newest[1]}. Run: ${addCommand(app.directory)} ${wanted}`;
}

function addCommand(directory: string): string {
	const installed = createInstalledFiles(true);
	for (let folder = directory; ; folder = dirname(folder)) {
		const found = ADD_COMMANDS.find(
			([file]) => installed.file(join(folder, file)) !== undefined,
		);
		if (found) return found[1];
		if (dirname(folder) === folder) return 'npm install';
	}
}

// A prerelease comes before its release.
function compareVersions(a: string, b: string): number {
	const [coreA = '', preA] = a.split(/-(.*)/);
	const [coreB = '', preB] = b.split(/-(.*)/);
	const order = coreA.localeCompare(coreB, 'en', { numeric: true });
	if (order !== 0 || preA === preB) return order;
	if (preA === undefined) return 1;
	if (preB === undefined) return -1;
	return preA.localeCompare(preB, 'en', { numeric: true });
}
