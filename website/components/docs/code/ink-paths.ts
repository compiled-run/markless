// The docs examples' ink drawings and the fixed-palette files scripts/example-art/kit.ts writes beside each.
export const INK_PATH = '/examples/ink/';
/** The generated sheet that shows an `<img>` of a drawing in the palette `<html data-ink>` names. */
export const INK_PALETTE = 'examples/ink/palette.css';
export const INK_PALETTES = ['light', 'dark'] as const;
export type InkPalette = (typeof INK_PALETTES)[number];

/** The drawing's fixed-palette file, or undefined for a URL that is not an ink drawing. */
export function inkFile(path: string, palette: InkPalette): string | undefined {
	if (!path.startsWith(INK_PATH) || !path.endsWith('.svg')) return undefined;
	const name = path.slice(INK_PATH.length, -'.svg'.length);
	if (name.includes('/') || name.includes('.')) return undefined;
	return `${INK_PATH}${name}.${palette}.svg`;
}
