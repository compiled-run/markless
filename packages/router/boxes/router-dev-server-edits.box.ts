import { box } from '@async/witness';

const FIXTURE = 'fixtures/router-full-stack';
const HOME = `${FIXTURE}/pages/index.tsui`;
const ENDPOINT = `${FIXTURE}/api/health.ts`;
const LABEL = `${FIXTURE}/server/label.ts`;
const MIDDLEWARE = `${FIXTURE}/middleware/request.ts`;
const ANSWER = '[data-answer]';
const WAIT = { timeoutMs: 20_000 };

const BROKEN_ENDPOINT = `import { label } from '../server/label.ts';
export default function health(http: import('@markless/router').EndpointHttpContext) {
	throw new Error('broken ' + label);
	return { answer: label + ' for ' + http.locals.requestId };
}
`;

const PAGE = `import { computed } from '@markless/core';

export default function Home() @{
	const health = computed(async () => {
		const response = await fetch('/api/health');
		if (!response.ok) throw new Error('Could not load');
		return (await response.json()) as { answer: string };
	});

	<main>
		@try {
			<p data-answer>{health.answer}</p>
		} @pending {
			<p>Loading</p>
		} @catch (error) {
			<p data-answer>{error.message}</p>
		}
	</main>
}
`;

export default box(
	{
		name: 'router dev: an edit to an endpoint, a file it imports or a middleware reloads the open page once',
		tags: ['router', 'dev', 'browser', 'hmr', 'api', 'middleware'],
		modes: ['dev'],
	},
	async ({ pipeline, project, browser, expect, receipt }) => {
		await project.edit.create(LABEL, "export const label = 'first';\n");
		await project.edit(ENDPOINT, () => BROKEN_ENDPOINT);
		await project.edit(HOME, () => PAGE);
		await pipeline.dev({
			config: (config) => ({
				...config,
				root: `${config.root}/${FIXTURE}`,
				configFile: `${config.root}/${FIXTURE}/vite.config.ts`,
			}),
		});

		const home = await browser.visit('/');
		await expect.page.text(home, ANSWER, 'Could not load', WAIT);

		await project.edit(ENDPOINT, { replace: ["\tthrow new Error('broken ' + label);\n", ''] });
		await expect.page.text(home, ANSWER, 'first for router-full-stack', WAIT);
		await expect.page.outcome(home, { navigations: 1 }, WAIT);

		await project.edit(LABEL, { replace: ['first', 'second'] });
		await expect.page.text(home, ANSWER, 'second for router-full-stack', WAIT);
		await expect.page.outcome(home, { navigations: 2 }, WAIT);

		await project.edit(MIDDLEWARE, {
			replace: ["requestId = 'router-full-stack'", "requestId = 'edited'"],
		});
		await expect.page.text(home, ANSWER, 'second for edited', WAIT);
		await expect.page.outcome(home, { navigations: 3 }, WAIT);
		await receipt.capture('each server edit reloaded the open page once');
	},
);
