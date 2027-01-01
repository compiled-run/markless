// Trial pages (`_*.mdx`) open in the owner's local docs and are left out of the published site. To publish them again, drop this plugin from vite.config.ts.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { isTrialPage, PAGES_DIR } from './docs-pages.ts';

const PAGE_GLOB = /import\.meta\.glob\(\s*(\[[^\]]*\]|'[^']*')/g;
const NOT_TRIALS = "'!/pages/**/_*', '!/pages/**/_*/**'";

/** The router's own `import.meta.glob` of the app's pages, without the trial pages; undefined where a file has none. */
export function withoutTrialPages(code: string): string | undefined {
	const published = code.replace(PAGE_GLOB, (call, patterns: string) =>
		patterns.includes("'/pages/**") ? call.replace(patterns, `[${patterns.replace(/^\[|,?\s*\]$/g, '')}, ${NOT_TRIALS}]`) : call,
	);
	return published === code ? undefined : published;
}

export function publishedPages(dir: string = PAGES_DIR): Plugin {
	const trials = (readdirSync(dir, { recursive: true }) as string[]).filter((file) => /\.(?:mdx?|tsui)$/.test(file) && isTrialPage(file));
	return {
		name: 'compiled-website:published-pages',
		apply: 'build',
		// Ahead of Vite's own handling of import.meta.glob.
		enforce: 'pre',
		transform: {
			filter: { id: /[\\/]router[\\/].*entr/, code: /import\.meta\.glob/ },
			handler(code) {
				const published = withoutTrialPages(code);
				return published === undefined ? undefined : { code: published, map: null };
			},
		},
		generateBundle() {
			const built = trials.map((file) => join(dir, file));
			for (const id of this.getModuleIds())
				if (built.includes(id.split('?', 1)[0]!)) this.error(`The published site would hold a trial page: ${id}`);
			if (this.environment.config.consumer === 'client' && trials.length > 0)
				this.environment.logger.info(`Left ${trials.length} trial pages (pages/**/_*) out of the published site; they open in vp dev.`);
		},
	};
}
