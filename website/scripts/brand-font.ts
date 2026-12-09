// Copies the brand face into styles/fonts/ and prints which face the next build uses. Exits 0 either way unless --require.
//   node website/scripts/brand-font.ts [--into <styles/fonts dir>] [--require]
// The files come from $MARKLESS_PRIVATE_FONTS, else ~/.markless-private/fonts/joy-elia.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { BRAND_FONT_DIR, BRAND_FONT_FILES, brandFontMode } from '../tooling/brand-font.ts';

export const BRAND_FONT_SOURCE =
	process.env.MARKLESS_PRIVATE_FONTS || join(homedir(), '.markless-private', 'fonts', 'joy-elia');

export type BrandFontSetup =
	| { readonly mode: 'brand'; readonly into: string; readonly copied: boolean }
	| { readonly mode: 'fallback'; readonly into: string; readonly source: string; readonly missing: readonly string[] };

/** Copies the brand face from `source` into `into` when `source` holds every file, and reports what a build of `into` uses. */
export function setUpBrandFont(into: string = BRAND_FONT_DIR, source: string = BRAND_FONT_SOURCE): BrandFontSetup {
	const missing = BRAND_FONT_FILES.filter((file) => !existsSync(join(source, file)));
	const copied = missing.length === 0;
	if (copied) {
		mkdirSync(into, { recursive: true });
		for (const file of BRAND_FONT_FILES) copyFileSync(join(source, file), join(into, file));
	}
	if (brandFontMode(into) === 'brand') return { mode: 'brand', into, copied };
	return { mode: 'fallback', into, source, missing };
}

export function describeBrandFont(setup: BrandFontSetup): string {
	if (setup.mode === 'brand') return `brand font: Joy Elia, from ${setup.into}`;
	return `brand font files are missing, so the site builds with Shantell Sans: expected ${setup.missing.join(', ')} in ${setup.source} (or a folder named by MARKLESS_PRIVATE_FONTS)`;
}

if (import.meta.main) {
	const { values } = parseArgs({ options: { into: { type: 'string' }, require: { type: 'boolean' } } });
	const setup = setUpBrandFont(values.into ? resolve(values.into) : undefined);
	console.log(describeBrandFont(setup));
	if (values.require && setup.mode !== 'brand') process.exitCode = 1;
}
