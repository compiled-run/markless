import { box } from '@async/witness';
import type { Plugin } from 'vite';

const FIXTURE = 'fixtures/router';
const PAGE = `${FIXTURE}/pages/tally.tsui`;
const WAIT = { timeoutMs: 20_000 };

const TALLY = `import { state } from '@markless/core';

export default function Tally() @{
	let count = state(0);

	<main>
		<h1>Tally</h1>
		<button data-count onClick={() => count++}>Counted {count}</button>
	</main>
}
`;

// The dev server answers the page's first resume-module request with a 500, as a cold compile that failed once does.
function failFirstResumeModule(): Plugin {
	let failed = false;
	return {
		name: 'box:fail-first-resume-module',
		apply: 'serve',
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				const url = req.url ?? '';
				if (!failed && url.includes('tally.tsui') && url.includes('markless-resume')) {
					failed = true;
					res.statusCode = 500;
					res.end('compile failed once');
					return;
				}
				next();
			});
		},
	};
}

export default box(
	{
		name: 'router dev: a page whose resume module failed to load once still answers a press',
		tags: ['router', 'dev', 'browser'],
		modes: ['dev'],
	},
	async ({ pipeline, project, browser, expect, receipt }) => {
		await project.edit.create(PAGE, TALLY);
		await pipeline.dev({
			config: (config) => ({
				...config,
				root: `${config.root}/${FIXTURE}`,
				configFile: `${config.root}/${FIXTURE}/vite.config.ts`,
				plugins: [failFirstResumeModule(), ...(config.plugins ?? [])],
			}),
		});

		const page = await browser.visit('/tally');
		await page.click('[data-count]', WAIT);
		await expect.page.text(page, '[data-count]', 'Counted 1', WAIT);
		await page.click('[data-count]', WAIT);
		await expect.page.text(page, '[data-count]', 'Counted 2', WAIT);
		await receipt.capture('the press after a failed resume-module load still ran');
	},
);
