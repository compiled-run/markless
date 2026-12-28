import {
	MARKLESS_SOURCE_ENDING_PATTERN,
	MARKLESS_SOURCE_ENDINGS,
} from '@markless/compiler/source-files';
import { join } from 'pathe';
import { listFiles, readableTextFiles } from './build/folder-files.ts';

const SCANNED = [
	...['.{ts,tsx,mts,js,jsx,mjs,mdx}', ...MARKLESS_SOURCE_ENDINGS].map((ending) => `/**/*${ending}`),
	'!/**/{node_modules,dist,.output,.nitro,.git}/**',
];
// Only a specifier naming a Markless or .mdx module can reach a page, which is one of those.
const SPECIFIER = new RegExp(
	`(?:\\bfrom|\\bimport|\\bimport\\s*\\()\\s*['"]([^'"]*\\.(?:${MARKLESS_SOURCE_ENDING_PATTERN}|mdx)(?:\\?[^'"]*)?)['"]`,
	'g',
);

/**
 * The page modules some file in the app imports. A page nothing imports is
 * rendered only by the router, so its props never change in the browser; one
 * that is imported may be rendered as a child whose props can.
 */
export async function importedRouteModules(input: {
	readonly root: string;
	readonly isRoute: (file: string) => boolean;
	readonly resolve: (specifier: string, importer: string) => Promise<string | undefined>;
}): Promise<Set<string>> {
	const imported = new Set<string>();
	const files = await listFiles(input.root, SCANNED);
	const texts = await readableTextFiles(files.map((file) => join(input.root, file)));
	await Promise.all(
		[...texts].map(async ([path, source]) => {
			for (const [, specifier] of source.matchAll(SPECIFIER)) {
				const resolved = await input.resolve(specifier!, path);
				const file = resolved?.split('?')[0];
				if (file && file !== path && input.isRoute(file)) imported.add(file);
			}
		}),
	);
	return imported;
}
