import { afterAll, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BRAND_FONT_FILES, BRAND_FONT_MODULE, brandFont, brandFontMode, brandFontModule } from './brand-font.ts';

const made: string[] = [];
afterAll(() => {
	for (const dir of made) rmSync(dir, { recursive: true, force: true });
});

const folder = (files: readonly string[]) => {
	const dir = mkdtempSync(join(tmpdir(), 'brand-font-test-'));
	made.push(dir);
	for (const file of files) writeFileSync(join(dir, file), '');
	return dir;
};

it('builds with the brand face only when every one of its files is there', () => {
	expect(brandFontMode(folder(BRAND_FONT_FILES))).toBe('brand');
	expect(brandFontMode(folder([]))).toBe('fallback');
	expect(() => brandFontMode(folder(BRAND_FONT_FILES.slice(1)))).toThrow(/JoyElia-Regular-site\.woff2 missing/);
});

it('serves the regular and bold files with the brand face, and nothing without it', () => {
	const dir = folder(BRAND_FONT_FILES);
	const brand = brandFontModule('brand', dir);
	for (const file of BRAND_FONT_FILES) expect(brand).toContain(JSON.stringify(`${join(dir, file)}?url`));
	expect(brand).toContain("export default [{ weight: '400', woff2: woff2_0, woff: woff_0 }, { weight: '700',");
	expect(brandFontModule('fallback')).toBe('export default [];\n');
});

type Hook = { handler: (id: string) => string | null };

it('lists the faces the folder holds', () => {
	for (const files of [BRAND_FONT_FILES, []]) {
		const dir = folder(files);
		const plugin = brandFont(dir);
		const id = (plugin.resolveId as unknown as Hook).handler(BRAND_FONT_MODULE);
		expect((plugin.load as unknown as Hook).handler(id!)).toBe(
			brandFontModule(files.length ? 'brand' : 'fallback', dir),
		);
	}
});

it('reads the folder from the environment instead of the default, and the remote copy only with both of its variables', async () => {
	const { brandFontSources } = await import('../scripts/brand-font.ts');
	expect(brandFontSources({ MARKLESS_PRIVATE_FONTS: '/fonts' })).toEqual([{ kind: 'folder', dir: '/fonts' }]);
	expect(brandFontSources({ MARKLESS_PRIVATE_ASSETS_REPO: 'a/b' })).toHaveLength(1);
	expect(brandFontSources({ MARKLESS_PRIVATE_ASSETS_REPO: 'a/b', MARKLESS_PRIVATE_ASSETS_TOKEN: 't' })[1]).toEqual({
		kind: 'remote',
		repo: 'a/b',
		token: 't',
	});
});

it('copies from the first folder that has every file, and otherwise leaves the build in fallback mode', async () => {
	const { setUpBrandFont } = await import('../scripts/brand-font.ts');
	const into = folder([]);
	expect((await setUpBrandFont(into, [{ kind: 'folder', dir: folder(BRAND_FONT_FILES.slice(1)) }])).mode).toBe('fallback');
	expect(brandFontMode(into)).toBe('fallback');
	const copied = await setUpBrandFont(into, [
		{ kind: 'folder', dir: folder([]) },
		{ kind: 'folder', dir: folder(BRAND_FONT_FILES) },
	]);
	expect(copied).toEqual({ mode: 'brand', into, from: 'folder' });
	expect(brandFontMode(into)).toBe('brand');
});
