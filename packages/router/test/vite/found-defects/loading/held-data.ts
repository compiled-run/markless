import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';
import { gateFiles, openHeld } from './open-held.ts';

const heldPage = (extra: { readonly imports?: string; readonly state?: string; readonly body?: string } = {}) =>
	`import { computed, state } from '@markless/core';
import type { PageProps } from '@markless/router';
${extra.imports ?? ''}
export default function Held({ url }: PageProps) @{
	let taps = state(0);
	let picks = state(0);
	${extra.state ?? ''}
	const items = computed(async () => {
		const response = await fetch(\`\${url.origin}/api/held\${url.search}\`);
		return (await response.json()) as string[];
	});

	<main>
		${extra.body ?? ''}
		<button type="button" data-testid="tap" onClick={() => taps++}>Tap</button>
		<output data-testid="taps">{taps}</output>
		@try {
			<section>
				<ul>
					@for (const item of items; key item) {
						<li>
							<button type="button" data-testid="item" onClick={() => picks++}>{item}</button>
						</li>
					}
				</ul>
				<output data-testid="picks">{picks}</output>
			</section>
		} @pending {
			<p data-testid="pending">Loading</p>
		}
	</main>
}
`;

const files: Record<string, string> = {
	...gateFiles,
	'lib/mark.ts': `export function mark(element: HTMLElement): void {
	element.dataset.started = 'yes';
}
`,
	'pages/held.tsrx': heldPage(),
	'pages/held-seen.tsrx': heldPage({
		imports: "import { mark } from '../lib/mark.ts';",
		state: 'let seen = state(0);',
		body: `<p data-testid="seen" onVisible={() => seen++}>{seen}</p>
		<div data-testid="started" attach={mark}></div>`,
	}),
	'pages/start.tsrx': `import type { PageProps } from '@markless/router';
import { Link } from '@markless/router';

export default function Start({ url }: PageProps) @{
	<main>
		<Link href={\`/held\${url.search}\`} prefetch={false}>Go</Link>
	</main>
}
`,
	'pages/held-modals.tsrx': `import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { modal } from '@markless/ui';

export default function HeldModals({ url }: PageProps) @{
	const items = computed(async () => {
		const response = await fetch(\`\${url.origin}/api/held\${url.search}\`);
		return (await response.json()) as string[];
	});

	<main>
		@try {
			<ul>
				@for (const item of items; key item) {
					<li>
						<modal.root>
							<modal.trigger data-testid="trigger">{item}</modal.trigger>
							<modal.content data-testid="content">
								<modal.title>{item}</modal.title>
							</modal.content>
						</modal.root>
					</li>
				}
			</ul>
		} @pending {
			<p data-testid="pending">Loading</p>
		}
	</main>
}
`,
};

async function expectHeldDataWorks(page: Page) {
	await expect.poll(() => page.getByTestId('item').allTextContents()).toEqual(['first', 'second']);
	await page.getByTestId('item').first().click();
	await expect.poll(() => page.getByTestId('picks').textContent()).toBe('1');
}

function tests(app: SharedApp) {
	test('streamed data shows and answers presses when nothing woke the page before it arrived', async () => {
		await openHeld(app, '/held?gate=quiet', async (page, release) => {
			await page.getByTestId('pending').waitFor();
			await release();
			await expectHeldDataWorks(page);
		});
	});

	test('streamed data shows and answers presses when the page woke to a press before the data arrived', async () => {
		await openHeld(app, '/held?gate=press', async (page, release) => {
			await page.getByTestId('pending').waitFor();
			await page.getByTestId('tap').click();
			await expect.poll(() => page.getByTestId('taps').textContent()).toBe('1');
			await release();
			await expectHeldDataWorks(page);
		});
	});

	test('streamed data shows and answers presses when an onVisible handler woke the page before the data arrived', async () => {
		await openHeld(app, '/held-seen?gate=seen', async (page, release) => {
			await page.getByTestId('pending').waitFor();
			await expect.poll(() => page.getByTestId('seen').textContent()).toBe('1');
			await release();
			await expectHeldDataWorks(page);
			await expect.poll(() => page.getByTestId('started').getAttribute('data-started')).toBe('yes');
		});
	});

	test('streamed data shows and answers presses when an in-place navigation woke the page before the data arrived', async () => {
		await openHeld(app, '/start?gate=navigation', async (page, release) => {
			await page.waitForLoadState('networkidle');
			await page.getByRole('link', { name: 'Go' }).click();
			await page.getByTestId('pending').waitFor();
			await page.getByTestId('tap').click();
			await expect.poll(() => page.getByTestId('taps').textContent()).toBe('1');
			await release();
			await expectHeldDataWorks(page);
		});
	});

	test('a modal inside a streamed @try arm opens', async () => {
		await openHeld(app, '/held-modals?gate=modals', async (page, release) => {
			await page.getByTestId('pending').waitFor();
			await release();
			await page.waitForLoadState('networkidle');
			const trigger = page.getByTestId('trigger').first();
			await trigger.click();
			await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
			await expect.poll(() => page.getByTestId('content').first().isVisible()).toBe(true);
		});
	});
}

export const heldData: FoundDefects = { files, tests };
