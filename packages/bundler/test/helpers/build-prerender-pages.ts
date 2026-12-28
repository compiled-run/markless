// Builds pages of vite-prerender-multi-child one after another in this process, each as its own app; one that fails leaves the others built.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'pathe';
import { createBuilder } from 'vite';
import type { PrerenderPage } from './prerender-pages.ts';

const fixture = resolve(import.meta.dirname, '../../fixtures/vite-prerender-multi-child');
const pages = JSON.parse(process.argv[2]!) as readonly (PrerenderPage & { readonly dist: string })[];

for (const { page, wake, dist } of pages) {
	process.env.MARKLESS_FIXTURE_PAGE = page;
	if (wake) process.env.MARKLESS_PRERENDER_WAKE = '1';
	else delete process.env.MARKLESS_PRERENDER_WAKE;
	try {
		const builder = await createBuilder({
			configFile: resolve(fixture, 'vite.config.ts'),
			root: fixture,
			logLevel: 'error',
			build: { outDir: dist, emptyOutDir: true },
			environments: { ssr: { build: { outDir: resolve(dist, 'server') } } },
		});
		await builder.buildApp();
	} catch (error) {
		await mkdir(dist, { recursive: true });
		await writeFile(resolve(dist, 'failed.txt'), error instanceof Error ? error.stack! : String(error));
	}
}
