import { expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BRAND_FONT_FILES, BRAND_FONT_MODULE, brandFont, brandFontMode, brandFontPreloadsModule } from './brand-font.ts';

const folder = (files: readonly string[]) => {
	const dir = mkdtempSync(join(tmpdir(), 'brand-font-'));
	for (const file of files) writeFileSync(join(dir, file), '');
	return dir;
};

it('builds with the brand face only when every one of its files is there', () => {
	expect(brandFontMode(folder(BRAND_FONT_FILES))).toBe('brand');
	expect(brandFontMode(folder([]))).toBe('fallback');
	expect(() => brandFontMode(folder(BRAND_FONT_FILES.slice(1)))).toThrow(/JoyElia-Regular\.woff2 missing/);
});

it('preloads the regular and bold files with the brand face, and nothing without it', () => {
	const dir = folder(BRAND_FONT_FILES);
	const brand = brandFontPreloadsModule('brand', dir);
	expect(brand).toContain(JSON.stringify(`${join(dir, 'JoyElia-Regular.woff2')}?url`));
	expect(brand).toContain(JSON.stringify(`${join(dir, 'JoyElia-Bold.woff2')}?url`));
	expect(brand).toContain('export default [font0, font1];');
	expect(brandFontPreloadsModule('fallback')).toBe('export default [];\n');
});

type Hook = { handler: (id: string) => string | null };

it('points the stylesheet import at the faces the folder holds', () => {
	for (const [files, stylesheet] of [
		[BRAND_FONT_FILES, 'brand-font.css'],
		[[], 'brand-font-fallback.css'],
	] as const) {
		const dir = folder(files);
		const plugin = brandFont(dir);
		const config = (plugin.config as () => { resolve: { alias: { replacement: string }[] } })();
		const replacement = config.resolve.alias[0]!.replacement;
		expect(replacement.endsWith(`/styles/${stylesheet}`)).toBe(true);
		expect(readFileSync(replacement, 'utf8').includes('JoyElia')).toBe(stylesheet === 'brand-font.css');
		const id = (plugin.resolveId as unknown as Hook).handler(BRAND_FONT_MODULE);
		expect((plugin.load as unknown as Hook).handler(id!)).toBe(
			brandFontPreloadsModule(stylesheet === 'brand-font.css' ? 'brand' : 'fallback', dir),
		);
	}
});
