import type { Plugin as RolldownPlugin } from 'rolldown';

const NITRO_SPECIFIER = /^nitro(?:\/|$)/;

/**
 * The server build answers every import of nitro, from the router's handlers, the page server's chunks or app code,
 * with the nitro the router runs, so an app need not list nitro and the server holds one copy of it.
 */
export function routerNitroImportsPlugin(routerFile: string): RolldownPlugin {
	return {
		name: 'markless-router:nitro-imports',
		resolveId: {
			order: 'pre',
			filter: { id: NITRO_SPECIFIER },
			handler(source, importer) {
				if (importer === routerFile) return null;
				return this.resolve(source, routerFile, { skipSelf: true });
			},
		},
	};
}
