import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'pathe';
import {
	checkContentNames,
	contentNamedFolders,
	recordValidators,
	REVALIDATE,
} from './cache-headers.ts';

interface CacheHeadersNitro {
	readonly options: {
		readonly dev?: boolean;
		readonly buildDir: string;
		readonly rootDir: string;
		readonly output: { readonly publicDir: string };
		plugins: string[];
	};
	readonly hooks?: { hook(name: 'compiled', handler: () => Promise<void>): unknown };
}

/** The client build's assets folder, which Nitro serves as content-named. */
export type CacheHeadersState = { assetsDir: string };

export function cacheHeadersState(): CacheHeadersState {
	return { assetsDir: 'assets' };
}

// Nitro sends no cache header for a file it serves from public/ or a prerendered page, so browsers guess how long to keep it.
const revalidateFilesSource = `import { getAsset } from '#nitro/virtual/public-assets';
const servedAsFile = (pathname) => {
	const id = pathname.replace(/\\/$/, '') || '/';
	return Boolean(getAsset(id) || getAsset(id + '.html') || getAsset(id.replace(/\\/$/, '') + '/index.html'));
};
export default function revalidateFiles(nitroApp) {
	nitroApp.hooks?.hook('response', (response, event) => {
		if (!servedAsFile(event.url.pathname)) return;
		try {
			if (!response.headers.has('cache-control'))
				response.headers.set('cache-control', ${JSON.stringify(REVALIDATE)});
			// Nitro's ETag is a hash of the bytes; a modification time would also answer If-Modified-Since.
			if (response.headers.get('cache-control') === ${JSON.stringify(REVALIDATE)})
				response.headers.delete('last-modified');
		} catch {}
	});
}
`;

export function cacheHeadersModule(state: CacheHeadersState) {
	return {
		name: 'markless-router:cache-headers',
		async setup(nitro: CacheHeadersNitro) {
			if (nitro.options.dev) return;
			const dir = join(nitro.options.buildDir, 'markless-router');
			const plugin = join(dir, 'revalidate-files.mjs');
			await mkdir(dir, { recursive: true });
			await writeFile(plugin, revalidateFilesSource);
			nitro.options.plugins.push(plugin);
			nitro.hooks?.hook('compiled', async () => {
				const folders = contentNamedFolders(state.assetsDir);
				const { rootDir, output } = nitro.options;
				await checkContentNames(rootDir, output.publicDir, folders);
				await recordValidators(rootDir, output.publicDir, folders);
			});
		},
	};
}
