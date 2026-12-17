import { mkdir, writeFile } from 'node:fs/promises';
import { runtimeDir } from 'nitro/meta';
import { join } from 'pathe';

/** The module Nitro's own server imports its request context from. */
export const NITRO_CONTEXT_MODULE = join(runtimeDir, 'internal/context.mjs');

interface RequestContextNitro {
	readonly options: {
		readonly buildDir: string;
		readonly experimental?: { readonly asyncContext?: boolean };
		plugins: string[];
	};
}

// Nitro holds its request context weakly once the handler returns, which a streamed page does before its arms render.
export function requestContextModule() {
	return {
		name: 'markless-router:request-context',
		async setup(nitro: RequestContextNitro) {
			if (!nitro.options.experimental?.asyncContext) return;
			const dir = join(nitro.options.buildDir, 'markless-router');
			const plugin = join(dir, 'request-context.mjs');
			await mkdir(dir, { recursive: true });
			await writeFile(plugin, requestContextPluginSource(NITRO_CONTEXT_MODULE));
			nitro.options.plugins.push(plugin);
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
