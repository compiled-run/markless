import { box } from '@async/witness';

const FIXTURE = 'fixtures/router';
const FAMILY = `${FIXTURE}/components/Lantern.tsrx`;
const PAGE = `${FIXTURE}/pages/lanterns.tsrx`;
const START = `${FIXTURE}/pages/quay.tsrx`;
const WAIT = { timeoutMs: 20_000 };

// A subtree-scoped family whose root and part render only once a slow value settles,
// so the shell never names it and the streamed arm is the only place it arrives.
const LANTERN = `import type { Children } from '@markless/core';
import { shared, state } from '@markless/core';

const lantern = shared(
	() => {
		const flame = state({ lit: false });
		return { ...flame };
	},
	{ scope: 'subtree' },
);

export function LanternFrame({ children }: { readonly children?: Children }) @{
	const flame = lantern();

	<figure data-lit={flame.lit}>{children}</figure>
}

export function LanternWick({ name }: { readonly name: string }) @{
	const flame = lantern();

	<button data-wick aria-pressed={flame.lit} onClick={() => (flame.lit = !flame.lit)}>{name}</button>
}
`;

const LANTERNS = `import { computed } from '@markless/core';
import { Link } from '@markless/core/router';
import { LanternFrame, LanternWick } from '../components/Lantern.tsrx';

export default function Lanterns() @{
	const name = computed(async () => {
		await new Promise((resolve) => setTimeout(resolve, 400));
		return 'Harbour light';
	});

	<main>
		<h1>Lanterns</h1>
		@try {
			<LanternFrame>
				<LanternWick name={name} />
			</LanternFrame>
		} @pending {
			<p>trimming</p>
		}
		<Link href="/quay">Quay</Link>
	</main>
}
`;

const QUAY = `import { Link } from '@markless/core/router';

export default function Quay() @{
	<main>
		<h1 data-quay>Quay</h1>
		<Link href="/lanterns" data-to-lanterns>Lanterns</Link>
	</main>
}
`;

export default box(
	{
		name: 'router dev: a shared family first rendered in a streamed arm answers presses, on load and after Link',
		tags: ['router', 'dev', 'browser', 'streaming', 'shared'],
		modes: ['dev'],
	},
	async ({ pipeline, project, browser, expect, receipt }) => {
		await project.edit.create(FAMILY, LANTERN);
		await project.edit.create(PAGE, LANTERNS);
		await project.edit.create(START, QUAY);
		await pipeline.dev({
			config: (config) => ({
				...config,
				root: `${config.root}/${FIXTURE}`,
				configFile: `${config.root}/${FIXTURE}/vite.config.ts`,
			}),
		});

		const loaded = await browser.visit('/lanterns');
		await expect.page.text(loaded, '[data-wick]', 'Harbour light', WAIT);
		await loaded.click('[data-wick]', WAIT);
		await expect.page.attribute(loaded, '[data-wick]', 'aria-pressed', 'true', WAIT);
		await expect.page.outcome(loaded, { consoleErrors: 0 }, WAIT);

		const navigated = await browser.visit('/quay');
		await expect.page.text(navigated, '[data-quay]', 'Quay', WAIT);
		await navigated.click('[data-to-lanterns]', WAIT);
		await expect.page.text(navigated, '[data-wick]', 'Harbour light', WAIT);
		await navigated.click('[data-wick]', WAIT);
		await expect.page.attribute(navigated, '[data-wick]', 'aria-pressed', 'true', WAIT);
		await expect.page.outcome(navigated, { consoleErrors: 0 }, WAIT);
		await receipt.capture('the streamed family answered a press on load and after a Link');
	},
);
