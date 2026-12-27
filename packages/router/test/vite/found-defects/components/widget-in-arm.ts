import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';

const inArm = (family: string, widget: string, state = '') => `import { state } from '@markless/core';
import { ${family} } from '@markless/ui';

export default function InArm() @{
	let shown = state(false);
	${state}

	<main>
		<button type="button" data-testid="show" onClick={() => (shown = true)}>Show</button>
		@if (shown) {
			${widget}
		}
	</main>
}
`;

const files: Record<string, string> = {
	'pages/accordion-in-arm.tsui': inArm(
		'accordion',
		`<accordion.root>
				<accordion.item value="one">
					<accordion.itemlabel>
						<accordion.itemtrigger data-testid="trigger">One</accordion.itemtrigger>
					</accordion.itemlabel>
					<accordion.itemcontent data-testid="content">First answer</accordion.itemcontent>
				</accordion.item>
			</accordion.root>`,
	),
	'components/picks.tsui': `import { shared, state } from '@markless/core';

export const picksState = shared(
	() => {
		const picks = state({ chosen: [] as string[] });

		return {
			...picks,
			toggle(value: string) {
				picks.chosen = picks.chosen.includes(value)
					? picks.chosen.filter((chosen) => chosen !== value)
					: [...picks.chosen, value];
			},
		};
	},
	{ scope: 'subtree' },
);

export function PicksRoot({ chosen = [], children }: { readonly chosen?: string[]; readonly children?: unknown }) @{
	const picks = picksState();
	picks.chosen = chosen;

	<div>{children}</div>
}

export function PicksItem({ value, children }: { readonly value: string; readonly children?: unknown }) @{
	const picks = picksState();

	<button type="button" data-testid="trigger" aria-pressed={picks.chosen.includes(value)} onClick={() => picks.toggle(value)}>
		{children}
	</button>
}
`,
	'pages/picks-in-arm.tsui': `import { state } from '@markless/core';
import { PicksItem, PicksRoot } from '../components/picks.tsui';

export default function PicksInArm() @{
	let shown = state(false);

	<main>
		<button type="button" data-testid="show" onClick={() => (shown = true)}>Show</button>
		@if (shown) {
			<PicksRoot chosen={['one']}>
				<PicksItem value="one">One</PicksItem>
				<PicksItem value="two">Two</PicksItem>
			</PicksRoot>
		}
	</main>
}
`,
	'pages/picks-around-arm.tsui': `import { state } from '@markless/core';
import { PicksItem, PicksRoot } from '../components/picks.tsui';

export default function PicksAroundArm() @{
	let shown = state(false);

	<main>
		<button type="button" data-testid="show" onClick={() => (shown = true)}>Show</button>
		<PicksRoot chosen={['one']}>
			<PicksItem value="one">One</PicksItem>
			@if (shown) {
				<PicksItem value="one">One again</PicksItem>
			}
		</PicksRoot>
	</main>
}
`,
	'pages/collapsible-in-arm.tsui': inArm(
		'collapsible',
		`<collapsible.root>
				<collapsible.trigger data-testid="trigger">More</collapsible.trigger>
				<collapsible.content data-testid="content">Hidden text</collapsible.content>
			</collapsible.root>`,
	),
	'pages/pagination-in-arm.tsui': inArm(
		'pagination',
		`<section>
				<pagination.root count={3} page={page} onChange={(next: number) => (page = next)}>
					<pagination.item value={1}>
						<pagination.itemtrigger data-testid="page-1">1</pagination.itemtrigger>
					</pagination.item>
					<pagination.item value={2}>
						<pagination.itemtrigger data-testid="page-2">2</pagination.itemtrigger>
					</pagination.item>
					<pagination.forwardtrigger data-testid="forward">Next</pagination.forwardtrigger>
				</pagination.root>
				<output data-testid="page">{page}</output>
			</section>`,
		'let page = state(1);',
	),
};

async function showAndToggle(page: Page) {
	await page.getByTestId('show').click();
	const trigger = page.getByTestId('trigger');
	await trigger.click();
	await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
	await expect.poll(() => page.getByTestId('content').isVisible()).toBe(true);
}

function tests({ visit }: SharedApp) {
	// A part the arm creates with its widget reads the widget's shared() state from the live graph, which holds nothing for that widget yet.
	test('an accordion inside an @if arm that first opens in the browser answers its trigger', async () => {
		await visit('/accordion-in-arm', showAndToggle);
	});

	test('a part an @if arm opens under a shared() widget already on the page shows the live state, not the first seed', async () => {
		await visit('/picks-around-arm', async (page) => {
			const triggers = page.getByTestId('trigger');
			await triggers.first().click();
			await expect.poll(() => triggers.first().getAttribute('aria-pressed')).toBe('false');
			await page.getByTestId('show').click();
			await expect.poll(() => triggers.count()).toBe(2);
			await expect.poll(() => triggers.nth(1).getAttribute('aria-pressed')).toBe('false');
		});
	});

	test('a plain shared() widget inside an @if arm that first opens in the browser shows the state its root seeded', async () => {
		await visit('/picks-in-arm', async (page) => {
			await page.getByTestId('show').click();
			const triggers = page.getByTestId('trigger');
			await expect.poll(() => triggers.evaluateAll((all) => all.map((el) => el.getAttribute('aria-pressed')))).toEqual(['true', 'false']);
			await triggers.nth(1).click();
			await expect.poll(() => triggers.nth(1).getAttribute('aria-pressed')).toBe('true');
		});
	});

	test('a collapsible inside an @if arm that first opens in the browser answers its trigger', async () => {
		await visit('/collapsible-in-arm', showAndToggle);
	});

	test('a pagination inside an @if arm that first opens in the browser moves its page', async () => {
		await visit('/pagination-in-arm', async (page) => {
			await page.getByTestId('show').click();
			await page.getByTestId('forward').click();
			await expect.poll(() => page.getByTestId('page').textContent()).toBe('2');
			await expect.poll(() => page.getByTestId('page-2').getAttribute('aria-current')).toBe('page');
			await page.getByTestId('page-1').click();
			await expect.poll(() => page.getByTestId('page').textContent()).toBe('1');
		});
	});
}

export const widgetInArm: FoundDefects = { files, tests };
