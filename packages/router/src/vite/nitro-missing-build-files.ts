import { joinURL } from 'ufo';
import { MARKLESS_BUILD_PREFIX } from '@markless/bundler/rolldown';

interface MissingBuildFilesNitro {
	readonly options: {
		readonly baseURL: string;
		readonly virtual: Record<string, string>;
		handlers: { route: string; middleware: true; handler: string }[];
	};
}

const HANDLER_ID = '#markless-router/missing-build-files';

/** The names a client build gives its own files below the build folder: each ends in a content hash. */
const BUILD_FILE =
	/^(?:(?:chunk|page-scripts)-[\w-]{8}\.js|assets\/[^/]+-[\w-]{8,}\.[^/.]+)(?:\.(?:br|gz|zst))?$/;

/**
 * A file of an older build answers 404 that no cache keeps. Files of this build are served before this runs, and any
 * other address below the build folder is left to the app's pages.
 */
export function missingBuildFilesModule() {
	return {
		name: 'markless-router:missing-build-files',
		setup({ options }: MissingBuildFilesNitro) {
			options.virtual[HANDLER_ID] = missingBuildFilesSource(options.baseURL);
			options.handlers.push({
				route: `/${MARKLESS_BUILD_PREFIX}**`,
				middleware: true,
				handler: HANDLER_ID,
			});
		},
	};
}

function missingBuildFilesSource(baseURL: string): string {
	return [
		"import { HTTPError } from 'nitro';",
		`const folder = ${JSON.stringify(joinURL(baseURL, MARKLESS_BUILD_PREFIX))};`,
		`const buildFile = ${BUILD_FILE};`,
		'export default function missingBuildFiles(event) {',
		'\tconst { pathname } = event.url;',
		'\tif (!pathname.startsWith(folder) || !buildFile.test(pathname.slice(folder.length))) return;',
		// Thrown, since a route rule's one-year header replaces the one on a returned response.
		"\tthrow new HTTPError({ status: 404, headers: { 'cache-control': 'no-store' } });",
		'}',
		'',
	].join('\n');
}
