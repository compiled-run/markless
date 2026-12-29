import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterEach, expect, test } from 'vitest';
import {
	createBuildFacts,
	marklessBuildManifestPath,
	withAbsentFactsEmpty,
	writeBuildFacts,
} from '../src/build/build-manifests.ts';
import { MARKLESS_ASSETS, MARKLESS_EXECUTION_SIZES } from '../src/build/chunking.ts';
import { MARKLESS_IMPORT_MAP_ASSET } from '../src/build/content-hash-names.ts';
import {
	marklessBuildManifestDir,
	marklessToolingDir,
	marklessToolingOutput,
} from '../src/output-layout.ts';

let root: string | undefined;
afterEach(async () => {
	if (root) await rm(root, { recursive: true, force: true });
	root = undefined;
});

test('build facts for .output/public land in .output/markless/build', () => {
	expect(marklessToolingDir('/app/.output/public')).toBe('/app/.output/markless');
	expect(marklessBuildManifestDir('/app/.output/public')).toBe('/app/.output/markless/build');
	expect(marklessBuildManifestDir('/app/dist')).toBe('/app/markless/build');
	const kept = (outDir: string) => marklessToolingDir(marklessToolingOutput(outDir, '/app'));
	expect(kept('/app/dist')).toBe('/app/.output/markless');
	expect(kept('/app/.output/public')).toBe('/app/.output/markless');
	expect(kept('/app/.vercel/output/static')).toBe('/app/.vercel/output/markless');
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

test('a build empties a fact an earlier build left and this one has none of', async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-output-layout-'));
	const clientDir = join(root, '.output/public');
	const folder = marklessBuildManifestDir(clientDir);
	const write = (facts: Record<string, string>) =>
		writeBuildFacts(clientDir, withAbsentFactsEmpty(new Map(Object.entries(facts))));
	await write({ [MARKLESS_IMPORT_MAP_ASSET]: '{"imports":{}}', [MARKLESS_ASSETS]: '{"old":1}' });
	await writeFile(join(folder, 'someone-elses.json'), '{}');
	const files = (await readdir(folder)).toSorted();

	await write({ [MARKLESS_ASSETS]: '{}' });

	expect((await readdir(folder)).toSorted()).toEqual(files);
	const texts = await Promise.all(files.map((file) => readFile(join(folder, file), 'utf8')));
	expect(files.filter((_, index) => texts[index] !== '')).toEqual([
		'assets.json',
		'someone-elses.json',
	]);
});
