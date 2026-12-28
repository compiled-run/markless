// Apart from the listener, so the navbar does not bring the listener's code along.
/** The address of the sheet `sheetsFor` asks for at `pathname`, so the page can fetch it ahead. */
export function sheetUrl({ folder, pages }: { readonly folder: string; readonly pages: readonly string[] }, pathname: string): string {
	const file = !pages.includes(pathname) ? 'site' : pathname === '/' ? 'home' : pathname.slice(1).replaceAll('/', '-');
	return `${folder}${file}.json`;
}
