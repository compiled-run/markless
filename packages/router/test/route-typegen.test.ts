import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { discoverPageFiles } from '../src/vite/route-typegen.ts';

test('discovers TSRX and MDX page files below pages/', async () => {
	const root = await mkdtemp(join(tmpdir(), 'markless-page-files-'));
	try {
		expect(await discoverPageFiles(root)).toEqual([]);
		await mkdir(join(root, 'pages/docs'), { recursive: true });
		for (const file of ['index.tsrx', 'about.mdx', 'ignored.tsx', 'docs/[...slug].mdx'])
			await writeFile(join(root, 'pages', file), '');
		expect(await discoverPageFiles(root)).toEqual([
			'/pages/about.mdx',
			'/pages/docs/[...slug].mdx',
			'/pages/index.tsrx',
		]);
	} finally {
		await rm(root, { recursive: true, force: true });
	}
});
