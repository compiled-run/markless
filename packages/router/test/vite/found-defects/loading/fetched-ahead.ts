import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';

const files: Record<string, string> = {
	'api/save.ts': `export default function save() {
	return Response.json(true);
}
`,
	'pages/ahead/index.tsui': `import { Link } from '@markless/router';

export default function Ahead() @{
	<main>
		<h1>Ahead</h1>
		<Link href="/ahead/next">Next</Link>
		<button type="button" onClick={() => fetch('/api/save', { method: 'POST' })}>Save</button>
	</main>
}
`,
	'pages/ahead/next.tsui': `import { Link } from '@markless/router';

export default function Next() @{
	<main>
		<h1>Next</h1>
		<Link href="/ahead">Back</Link>
	</main>
}
`,
};

function tests(app: SharedApp) {
	test('a page the router fetched ahead is not fetched again on the next visit', async () => {
		const context = await app.browser().newContext({ baseURL: app.origin() });
		try {
			const page = await context.newPage();
			const isNext = (url: string) => new URL(url).pathname.endsWith('/ahead/next');
			const fetched: string[] = [];
			page.on('request', (request) => {
				if (isNext(request.url())) fetched.push(request.url());
			});
			const ahead = page.waitForRequest((request) => isNext(request.url()));
			await page.goto('/ahead');
			await page.getByRole('link', { name: 'Next' }).hover();
			await ahead;
			await page.waitForLoadState('networkidle');
			await page.getByRole('link', { name: 'Next' }).click();
			await page.getByRole('heading', { name: 'Next' }).waitFor();
			await page.getByRole('link', { name: 'Back' }).click();
			await page.getByRole('heading', { name: 'Ahead' }).waitFor();
			await page.waitForLoadState('networkidle');
			await page.getByRole('link', { name: 'Next' }).click();
			await page.getByRole('heading', { name: 'Next' }).waitFor();
			await page.waitForLoadState('networkidle');
			expect(fetched, fetched.join('\n')).toHaveLength(1);
		} finally {
			await context.close();
		}
	});

	test('a page the router fetched ahead is fetched again on the next visit after the visitor saved', async () => {
		const context = await app.browser().newContext({ baseURL: app.origin() });
		try {
			const page = await context.newPage();
			const isNext = (url: string) => new URL(url).pathname.endsWith('/ahead/next');
			const fetched: string[] = [];
			page.on('request', (request) => {
				if (isNext(request.url())) fetched.push(request.url());
			});
			const ahead = page.waitForRequest((request) => isNext(request.url()));
			await page.goto('/ahead');
			await page.getByRole('link', { name: 'Next' }).hover();
			await ahead;
			await page.waitForLoadState('networkidle');
			await page.getByRole('link', { name: 'Next' }).click();
			await page.getByRole('heading', { name: 'Next' }).waitFor();
			await page.getByRole('link', { name: 'Back' }).click();
			await page.getByRole('heading', { name: 'Ahead' }).waitFor();
			await page.waitForLoadState('networkidle');
			const saved = page.waitForResponse((response) => response.url().endsWith('/api/save'));
			await page.getByRole('button', { name: 'Save' }).click();
			await saved;
			await page.waitForLoadState('networkidle');
			await page.getByRole('link', { name: 'Next' }).click();
			await page.getByRole('heading', { name: 'Next' }).waitFor();
			await page.waitForLoadState('networkidle');
			expect(fetched, fetched.join('\n')).toHaveLength(2);
		} finally {
			await context.close();
		}
	});
}

export const fetchedAhead: FoundDefects = { files, tests };
