import { box } from '@async/witness';
import { expectNoFailedRequests } from './failed-requests.ts';
import type { UserConfig } from 'vite';

const WAIT = { timeoutMs: 10_000 };
const NITRO_BUILD_DIR = 'node_modules/.nitro-router-mdx-client';
// Nitro previews import the server entry in-process, so each box needs its own entry path.
const NITRO_OUTPUT_DIR = '.output/router-mdx-client';

export default box(
	{
		name: 'built MDX routes resume and navigate through their client modules',
		tags: ['router', 'browser', 'mdx'],
		modes: ['build', 'preview'],
	},
	async ({ pipeline, expect, receipt }) => {
		const config = (config: UserConfig) => ({
			...config,
			root: `${config.root}/fixtures/router`,
			configFile: `${config.root}/fixtures/router/vite.config.ts`,
			nitro: {
				buildDir: NITRO_BUILD_DIR,
				output: {
					dir: NITRO_OUTPUT_DIR,
					publicDir: `${NITRO_OUTPUT_DIR}/public`,
					serverDir: `${NITRO_OUTPUT_DIR}/server`,
				},
			},
		});
		const build = await pipeline.build({ config });
		const preview = await pipeline.preview(build, { config });
		try {
			const page = await preview.browser.visit('/docs/getting-started');
			await expect.page.text(page, '[data-mdx-counter]', 'MDX Count 0', WAIT);
			await page.click('[data-mdx-counter]', WAIT);
			await expect.page.text(page, '[data-mdx-counter]', 'MDX Count 1', WAIT);
			await page.click('[data-router-home]', WAIT);
			await expect.page.text(page, 'h1', 'Markless Router', WAIT);
			await page.click('[data-home-counter]', WAIT);
			await expect.page.text(page, '[data-home-counter]', 'Button 1', WAIT);
			await page.click('a[data-markless-router-link]', WAIT);
			await expect.page.text(page, '[data-mdx-counter]', 'MDX Count 0', WAIT);
			await page.click('[data-mdx-counter]', WAIT);
			await expect.page.text(page, '[data-mdx-counter]', 'MDX Count 1', WAIT);
			const documents = (await page.networkRequests()).filter(
				(request) => request.resourceType === 'Document',
			);
			if (documents.length !== 1) throw new Error('Client routes reloaded the document');
			await expect.page.outcome(page, { consoleErrors: 0 }, WAIT);
			await expectNoFailedRequests(page);
			await receipt.capture('MDX resumed from SSR and after SPA navigation');
		} finally {
			await preview.close();
		}
	},
);
