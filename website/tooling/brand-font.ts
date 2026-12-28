// Whether the brand face's files are in styles/fonts/ is a build fact; without them Shantell Sans is served as 'Joy Elia'.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

export const BRAND_FONT_DIR = fileURLToPath(new URL('../styles/fonts/', import.meta.url));
/** The brand face's files the site serves: per weight, the site's subset and the file for old browsers. */
export const BRAND_FONT_FACES = [
	{ weight: '400', woff2: 'JoyElia-Regular-site.woff2', woff: 'JoyElia-Regular.woff' },
	{ weight: '700', woff2: 'JoyElia-Bold-site.woff2', woff: 'JoyElia-Bold.woff' },
] as const;
export const BRAND_FONT_FILES: readonly string[] = BRAND_FONT_FACES.flatMap(({ woff2, woff }) => [woff2, woff]);

/** The module that lists the brand face's files as built asset URLs, empty without them. */
export const BRAND_FONT_MODULE = 'virtual:brand-font';

export type BrandFontMode = 'brand' | 'fallback';

/** `brand` when every brand face file is in `dir`, `fallback` when none is; a partial set throws, so a half copy never ships. */
export function brandFontMode(dir: string = BRAND_FONT_DIR): BrandFontMode {
	const present = BRAND_FONT_FILES.filter((file) => existsSync(join(dir, file)));
	if (present.length === BRAND_FONT_FILES.length) return 'brand';
	if (present.length === 0) return 'fallback';
	const missing = BRAND_FONT_FILES.filter((file) => !present.includes(file));
	throw new Error(`The brand font in ${dir} is incomplete: ${missing.join(', ')} missing.`);
}

/** The module source for {@link BRAND_FONT_MODULE}. */
export function brandFontModule(mode: BrandFontMode, dir: string = BRAND_FONT_DIR): string {
	if (mode === 'fallback') return 'export default [];\n';
	const url = (file: string) => JSON.stringify(`${join(dir, file)}?url`);
	const imports = BRAND_FONT_FACES.flatMap(({ woff2, woff }, index) => [
		`import woff2_${index} from ${url(woff2)};`,
		`import woff_${index} from ${url(woff)};`,
	]);
	const faces = BRAND_FONT_FACES.map(
		({ weight }, index) => `{ weight: '${weight}', woff2: woff2_${index}, woff: woff_${index} }`,
	);
	return `${imports.join('\n')}\nexport default [${faces.join(', ')}];\n`;
}

export function brandFont(dir: string = BRAND_FONT_DIR): Plugin {
	const mode = brandFontMode(dir);
	const resolved = `\0${BRAND_FONT_MODULE}`;
	return {
		name: 'compiled-website:brand-font',
		resolveId: {
			filter: { id: /^virtual:brand-font$/ },
			handler() {
				return resolved;
			},
		},
		load: {
			filter: { id: /^\0virtual:brand-font$/ },
			handler() {
				return brandFontModule(mode, dir);
			},
		},
	};
}
