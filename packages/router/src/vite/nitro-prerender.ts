import { join, normalize } from 'pathe';
import { joinURL, parseURL, withoutBase, withoutLeadingSlash } from 'ufo';
import { listFiles } from '@markless/bundler/rolldown';

interface PrerenderedRoute {
	readonly fileName?: string;
	/** The page's text, which Nitro drops once this hook returns. */
	readonly contents?: string;
	readonly skip?: boolean;
	readonly error?: unknown;
}

interface PrerenderNitro {
	readonly options: {
		readonly baseURL: string;
		readonly output: { readonly publicDir: string };
	};
	readonly hooks: {
		hook(
			name: 'prerender:config',
			handler: (config: {
				output?: Record<string, unknown>;
			}) => Promise<void>,
		): unknown;
		hook(
			name: 'prerender:route',
			handler: (route: PrerenderedRoute) => void,
		): unknown;
		hook(name: 'prerender:done', handler: () => Promise<void>): unknown;
	};
}

/** Fails a build whose prerendered pages load a client file it did not emit. */
export function prerenderedFilesModule(clientDirs: readonly string[]) {
	return {
		name: 'markless-router:prerendered-files',
		setup(nitro: PrerenderNitro) {
			const { baseURL, output } = nitro.options;
			const loaded = new Map<string, readonly string[]>();
			nitro.hooks.hook('prerender:route', ({ fileName, contents, skip, error }) => {
				if (fileName && contents && !skip && !error)
					loaded.set(fileName, prerenderedClientUrls(contents, baseURL, clientDirs));
			});
			nitro.hooks.hook('prerender:done', async () => {
				const missing = missingPrerenderedFiles(
					await filesBelow(output.publicDir, clientDirs),
					baseURL,
					loaded,
				);
				if (missing.length > 0) throw new Error(missingPrerenderedFilesMessage(missing));
			});
			nitro.hooks.hook('prerender:config', async (config) => {
				// The prerenderer serves static files ahead of pages; under another preset its default folder holds an earlier build's pages.
				config.output = { ...config.output, publicDir: nitro.options.output.publicDir };
			});
		},
	};
}

export type MissingPrerenderedFile = { readonly page: string; readonly url: string };

const IMPORT_MAP = /<script\b[^>]*\btype=["']importmap["'][^>]*>([\s\S]*?)<\/script>/gi;
const LOADED_URL = /<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi;

/** URLs a prerendered page loads from the client build folders: script and link targets plus import map targets. */
export function prerenderedClientUrls(
	html: string,
	baseURL: string,
	clientDirs: readonly string[],
): string[] {
	const urls = [...html.matchAll(LOADED_URL)].map((match) => match[1]!);
	for (const [, source] of html.matchAll(IMPORT_MAP)) {
		let map: {
			imports?: Record<string, unknown>;
			scopes?: Record<string, Record<string, unknown>>;
		};
		try {
			map = JSON.parse(source!);
		} catch {
			throw new Error(
				`Markless Router prerendered an import map that is not JSON: ${source}`,
			);
		}
		for (const target of [
			...Object.values(map.imports ?? {}),
			...Object.values(map.scopes ?? {}).flatMap((scope) => Object.values(scope)),
		])
			if (typeof target === 'string') urls.push(target);
	}
	const prefixes = clientDirs.map((dir) => joinURL(baseURL, dir, '/'));
	return [...new Set(urls)].filter((url) => prefixes.some((prefix) => url.startsWith(prefix)));
}

async function filesBelow(
	publicDir: string,
	folders: readonly string[],
): Promise<ReadonlySet<string>> {
	const files = await Promise.all(
		folders.map(async (folder) =>
			(await listFiles(join(publicDir, folder))).map((file) => join(folder, file)),
		),
	);
	return new Set(files.flat());
}

export function missingPrerenderedFiles(
	files: ReadonlySet<string>,
	baseURL: string,
	pages: ReadonlyMap<string, readonly string[]>,
): MissingPrerenderedFile[] {
	const missing: MissingPrerenderedFile[] = [];
	for (const [page, urls] of pages)
		for (const url of urls) {
			const path = decodeURIComponent(withoutBase(parseURL(url).pathname, baseURL));
			if (!files.has(normalize(withoutLeadingSlash(path)))) missing.push({ page, url });
		}
	return missing;
}

export function missingPrerenderedFilesMessage(missing: readonly MissingPrerenderedFile[]): string {
	const shown = missing.slice(0, 20).map(({ page, url }) => `- ${page} loads ${url}`);
	if (missing.length > shown.length) shown.push(`- and ${missing.length - shown.length} more`);
	return `Markless Router prerendered pages that load client files this build did not emit, so a browser would fail to load them:\n${shown.join('\n')}\nAn earlier build's output or a stale cache reached the prerendered pages; delete the build output folders and build again.`;
}
