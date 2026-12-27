// The router's own manifest and matcher decide every answer these figures show.
import { buildRouteManifestFromFileIds, matchRouteManifest } from '@markless/router';

export type Answer = { readonly file: string | undefined; readonly error: string };

/** Which file in `pages/` answers `address`, given these files; a list the router refuses comes back as its error. */
export function answer(files: readonly string[], address: string): Answer {
	try {
		const manifest = buildRouteManifestFromFileIds(files.map((file) => 'pages/' + file));
		const match = matchRouteManifest(address, manifest);
		return { file: match?.route.file.slice('pages/'.length), error: '' };
	} catch (error) {
		return { file: undefined, error: error instanceof Error ? (error.message.split('\n')[0] ?? '') : '' };
	}
}

/** The address one file in `pages/` answers, or '' for a file that is not a page. */
export function addressOf(file: string): string {
	try {
		return buildRouteManifestFromFileIds(['pages/' + file]).routes[0]?.pathname ?? '';
	} catch {
		return '';
	}
}

/** What the user types in an address bar, kept to a path that starts with a slash. */
export function path(typed: string): string {
	const cleaned = typed.trim().replace(/\s+/g, '-').toLowerCase();
	return cleaned.startsWith('/') ? cleaned : '/' + cleaned;
}

/** The file that answers `address` and the `params` it is given, as the router would hand them over. */
export function match(files: readonly string[], address: string) {
	const manifest = buildRouteManifestFromFileIds(files.map((file) => 'pages/' + file));
	const found = matchRouteManifest(address, manifest);
	return { file: found?.route.file.slice('pages/'.length), params: found?.params ?? {} };
}
