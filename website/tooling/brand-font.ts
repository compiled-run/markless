// Whether the brand face's files are in styles/fonts/ is a build fact; without them Shantell Sans is served as 'Joy Elia'.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

export const BRAND_FONT_DIR = fileURLToPath(new URL('../styles/fonts/', import.meta.url));
export const BRAND_FONT_FILES = [
	'JoyElia-Regular.woff2',
	'JoyElia-Regular.woff',
	'JoyElia-Bold.woff2',
	'JoyElia-Bold.woff',
] as const;
/** The brand face's files the page preloads, regular then bold. */
export const BRAND_FONT_PRELOADS = ['JoyElia-Regular.woff2', 'JoyElia-Bold.woff2'] as const;

/** The stylesheet `global.css` imports for the brand face. */
export const BRAND_FONT_CSS = '#brand-font.css';
/** The module that lists the brand face files the document preloads. */
export const BRAND_FONT_MODULE = 'virtual:brand-font-preloads';

const STYLES_DIR = fileURLToPath(new URL('../styles/', import.meta.url));

export type BrandFontMode = 'brand' | 'fallback';

/** `brand` when every brand face file is in `dir`, `fallback` when none is; a partial set throws, so a half copy never ships. */
export function brandFontMode(dir: string = BRAND_FONT_DIR): BrandFontMode {
	const present = BRAND_FONT_FILES.filter((file) => existsSync(join(dir, file)));
	if (present.length === BRAND_FONT_FILES.length) return 'brand';
	if (present.length === 0) return 'fallback';
	const missing = BRAND_FONT_FILES.filter((file) => !present.includes(file));
	throw new Error(`The brand font in ${dir} is incomplete: ${missing.join(', ')} missing.`);
}

/** The module source for {@link BRAND_FONT_MODULE}: each preloaded file as a hashed asset URL, or none. */
export function brandFontPreloadsModule(mode: BrandFontMode, dir: string = BRAND_FONT_DIR): string {
	if (mode === 'fallback') return 'export default [];\n';
	const imports = BRAND_FONT_PRELOADS.map(
		(file, index) => `import font${index} from ${JSON.stringify(`${join(dir, file)}?url`)};`,
	);
	return `${imports.join('\n')}\nexport default [${BRAND_FONT_PRELOADS.map((_, index) => `font${index}`).join(', ')}];\n`;
}

export function brandFont(dir: string = BRAND_FONT_DIR): Plugin {
	const mode = brandFontMode(dir);
	const resolved = `\0${BRAND_FONT_MODULE}`;
	return {
		name: 'compiled-website:brand-font',
		config() {
			const stylesheet = mode === 'brand' ? 'brand-font.css' : 'brand-font-fallback.css';
			return { resolve: { alias: [{ find: BRAND_FONT_CSS, replacement: join(STYLES_DIR, stylesheet) }] } };
		},
		resolveId: {
			filter: { id: /^virtual:brand-font-preloads$/ },
			handler() {
				return resolved;
			},
		},
		load: {
			filter: { id: /^\0virtual:brand-font-preloads$/ },
			handler() {
				return brandFontPreloadsModule(mode, dir);
			},
		},
	};
}
