import { readFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { createServer } from 'vite';
import { expect, onTestFinished, test, vi } from 'vitest';
import {
	discoverPageFiles,
	routeTypegenPlugin,
	writeRouteTypes,
} from '../src/vite/route-typegen.ts';

const { mkdir, mkdtemp, rm, writeFile } = fs;

test('discovers TSUI and MDX page files below pages/', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-page-files-'));
	try {
		expect(await discoverPageFiles(root)).toEqual([]);
		await mkdir(join(root, 'pages/docs'), { recursive: true });
		for (const file of ['index.tsui', 'about.mdx', 'ignored.tsx', 'docs/[...slug].mdx'])
			await writeFile(join(root, 'pages', file), '');
		expect(await discoverPageFiles(root)).toEqual([
			'/pages/about.mdx',
			'/pages/docs/[...slug].mdx',
			'/pages/index.tsui',
		]);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});

test.each(['pages/index.tsrx', 'document.tsrx'])(
	'stops at %s and names the command that renames it',
	async (file) => {
		const root = await mkdtemp(join(tmpdir(), 'markless-old-ending-'));
		onTestFinished(() => rm(root, { recursive: true, force: true }));
		await mkdir(join(root, 'pages'));
		await writeFile(join(root, file), '');
		await expect(writeRouteTypes(fs, root)).rejects.toThrow(
			`MARKLESS_TSRX_FILE_UNSUPPORTED: ${file} ends in .tsrx, which Markless does not read. Rename the project's files with: npx create-markless upgrade tsui`,
		);
	},
);

test('a deleted page is not held by the dev server while the route types are written', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-typegen-watch-'));
	onTestFinished(() => rm(root, { recursive: true, force: true }));
	await mkdir(join(root, 'pages'));
	for (const page of ['staying', 'leaving']) await writeFile(join(root, `pages/${page}.tsui`), '');
	const server = await createServer({
		root,
		configFile: false,
		logLevel: 'silent',
		server: { middlewareMode: true, watch: null, ws: false },
		plugins: [routeTypegenPlugin()],
	});
	onTestFinished(() => server.close());
	const container = server.environments.client.pluginContainer;
	await container.buildStart();
	// Read at once: an awaited read would give the write time to land first.
	const types = () => readFileSync(join(root, '.output/markless/types/routes.d.ts'), 'utf8');
	expect(types()).toContain('/leaving');

	await rm(join(root, 'pages/leaving.tsui'));
	await container.watchChange(join(root, 'pages/leaving.tsui'), { event: 'delete' });
	expect(types(), 'the server went on before the types were written').toContain('/leaving');
	await vi.waitFor(() => expect(types()).not.toContain('/leaving'));
	expect(types()).toContain('/staying');
});
