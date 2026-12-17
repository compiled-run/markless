import { box } from '@async/witness';
import { MARKLESS_DEV_PAGE_EDIT_EVENT } from '../../bundler/src/dev-error/index.ts';

const FIXTURE = 'fixtures/router';
const TIDES = `${FIXTURE}/pages/tides.tsrx`;
const REEFS = `${FIXTURE}/pages/reefs.tsrx`;
const WAIT = { timeoutMs: 20_000 };
const PAGE_EDIT = { client: { hmr: 'none' as const, messages: [MARKLESS_DEV_PAGE_EDIT_EVENT] } };

const tides = `import { Link } from '@markless/core/router';

export default function Tides() @{
	<main>
		<h1 data-tides>Tides</h1>
		<Link href="/reefs" data-to-reefs>Reefs</Link>
	</main>
}
`;

// The arm is closed when the page is served, so opening it renders the arm from the browser's copy of the page's code.
const armBefore = `<div class="shells">
					<button data-shells onClick={() => found++}>Shells {found}</button>
				</div>`;
const armAfter = `<section class="shells">
					<p>Low tide</p>
					<span><button data-shells onClick={() => found++}>Shells {found}</button></span>
				</section>`;
const reefs = `import { state } from '@markless/core';
import { Link } from '@markless/core/router';

export default function Reefs() @{
	let open = state(false);
	let found = state(0);

	<main>
		<h1 data-reefs>Reefs</h1>
		<button data-dive onClick={() => (open = !open)}>Dive</button>
		@if (open) {
			${armBefore}
		}
		<Link href="/tides" data-to-tides>Tides</Link>
	</main>
}
`;

export default box(
	{
		name: 'router dev: after an edit to a page this tab already ran, a Link to it loads code that matches its markup',
		tags: ['router', 'dev', 'browser', 'hmr', 'navigation'],
		modes: ['dev'],
	},
	async ({ pipeline, project, browser, expect, receipt }) => {
		await project.edit.create(TIDES, tides);
		await project.edit.create(REEFS, reefs);
		await pipeline.dev({
			config: (config) => ({
				...config,
				root: `${config.root}/${FIXTURE}`,
				configFile: `${config.root}/${FIXTURE}/vite.config.ts`,
			}),
		});

		const tab = await browser.visit('/tides');
		await tab.click('[data-to-reefs]', WAIT);
		await tab.click('[data-dive]', WAIT);
		await tab.click('[data-shells]', WAIT);
		await expect.page.text(tab, '[data-shells]', 'Shells 1', WAIT);
		await tab.click('[data-to-tides]', WAIT);
		await expect.page.text(tab, '[data-tides]', 'Tides', WAIT);

		// Tides stays open and untouched: only the page it links to changes.
		const edit = await project.edit(REEFS, { replace: [armBefore, armAfter] });
		await expect.edit(edit, PAGE_EDIT, WAIT);
		await tab.click('[data-to-reefs]', WAIT);
		await expect.page.text(tab, '[data-reefs]', 'Reefs', WAIT);
		await tab.click('[data-dive]', WAIT);
		await expect.page.bodyText(tab, { contains: 'Low tide' }, WAIT);
		await tab.click('[data-shells]', WAIT);
		await expect.page.text(tab, '[data-shells]', 'Shells 1', WAIT);
		await expect.page.outcome(tab, { consoleErrors: 0 }, WAIT);
		await receipt.capture('the edited page answered with its new code after the Link');
	},
);
