/** Component paths as text that is safe in a module's address; percent-encoded first, because `btoa` takes no character above U+00FF. */
export const encodePaths = (paths: ReadonlyArray<string>): string =>
	btoa(encodeURIComponent(JSON.stringify(paths)))
		.replaceAll('+', '-')
		.replaceAll('/', '_')
		.replace(/=+$/, '');

/** The paths `encodePaths` was given. */
export const decodePaths = (encoded: string): string[] =>
	JSON.parse(decodeURIComponent(atob(encoded.replaceAll('-', '+').replaceAll('_', '/'))));
