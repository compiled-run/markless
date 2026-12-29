/** An address from the site's root moves into the folder the app is served in; any other link stays as written. */
export function __marklessFolderHref<Href>(folder: string, href: Href): Href | string {
	return typeof href === 'string' && href.startsWith('/') && !href.startsWith('//')
		? folder + href
		: href;
}
