import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from './shared-app.ts';

// A handler calls a callback its parent wrote and reads a prop that parent only hands on from its own props.
const files = {
	'lib/handed-on/shelf.tsui': `export function Shelf({ books, onPick }: { readonly books: readonly string[]; readonly onPick: (book: string) => void }) @{
	<button type="button" data-pick onClick={() => onPick(books?.[0] ?? 'nothing')}>{books.length} books</button>
}
`,
	'lib/handed-on/library.tsui': `import { state } from '@markless/core';
import { Shelf } from './shelf.tsui';

export function Library({ books }: { readonly books: readonly string[] }) @{
	let picked = state('none');
	<section>
		<Shelf books={books} onPick={(book) => { picked = book; }} />
		<output>{picked}</output>
	</section>
}
`,
	'pages/handed-on-start.tsui': `import { Link } from '@markless/router';

export default function HandedOnStart() @{
	<main><Link href="/handed-on/two">library</Link></main>
}
`,
	'pages/handed-on/[shelf].tsui': `import { state } from '@markless/core';
import { Link, type PageProps } from '@markless/router';
import { Library } from '../../lib/handed-on/library.tsui';

export default function HandedOn({ params }: PageProps<{ shelf: string }>) @{
	let books = state([params.shelf]);
	<main>
		<Library books={books} />
		<button type="button" data-add onClick={() => { books = ['new', ...books]; }}>add</button>
		<Link href="/handed-on-start">start</Link>
	</main>
}
`,
};

function tests({ visit }: SharedApp) {
	test('a handler reads the prop its parent hands on beside a callback, on a first load and after a change of page', async () => {
		const pickBothTimes = async (page: Parameters<Parameters<typeof visit>[1]>[0], first: string) => {
			await page.click('[data-pick]');
			await expect.poll(() => page.locator('output').textContent()).toBe(first);
			await page.click('[data-add]');
			await expect.poll(() => page.locator('[data-pick]').textContent()).toBe('2 books');
			await page.click('[data-pick]');
			await expect.poll(() => page.locator('output').textContent()).toBe('new');
		};
		await visit('/handed-on/one', async (page) => {
			await pickBothTimes(page, 'one');
			await page.click('text=start');
			await page.click('text=library');
			await pickBothTimes(page, 'two');
		});
	});
}

export const handedOnProp: FoundDefects = { files, tests };
