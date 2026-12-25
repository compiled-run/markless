import { runtimeDir } from 'nitro/meta';
import { join } from 'pathe';

/** The module Nitro's own server imports its request context from. */
export const NITRO_CONTEXT_MODULE = join(runtimeDir, 'internal/context.mjs');

const PLUGIN_ID = '#markless-router/request-context';

interface RequestContextNitro {
	readonly options: {
		readonly virtual: Record<string, string>;
		readonly experimental?: { readonly asyncContext?: boolean };
		plugins: string[];
	};
}

// Nitro holds its request context weakly once the handler returns, which a streamed page does before its arms render.
export function requestContextModule() {
	return {
		name: 'markless-router:request-context',
		setup({ options }: RequestContextNitro) {
			if (!options.experimental?.asyncContext) return;
			options.virtual[PLUGIN_ID] = requestContextPluginSource(NITRO_CONTEXT_MODULE);
			options.plugins.push(PLUGIN_ID);
		},
	};
}

function requestContextPluginSource(contextModule: string): string {
	return [
		`import { nitroAsyncContext } from ${JSON.stringify(contextModule)};`,
		'const held = new WeakMap();',
		'export default function requestContext(nitroApp) {',
		"\tnitroApp.hooks?.hook('request', (event) => {",
		'\t\tconst context = nitroAsyncContext.tryUse();',
		'\t\tif (context) held.set(event.req, context);',
		'\t});',
		'}',
		'',
	].join('\n');
}
