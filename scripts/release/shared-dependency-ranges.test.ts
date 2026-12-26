import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { expect, test } from 'vitest';
import { releasePackages } from './release-packages.mjs';

type Manifest = { readonly dependencies?: Readonly<Record<string, string>> };

// An exact pin beside a range lets a package manager install the dependency twice: the compiler pinned yuku 0.30.0
// while @markless/yuku 0.9.0 asked for ^0.30.0, so pnpm installed 0.30.0 and 0.30.1 and every build failed to print.
test('a published package and its dependencies ask for a shared dependency with the same exact version, or both with a range', () => {
	const mismatches: string[] = [];
	for (const entry of releasePackages()) {
		const own = (entry.manifest as Manifest).dependencies ?? {};
		for (const [dependency, pin] of Object.entries(own)) {
			// Only an exact pin says which of its manifests a consumer installs.
			if (!isExact(pin)) continue;
			const theirs = installedManifest(entry.packageDir, dependency)?.dependencies ?? {};
			for (const [shared, theirRange] of Object.entries(theirs)) {
				const ourRange = own[shared];
				if (ourRange === undefined || ourRange.startsWith('workspace:')) continue;
				if (installsTwice(ourRange, theirRange))
					mismatches.push(`${entry.name} asks for ${shared} ${ourRange}, but ${dependency} asks for ${theirRange}`);
			}
		}
	}
	expect(mismatches).toEqual([]);
});

function installsTwice(ourRange: string, theirRange: string): boolean {
	if (!isExact(ourRange) && !isExact(theirRange)) return false;
	return ourRange !== theirRange;
}

function isExact(range: string): boolean {
	return /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(range);
}

function installedManifest(fromDirectory: string, name: string): Manifest | undefined {
	for (let directory = fromDirectory; ; directory = dirname(directory)) {
		const path = join(directory, 'node_modules', name, 'package.json');
		if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8')) as Manifest;
		if (dirname(directory) === directory) return undefined;
	}
}
