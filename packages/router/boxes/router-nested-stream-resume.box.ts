import { box } from '@async/witness';

const FIXTURE = 'fixtures/router';
const LIST_PAGE = `${FIXTURE}/pages/stalls.tsui`;
const START_PAGE = `${FIXTURE}/pages/market.tsui`;
const WAIT = { timeoutMs: 20_000 };

// The outer arm settles in the shell while the nested one is still pending, so the
// nested arm streams in before the page wakes and the outer arm's records must still
// find the elements after it.
const LIST = `import { computed, state } from '@markless/core';
import { Link } from '@markless/core/router';

export default function Stalls() @{
	let bought = state(0);
	const stalls = computed(async () => ['fish', 'bread']);
	const prices = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 400));
		return ['one', 'two', 'three'];
	});

	<main>
		<h1>Stalls</h1>
		@try {
			<article>
				<p data-stall-count>{stalls.length} stalls</p>
				@try {
					<ol>
						@for (const price of prices; key price) {
							<li><em>{price}</em></li>
						}
					</ol>
				} @pending {
					<p>pricing</p>
				}
				<aside>
					<button data-buy onClick={() => bought++}>Bought {bought}</button>
				</aside>
			</article>
		} @pending {
			<p>opening</p>
		}
		<Link href="/market" data-to-market>Market</Link>
	</main>
}
`;

const START = `import { Link } from '@markless/core/router';

export default function Market() @{
	<main>
		<h1 data-market>Market</h1>
		<Link href="/stalls" data-to-stalls>Stalls</Link>
	</main>
}
`;

export default box(
	{
		name: 'router dev: an arm settled in the shell resumes after a nested arm streams into it, on load and after Link',
		tags: ['router', 'dev', 'browser', 'streaming', 'resume'],
		modes: ['dev'],
	},
	async ({ pipeline, project, browser, expect, receipt }) => {
		await project.edit.create(LIST_PAGE, LIST);
		await project.edit.create(START_PAGE, START);
		await pipeline.dev({
			config: (config) => ({
				...config,
				root: `${config.root}/${FIXTURE}`,
				configFile: `${config.root}/${FIXTURE}/vite.config.ts`,
			}),
		});

		const loaded = await browser.visit('/stalls');
		await expect.page.text(loaded, 'li em', 'one', WAIT);
		await loaded.click('[data-buy]', WAIT);
		await expect.page.text(loaded, '[data-buy]', 'Bought 1', WAIT);
		await expect.page.outcome(loaded, { navigations: 0, consoleErrors: 0 }, WAIT);

		const navigated = await browser.visit('/market');
		await expect.page.text(navigated, '[data-market]', 'Market', WAIT);
		await navigated.click('[data-to-stalls]', WAIT);
		await expect.page.text(navigated, 'li em', 'one', WAIT);
		await navigated.click('[data-buy]', WAIT);
		await expect.page.text(navigated, '[data-buy]', 'Bought 1', WAIT);
		await expect.page.outcome(navigated, { consoleErrors: 0 }, WAIT);
		const documents = (await navigated.networkRequests()).filter(
			(request) => request.resourceType === 'Document',
		);
		if (documents.length !== 1)
			throw new Error(
				`Expected the Link to swap the page in place, saw document requests:\n${documents.map((request) => request.url).join('\n')}`,
			);
		await receipt.capture(
			'the outer arm resumed past the streamed nested arm, loaded and navigated',
		);
	},
);
