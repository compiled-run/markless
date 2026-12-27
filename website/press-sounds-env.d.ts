declare module 'virtual:press-sounds' {
	/** The script every page inlines: the audio unlock, which fetches the page's press listener. */
	export const UNLOCK: string;
	/** The folder of the pages' sound sheets, named by their content, and the paths with a sheet of their own. */
	export const SHEETS: { readonly folder: string; readonly pages: readonly string[] };
}
