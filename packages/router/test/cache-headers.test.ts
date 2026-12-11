import { describe, expect, it } from 'vitest';
import {
	contentNamedFolders,
	IMMUTABLE,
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
		expect(staticCacheControl('build/execution-sizes.json', folders, () => true)).toBe(REVALIDATE);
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
