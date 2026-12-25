import { expect, test } from 'vitest';
import type { Page } from '@playwright/test';
import type { RowSet, RowsApp } from './rows-app.ts';

const clockModule = `import { shared, state } from '@markless/core';

export const ticker = shared(
	() => {
		const time = state({ now: Date.UTC(2026, 0, 2) });
		return { ...time };
	},
	{ scope: 'app' },
);
`;

const timesModule = `export function minutesBetween(at: number, now: Date): string {
	return \`\${Math.round((now.getTime() - at) / 60_000)} min\`;
}

export function shortLabel(text: string, limit: { readonly chars: number }): string {
	return text.slice(0, limit.chars);
}
`;

// Shape one: the computed reads an app-wide shared() value; the row hands it to a helper that calls a method on it.
const clockPage = `import { computed, state } from '@markless/core';
import { ticker } from '../src/clock.tsrx';
import { minutesBetween } from '../src/times.ts';

type Entry = { readonly id: number; readonly at: number };

function Timeline({ entries }: { readonly entries: readonly Entry[] }) @{
	const clock = ticker();
	const now = computed(() => new Date(clock.now));

	<ol>
		@for (const entry of entries; key entry.id) {
			<li data-testid="row">{minutesBetween(entry.at, now)}</li>
		}
	</ol>
}

export default function ClockPage() @{
	let isOpen = state(false);
	const start = Date.UTC(2026, 0, 2);

	<main>
		<button type="button" data-testid="open" onClick={() => (isOpen = true)}>Open</button>
		@if (isOpen) {
			<Timeline entries={[{ id: 1, at: start - 5 * 60_000 }, { id: 2, at: start - 30 * 60_000 }]} />
		}
	</main>
}
`;

// Shape two: other names, the computed reads the component's own state and is read in an attribute and a text.
const statePage = `import { computed, state } from '@markless/core';
import { shortLabel } from '../src/times.ts';

type Card = { readonly key: string; readonly text: string };

function Deck({ cards }: { readonly cards: readonly Card[] }) @{
	let width = state(4);
	const limit = computed(() => ({ chars: width }));

	<section>
		@for (const card of cards; key card.key) {
			<p data-testid="row" title={shortLabel(card.text, limit)}>{shortLabel(card.text, limit)}</p>
		}
	</section>
}

export default function StatePage() @{
	let isShown = state(false);

	<div>
		<button type="button" data-testid="open" onClick={() => (isShown = true)}>Show</button>
		@if (isShown) {
			<Deck cards={[{ key: 'a', text: 'Plumbing' }, { key: 'b', text: 'Roofing' }]} />
		}
	</div>
}
`;

const rows = (page: Page) => page.getByTestId('row').allTextContents();

// A built page preloads the code a press runs; a dev page fetches about 120 modules after it, slower than the rows' time limit on a busy machine.
async function preloadPress(visit: RowsApp['visit'], page: Page, path: string): Promise<void> {
	const pressed = new Set<string>();
	await visit(path, async (first) => {
		first.on(
			'request',
			(request) => request.resourceType() === 'script' && pressed.add(request.url()),
		);
		await first.getByTestId('open').click();
		await first.getByTestId('row').first().waitFor({ timeout: 30_000 });
		for (let known = 0; known < pressed.size; await first.waitForTimeout(500))
			known = pressed.size;
	});
	expect(pressed.size).toBeGreaterThan(0);
	await page.evaluate(
		(urls) =>
			Promise.all(
				urls.map(
					(href) =>
						new Promise<void>((loaded, failed) => {
							const link = Object.assign(document.createElement('link'), {
								rel: 'modulepreload',
								href,
							});
							link.onload = () => (link.remove(), loaded());
							link.onerror = () => failed(new Error(`could not preload ${href}`));
							document.head.append(link);
						}),
				),
			),
		[...pressed],
	);
}

// A component the browser builds after a press, whose rows read a computed the component declares, shows each row
// with that computed's value: the server never sent it, so the rows' first read derives it.
export const readComputed: RowSet = {
	files: {
		'src/clock.tsrx': clockModule,
		'src/times.ts': timesModule,
		'pages/clock.tsrx': clockPage,
		'pages/state.tsrx': statePage,
	},
	tests({ browserName, mode, visit }) {
		if (browserName !== 'chromium') return;

		test(
			'rows of a component built after a press read a computed over a shared() value',
			{ timeout: 60_000 },
			async () => {
				await visit('/clock', async (page) => {
					if (mode === 'dev') await preloadPress(visit, page, '/clock');
					await page.getByTestId('open').click();
					await expect.poll(() => rows(page)).toEqual(['5 min', '30 min']);
				});
			},
		);

		test(
			'rows of a component built after a press read a computed over its own state',
			{ timeout: 60_000 },
			async () => {
				await visit('/state', async (page) => {
					if (mode === 'dev') await preloadPress(visit, page, '/state');
					await page.getByTestId('open').click();
					await expect.poll(() => rows(page)).toEqual(['Plum', 'Roof']);
					expect(await page.getByTestId('row').first().getAttribute('title')).toBe(
						'Plum',
					);
				});
			},
		);
	},
};
