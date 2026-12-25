import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';

const rowsPage = (start: string) => `import { state } from '@markless/core';

function Row({ row }: { readonly row: { readonly id: number; readonly label: string } }) @{
	<li data-testid="row">{row.label}</li>
}

export default function Rows() @{
	let rows = state(${start} as { id: number; label: string }[]);

	<main>
		<button type="button" onClick={() => rows.push({ id: rows.length + 1, label: \`row \${rows.length + 1}\` })}>Add</button>
		<ul>
			@for (const row of rows; key row.id) {
				<Row row={row} />
			}
		</ul>
	</main>
}
`;

const paintedPage = (inIf: boolean) => `import { state } from '@markless/core';
import { paint } from '../lib/paint.ts';

function Canvas({ word }: { readonly word: string }) @{
	<div data-testid="canvas" attach={paint(word)}></div>
}

export default function Painted() @{
	let open = state(${!inIf});

	<main>
		<button type="button" data-testid="open" onClick={() => (open = true)}>Open</button>
		${inIf ? '@if (open) {\n\t\t\t<Canvas word="blue" />\n\t\t}' : '<Canvas word="blue" />'}
	</main>
}
`;

const files: Record<string, string> = {
	'lib/paint.ts': `export const paint = (word: string) => (box: HTMLElement) => {
	void import('./painted.ts').then(({ painted }) => {
		box.textContent = painted(word);
	});
};
`,
	'lib/painted.ts': `export function painted(word: string): string {
	return \`painted \${word}\`;
}
`,
	'pages/rows.tsrx': rowsPage("[{ id: 1, label: 'row 1' }]"),
	'pages/empty-rows.tsrx': rowsPage('[]'),
	'pages/defaults.tsrx': `import { state } from '@markless/core';

function Label({ text = 'none' }: { readonly text?: string }) @{
	<p data-testid="label">{text}</p>
}

function Line({ item, busy = '' }: { readonly item: string; readonly busy?: string }) @{
	<li data-testid="line">{busy === item ? 'busy' : 'idle'}</li>
}

export default function Defaults() @{
	let busy = state('');
	const items = ['a', 'b'];

	<main>
		<button type="button" onClick={() => (busy = 'a')}>Busy</button>
		<Label text={busy} />
		<ul>
			@for (const item of items; key item) {
				<Line item={item} busy={busy} />
			}
		</ul>
	</main>
}
`,
	'pages/painted.tsrx': paintedPage(true),
	'pages/painted-served.tsrx': paintedPage(false),
};

function tests({ visit }: SharedApp) {
	test('a list that gains rows after the page wakes draws each new row when the row is a component', async () => {
		await visit('/rows', async (page) => {
			await page.getByRole('button', { name: 'Add' }).click();
			await page.getByRole('button', { name: 'Add' }).click();
			await expect
				.poll(() => page.getByTestId('row').allTextContents())
				.toEqual(['row 1', 'row 2', 'row 3']);
		});
	});

	test('a list that starts empty draws the component rows added after the page wakes', async () => {
		await visit('/empty-rows', async (page) => {
			await page.getByRole('button', { name: 'Add' }).click();
			await page.getByRole('button', { name: 'Add' }).click();
			await expect.poll(() => page.getByTestId('row').allTextContents()).toEqual(['row 1', 'row 2']);
		});
	});

	test('a prop with a default value follows the parent state it is given', async () => {
		await visit('/defaults', async (page) => {
			await page.getByRole('button', { name: 'Busy' }).click();
			await expect.poll(() => page.getByTestId('label').textContent()).toBe('a');
		});
	});

	test('a prop with a default value in a list row follows the parent state it is given', async () => {
		await visit('/defaults', async (page) => {
			await page.getByRole('button', { name: 'Busy' }).click();
			await expect.poll(() => page.getByTestId('line').allTextContents()).toEqual(['busy', 'idle']);
		});
	});

	test('an attach that loads its code on demand runs with its prop on a served page', async () => {
		await visit('/painted-served', async (page) => {
			await expect.poll(() => page.getByTestId('canvas').textContent()).toBe('painted blue');
		});
	});

	test('an attach that loads its code on demand runs with its prop inside an @if arm that first opens in the browser', async () => {
		await visit('/painted', async (page) => {
			await page.getByTestId('open').click();
			await expect.poll(() => page.getByTestId('canvas').textContent()).toBe('painted blue');
		});
	});
}

export const rowsAndProps: FoundDefects = { files, tests };
