import * as fs from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, onTestFinished, test } from 'vitest';
import { discoverPageFiles, writeRouteTypes } from '../src/vite/route-typegen.ts';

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
