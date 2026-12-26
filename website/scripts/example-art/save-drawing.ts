import { writeFileSync } from 'node:fs';
import { INK_PALETTES, inkFile, INK_PATH } from '../../components/docs/code/ink-paths.ts';

/** Writes public/examples/ink/<name>.svg, which follows the system's theme, and beside it one file fixed to each palette. */
export function saveDrawing(name: string, box: string, styles: { readonly light: string; readonly dark: string }, body: string): void {
	const file = `${INK_PATH}${name}.svg`;
	const write = (path: string, style: string) =>
		writeFileSync(
			new URL(`../../public${path}`, import.meta.url),
			`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}"><style>${style}</style>${body}</svg>\n`,
		);
	write(file, `${styles.light}@media(prefers-color-scheme:dark){${styles.dark}}`);
	for (const palette of INK_PALETTES) write(inkFile(file, palette)!, palette === 'dark' ? styles.light + styles.dark : styles.light);
}
