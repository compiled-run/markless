declare module 'virtual:press-sounds' {
	/** The page's press listener, named by its content so the file can be cached for good. */
	export const PRESS_FILE: string;
	/** The folder of the pages' sound sheets, named by their content, and the paths with a sheet of their own. */
	export const SHEETS: { readonly folder: string; readonly pages: readonly string[] };
}
