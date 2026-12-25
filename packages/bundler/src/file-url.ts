const DRIVE_PATH = /^[A-Za-z]:\//;
// What the URL parser drops, takes for a delimiter, or reads as an escape instead of a character of the path.
const PATH_CHARACTERS_TO_ESCAPE = /[%?#\\\t\n\r]/g;

/** The `file:` URL of an absolute path spelled with forward slashes, as `import()` needs it. */
export function fileUrlFor(path: string): string {
	const escaped = path.replace(PATH_CHARACTERS_TO_ESCAPE, encodeURIComponent);
	return new URL(`file://${DRIVE_PATH.test(path) ? '/' : ''}${escaped}`).href;
}

/** The path a `file:` URL names, spelled with forward slashes. */
export function filePathFrom(url: string): string {
	const { host, pathname } = new URL(url);
	const path = decodeURIComponent(pathname);
	if (host) return `//${host}${path}`;
	return DRIVE_PATH.test(path.slice(1)) ? path.slice(1) : path;
}
