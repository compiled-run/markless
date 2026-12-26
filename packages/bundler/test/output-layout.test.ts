import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterEach, expect, test } from 'vitest';
import {
	createBuildFacts,
	marklessBuildManifestPath,
	writeBuildFacts,
} from '../src/build/build-manifests.ts';
import { MARKLESS_ASSETS, MARKLESS_EXECUTION_SIZES } from '../src/build/chunking.ts';
import { MARKLESS_IMPORT_MAP_ASSET } from '../src/build/content-hash-names.ts';
import { removeLegacyBuildManifestDir, removeStaleBuildFacts } from '../src/build/old-build-facts.ts';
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

test('facts leave the bundle in memory and are written beside the client output', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-output-layout-'));
	const clientDir = join(root, '.output/public');
	const facts = createBuildFacts({ executionLogActive: true });
	const asset = (fileName: string, source: string | Uint8Array) => ({
		type: 'asset',
		fileName,
		source,
	});
	const bundle: Record<string, unknown> = {
		'build/page.css': asset('build/page.css', 'a{}'),
		[MARKLESS_ASSETS]: asset(MARKLESS_ASSETS, new TextEncoder().encode('{"files":["é"]}')),
		[MARKLESS_EXECUTION_SIZES]: asset(MARKLESS_EXECUTION_SIZES, '{"sizes":1}'),
	};

	facts.takeFrom(bundle);
	expect(facts.keep({ type: 'asset', fileName: MARKLESS_IMPORT_MAP_ASSET, source: '{}' })).toBe(
		false,
	);
	// The in-page execution log fetches the sizes, so they stay served as well.
	expect(Object.keys(bundle)).toEqual(['build/page.css', MARKLESS_EXECUTION_SIZES]);

	await writeBuildFacts(clientDir, facts.sources);
	expect(await readdir(join(root, '.output'), { recursive: true })).toEqual([
		'markless',
		'markless/build',
		'markless/build/assets.json',
		'markless/build/execution-sizes.json',
		'markless/build/import-map.json',
	]);
	expect(await readFile(marklessBuildManifestPath(clientDir, MARKLESS_ASSETS), 'utf8')).toBe(
		'{"files":["é"]}',
	);
});

test('a build clears a fact an earlier build left and this one does not write', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-output-layout-'));
	const clientDir = join(root, '.output/public');
	await writeBuildFacts(
		clientDir,
		new Map([
			[MARKLESS_IMPORT_MAP_ASSET, '{}'],
			[MARKLESS_ASSETS, '{}'],
		]),
	);
	const kept = join(marklessBuildManifestDir(clientDir), 'someone-elses.json');
	await writeFile(kept, '{}');

	await removeStaleBuildFacts(clientDir, new Map([[MARKLESS_ASSETS, '{}']]));

	expect((await readdir(marklessBuildManifestDir(clientDir))).toSorted()).toEqual([
		'assets.json',
		'someone-elses.json',
	]);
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
