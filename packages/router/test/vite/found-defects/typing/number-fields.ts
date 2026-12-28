import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

const NUMBER = 'Number(event.currentTarget.value)';
const numberType = 'type="number" step="any"';
const decimalText = 'inputmode="decimal"';

const page = (setup: string, field: string, state = 'n', set = 'n = 40;') => `import { state } from '@markless/core';
${field.includes('<Price') ? "import Price from '../lib/typing/price.tsui';\n" : ''}export default function Page() @{
	${setup}
	<main>
		${field}
		<button type="button" onClick={() => { ${set} }}>set</button>
		<output>{String(${state})}</output>
		<input id="next" />
	</main>
}
`;

const field = (attributes: string, value: string, store: string) =>
	`<input data-field ${attributes} value={${value}} onInput={(event) => { ${store} }} />`;

/** Keys pressed one at a time, then what the field and the state must say. */
type Step = readonly [keys: ReadonlyArray<string>, field: string, state: string];

async function follows(page: Page, steps: ReadonlyArray<Step>) {
	const input = page.locator('[data-field]').first();
	for (const [keys, shown, stored] of steps) {
		for (const key of keys) {
			if (key === 'select') await input.selectText();
			else if (key === 'leave') await page.locator('#next').focus();
			else if (key === 'set') await page.locator('button').click();
			else await input.press(key);
			// A person's pace, so each key's write is on the page before the next one.
			await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 30)));
		}
		const step = keys.join(' ');
		await expect.poll(async () => [step, await input.inputValue(), await page.locator('output').textContent()]).toEqual([step, shown, stored]);
	}
}

const correcting: ReadonlyArray<Step> = [
	[['select', '1', '2', '.', '5'], '12.5', '12.5'],
	[['Backspace', '7'], '12.7', '12.7'],
	[['select', '1', '.', '0', '5'], '1.05', '1.05'],
	[['Backspace', '2'], '1.02', '1.02'],
	[['select', '-', '3'], '-3', '-3'],
	[['set'], '40', '40'],
];

const pages: Readonly<Record<string, readonly [source: string, steps: ReadonlyArray<Step>]>> = {
	'number-state': [page('let n = state<number>(0);', field(numberType, 'n', `n = ${NUMBER};`)), correcting],
	'number-text-state': [page("let n = state('');", field(numberType, 'n', 'n = event.currentTarget.value;'), 'n', "n = '40';"), correcting],
	'number-decimal-text': [page('let n = state<number>(0);', field(decimalText, 'n', `n = ${NUMBER} || 0;`)), correcting],
	'number-in-child': [page('let n = state<number>(0);', '<Price n={n} onNumber={(next) => { n = next; }} />'), correcting],
	'number-in-rows': [
		page(
			"let rows = state([{ id: 'a', n: 0 }, { id: 'b', n: 0 }]);",
			`@for (const row of rows; key row.id) { ${field(numberType, 'row.n', `row.n = ${NUMBER};`)} }`,
			'rows[0].n',
			'rows[0].n = 40;',
		),
		correcting,
	],
	'number-formatted': [
		page('let n = state<number>(0);', field(numberType, 'n.toFixed(2)', `n = ${NUMBER};`)),
		[
			[['select', '1', '2', '.', '5'], '12.5', '12.5'],
			[['leave'], '12.50', '12.5'],
		],
	],
	'number-limited': [
		page('let n = state<number>(20);', field(numberType, 'n', `n = Math.min(100, Math.max(5, ${NUMBER}));`)),
		[
			[['select', '9', '9', '.', '5'], '99.5', '99.5'],
			[['select', '1'], '5', '5'],
			[['select', '-'], '', '5'],
			[['leave'], '5', '5'],
		],
	],
	'number-exponent': [
		page('let n = state<number>(0);', field(numberType, 'n', `n = ${NUMBER};`)),
		[
			[['select', '1', 'e', '5'], '1e5', '100000'],
			[['leave'], '100000', '100000'],
		],
	],
	'number-comma': [
		page('let n = state<number>(0);', field(decimalText, 'n', "n = Number(event.currentTarget.value.replace(',', '.')) || 0;")),
		[
			[['select', '1', '2', ',', '5'], '12,5', '12.5'],
			[['Backspace', '7'], '12,7', '12.7'],
			[['leave'], '12.7', '12.7'],
		],
	],
	'number-half-typed': [
		page('let n = state<number>(8);', field(decimalText, 'n', `n = ${NUMBER} || 0;`)),
		[
			[['select', '1', '2', '.'], '12.', '12'],
			[['leave'], '12', '12'],
			[['select', '-'], '-', '0'],
			[['leave'], '0', '0'],
			[['select', 'Delete'], '', '0'],
			[['5'], '5', '5'],
			[['select', 'Delete', 'leave'], '0', '0'],
		],
	],
};

// A field keeps what is typed while it already says the number the page stored, and shows that number once the visitor leaves it.
export const numberFields: FoundDefects = {
	files: {
		'lib/typing/price.tsui': `export default function Price({ n, onNumber }: { readonly n: number; readonly onNumber: (n: number) => void }) @{
	<input data-field ${numberType} value={n} onInput={(event) => onNumber(${NUMBER})} />
}
`,
		...Object.fromEntries(Object.entries(pages).map(([name, [source]]) => [`pages/${name}.tsui`, source])),
	},
	tests({ visit }) {
		test.each(Object.entries(pages).map(([name, [, steps]]) => ({ name, steps })))('$name keeps the number being typed', async ({ name, steps }) => {
			await visit(`/${name}`, (page) => follows(page, steps));
		});
	},
};
