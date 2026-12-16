import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterEach, expect, test } from 'vitest';
import { removeLegacyBuildManifestDir } from '../src/build/build-manifests.ts';
import { marklessBuildManifestDir, marklessToolingDir } from '../src/output-layout.ts';

let root: string | undefined;
afterEach(async () => {
	if (root) await rm(root, { recursive: true, force: true });
	root = undefined;
});

test('build facts for .output/public land in .output/markless/build', () => {
	expect(marklessToolingDir('/app/.output/public')).toBe('/app/.output/markless');
	expect(marklessBuildManifestDir('/app/.output/public')).toBe('/app/.output/markless/build');
	expect(marklessBuildManifestDir('/app/dist')).toBe('/app/markless/build');
});

test('a build removes the .markless folder an earlier version wrote beside its client output', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-output-layout-'));
	const output = join(root, '.output');
	await mkdir(join(output, '.markless/public'), { recursive: true });
	await writeFile(join(output, '.markless/public/byte-attribution.json'), '{}');
	await mkdir(join(output, 'public'), { recursive: true });

	await removeLegacyBuildManifestDir(join(output, 'public'));

	expect(await readdir(output)).toEqual(['public']);
});

test('the .markless folder stays when another client output still has facts in it', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-output-layout-'));
	await mkdir(join(root, '.markless/dist'), { recursive: true });
	await mkdir(join(root, '.markless/other'), { recursive: true });

	await removeLegacyBuildManifestDir(join(root, 'dist'));

	expect(await readdir(join(root, '.markless'))).toEqual(['other']);
});
