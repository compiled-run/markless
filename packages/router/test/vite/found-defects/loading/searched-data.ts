import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';
import { openHeld } from './open-held.ts';

// The page keys its data on whatever `gate` reads from the url, so each spelling puts a different value in the key.
const searchedPage = (gate: string) => `import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { Link } from '@markless/router';

export default function Searched({ url }: PageProps) @{
	const items = computed(async () => {
		const gate = ${gate};
		const response = await fetch(\`\${url.origin}/api/held?gate=\${gate}\`);
		return ((await response.json()) as string[]).map((item) => \`\${item} \${gate}\`);
	});

	<main>
		<Link data-testid="next" href={url.pathname + '?gate=' + url.pathname.slice(1) + '-next'} prefetch={false}>Next</Link>
		<Link data-testid="unrelated" href={url.pathname + '?gate=' + url.pathname.slice(1) + '-next&sort=new'} prefetch={false}>Sort</Link>
		@try {
			<ul>
				@for (const item of items; key item) {
					<li data-testid="item">{item}</li>
				}
			</ul>
		} @pending {
			<p data-testid="pending">Loading</p>
		}
	</main>
}
`;

// The gate these wait on is held-data.ts's, in the same app.
const files: Record<string, string> = {
	'pages/searched.tsui': searchedPage("url.searchParams.get('gate') ?? ''"),
	'pages/searched-iterated.tsui': searchedPage("[...url.searchParams].find(([name]) => name === 'gate')?.[1] ?? ''"),
	'pages/searched-plain.tsui': searchedPage("url.search.slice(6).split('&')[0]"),
	'pages/searched-whole.tsui': searchedPage("new URL(url).searchParams.get('gate') ?? ''"),
};

const searchedItems = (page: Page) => page.getByTestId('item').allTextContents();

function tests(app: SharedApp) {
	// The streamed answer's key holds what the computed read, here a URLSearchParams the payload cannot carry.
	test('streamed data whose async computed reads url.searchParams arrives', async () => {
		await openHeld(app, '/searched?gate=searched', async (page, release) => {
			await page.getByTestId('pending').waitFor();
			await release();
			await expect.poll(() => searchedItems(page)).toEqual(['first searched', 'second searched']);
		});
	});

	test('streamed data keyed on the url read by iterating its query, on the whole url, or on a string, arrives', async () => {
		for (const name of ['searched-iterated', 'searched-whole', 'searched-plain'])
			await openHeld(app, `/${name}?gate=${name}`, async (page, release) => {
				await page.getByTestId('pending').waitFor();
				await release();
				await expect.poll(() => searchedItems(page)).toEqual([`first ${name}`, `second ${name}`]);
			});
	});

	const askedFor = async (gate: string) => (await fetch(`${app.origin()}/api/held-count?gate=${gate}`)).json();

	// With no page fetched ahead, an in-place navigation asks the server for the new page, which runs the data again whatever
	// the key holds, so a query param the data does not read asks once more for a URLSearchParams in the key as for a string.
	test('a streamed answer keyed on url.searchParams follows the query in place as one keyed on a string does', async () => {
		const unrelatedAsks: Record<string, number> = {};
		for (const name of ['searched', 'searched-plain'])
			await openHeld(app, `/${name}?gate=${name}-moved`, async (page, release) => {
				const next = `${name}-next`;
				await release();
				await expect.poll(() => searchedItems(page)).toEqual([`first ${name}-moved`, `second ${name}-moved`]);
				await page.evaluate(() => ((window as { stayed?: boolean }).stayed = true));
				await fetch(`${app.origin()}/api/release?gate=${next}`);
				await page.getByTestId('next').click();
				await expect.poll(() => searchedItems(page)).toEqual([`first ${next}`, `second ${next}`]);
				const before = await askedFor(next);
				await page.getByTestId('unrelated').click();
				await expect.poll(() => new URL(page.url()).searchParams.get('sort')).toBe('new');
				await expect.poll(() => askedFor(next)).toBeGreaterThan(before);
				unrelatedAsks[name] = (await askedFor(next)) - before;
				expect(await page.evaluate(() => (window as { stayed?: boolean }).stayed)).toBe(true);
			});
		expect(unrelatedAsks.searched).toBe(unrelatedAsks['searched-plain']);
	});
}

export const searchedData: FoundDefects = { files, tests };
