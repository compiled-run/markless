import { mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { describe, expect, it } from 'vitest';
import {
	contentEtag,
	contentNamedFolders,
	IMMUTABLE,
	recordValidators,
	REVALIDATE,
	reusedNames,
	staticCacheControl,
} from '../src/vite/cache-headers.ts';

describe('cache headers for the files a build writes', () => {
	const folders = contentNamedFolders('assets');
	const files = new Set(['hero.jpg', 'guide.html', 'docs/index.html']);
	const isFile = (path: string) => files.has(path);

	it('marks content-named files immutable and every other file revalidated', () => {
		expect(staticCacheControl('build/chunk-a1b2.js', folders, isFile)).toBe(IMMUTABLE);
		expect(staticCacheControl('_markless/links/x9.js', folders, isFile)).toBe(IMMUTABLE);
		expect(staticCacheControl('assets/photo-Ab12.png', folders, isFile)).toBe(IMMUTABLE);
		expect(staticCacheControl('hero.jpg', folders, isFile)).toBe(REVALIDATE);
		expect(staticCacheControl('build/execution-sizes.json', folders, () => true)).toBe(
			REVALIDATE,
		);
		expect(staticCacheControl('guide', folders, isFile)).toBe(REVALIDATE);
		expect(staticCacheControl('docs/', folders, isFile)).toBe(REVALIDATE);
	});

	it('leaves a path that is no file to the server that renders it', () => {
		expect(staticCacheControl('account', folders, isFile)).toBeUndefined();
	});

	it('follows a custom assets folder', () => {
		expect(staticCacheControl('static/a-1.css', contentNamedFolders('/static/'), isFile)).toBe(
			IMMUTABLE,
		);
	});

	it('finds a name the previous build gave other bytes', () => {
		const previous = { 'build/a.js': 'h1', 'build/b.js': 'h2', 'build/gone.js': 'h3' };
		const current = { 'build/a.js': 'h1', 'build/b.js': 'changed', 'build/new.js': 'h4' };

		expect(reusedNames(previous, current)).toEqual(['build/b.js']);
	});
});

describe('validators for files that keep their name', () => {
	const folders = contentNamedFolders('assets');
	const record = (root: string) =>
		readFile(join(root, 'node_modules/.cache/markless/revalidated-files.json'), 'utf8').then(
			(text) => JSON.parse(text) as { files: Record<string, { etag: string }> },
		);

	it('records one made of the bytes alone, for every file outside the content-named folders', async () => {
		const root = await mkdtemp(join(tmpdir(), 'markless-validators-'));
		const out = join(root, '.output/public');
		try {
			await mkdir(join(out, 'build'), { recursive: true });
			await mkdir(join(out, 'twin'), { recursive: true });
			await writeFile(join(out, 'hero.jpg'), 'hero');
			await writeFile(join(out, 'twin-a.bin'), 'same');
			await writeFile(join(out, 'twin/twin-b.bin'), 'same');
			await writeFile(join(out, 'data.json'), '{}');
			await writeFile(join(out, 'data.json.br'), 'compressed copy');
			await writeFile(join(out, 'level.glb.gz'), 'a file of its own');
			await writeFile(join(out, 'build/chunk-a1.js'), 'chunk');
			await recordValidators(root, out, folders);
			const first = (await record(root)).files;

			expect(Object.keys(first).sort()).toEqual([
				'data.json',
				'hero.jpg',
				'level.glb.gz',
				'twin-a.bin',
				'twin/twin-b.bin',
			]);
			expect(first['hero.jpg']!.etag).toBe(contentEtag(new TextEncoder().encode('hero')));
			expect(first['twin-a.bin']!.etag).toBe(first['twin/twin-b.bin']!.etag);

			const later = new Date(Date.now() + 3_600_000);
			await utimes(join(out, 'hero.jpg'), later, later);
			await writeFile(join(out, 'twin/twin-b.bin'), 'other');
			await recordValidators(root, out, folders);
			const second = (await record(root)).files;

			expect(second['hero.jpg']!.etag).toBe(first['hero.jpg']!.etag);
			expect(second['twin/twin-b.bin']!.etag).not.toBe(first['twin/twin-b.bin']!.etag);
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});

	it('writes nothing for an app whose output has no such file', async () => {
		const root = await mkdtemp(join(tmpdir(), 'markless-validators-'));
		try {
			await mkdir(join(root, '.output/public/build'), { recursive: true });
			await writeFile(join(root, '.output/public/build/chunk-a1.js'), 'chunk');
			await recordValidators(root, join(root, '.output/public'), folders);

			await expect(record(root)).rejects.toThrow();
		} finally {
			await rm(root, { recursive: true, force: true });
		}
	});
});
