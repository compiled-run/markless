import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

const SHORT = 'text.slice(0, 3)';
const set = (value: string) => `rows = rows.map((one) => (one.id === row.id ? { ...one, value: ${value} } : one));`;
const box = (store: string, value = 'row.value') =>
	`<textbox.root value={${value}} onChange={(text: string) => { ${store} }}><textbox.input data-id={row.id} /></textbox.root>`;

const page = (row: string, more = '') => `import { state } from '@markless/core';
import { textbox } from '@markless/ui';
${more}export default function Page() @{
	let rows = state([{ id: 'one', value: '' }, { id: 'two', value: '' }]);
	<main>
		@for (const row of rows; key row.id) { <section>${row}</section> }
		<button type="button" onClick={() => { rows = [...rows, { id: 'new', value: '' }]; }}>add</button>
		<output>{rows.map((row) => row.value).join('|')}</output>
	</main>
}
`;

const pages: Readonly<Record<string, string>> = {
	'row-limit': page(box(set(SHORT))),
	'row-limit-item': page(box(`row.value = ${SHORT};`)),
	'row-limit-textarea': page(box(set(SHORT)).replace('textbox.input', 'textbox.textarea')),
	'row-limit-shown-otherwise': page(box(set(SHORT), 'row.value.trim()')),
	'row-limit-own-field': page(
		`<Field id={row.id} value={row.value} onText={(text) => { ${set(SHORT)} }} />`,
		`function Field({ id, value, onText }: { id: string; value: string; onText: (text: string) => void }) @{
	<input data-id={id} value={value} onInput={(event) => onText(event.currentTarget.value)} />
}
`,
	),
	'row-limit-in-child': page(
		`<Row row={row} onText={(text) => { ${set(SHORT)} }} />`,
		`function Row({ row, onText }: { row: { id: string; value: string }; onText: (text: string) => void }) @{
	let opened = state(0);
	<div>${box('onText(text);')}<i data-count onClick={() => opened++}>{opened}</i></div>
}
`,
	),
};

const checks = `import { state } from '@markless/core';
import { checkbox } from '@markless/ui';
export default function Page() @{
	let rows = state([{ id: 'one', on: false }, { id: 'two', on: true }]);
	<main>
		@for (const row of rows; key row.id) {
			<section><checkbox.root checked={row.on} onChange={() => { row.on = row.id === 'two'; }}><checkbox.trigger data-id={row.id}>agree</checkbox.trigger></checkbox.root></section>
		}
		<output>{rows.map((row) => row.on).join('|')}</output>
	</main>
}
`;

// The component has changed its own copy by the time the page refuses, and the row's item comes out the same: the row must hand it on again.
export const refusedInRows: FoundDefects = {
	files: { ...Object.fromEntries(Object.entries(pages).map(([name, source]) => [`pages/${name}.tsui`, source])), 'pages/row-refused-check.tsui': checks },
	tests({ visit }) {
		test.each(Object.keys(pages))('%s: a field in a list whose callback limits the text shows what the page stored', async (name) => {
			await visit(`/${name}`, async (page) => {
				const type = async (id: string, text: string) => {
					await page.locator(`[data-id=${id}]`).focus();
					await page.keyboard.press('End');
					await page.keyboard.type(text);
				};
				const shown = async () => [
					...(await page.locator('[data-id]').evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value))),
					await page.locator('output').textContent(),
				];
				const first = (await page.locator('[data-id=one]').elementHandle())!;
				if (name === 'row-limit-in-child') await page.locator('[data-count]').first().click();
				for (const more of ['abcde', 'fg']) {
					await type('one', more);
					await expect.poll(shown).toEqual(['abc', '', 'abc|']);
				}
				expect(await first.evaluate((element) => document.activeElement === element)).toBe(true);
				await type('two', 'vwxyz');
				await expect.poll(shown).toEqual(['abc', 'vwx', 'abc|vwx']);
				await page.locator('button').click();
				await expect.poll(shown).toEqual(['abc', 'vwx', '', 'abc|vwx|']);
				for (const more of ['12345', '67']) {
					await type('new', more);
					await expect.poll(shown).toEqual(['abc', 'vwx', '123', 'abc|vwx|123']);
				}
				if (name === 'row-limit-in-child') expect(await page.locator('[data-count]').first().textContent()).toBe('1');
			});
		});

		test('a library checkbox in a list whose callback refuses the press goes back, each time', async () => {
			await visit('/row-refused-check', async (page) => {
				const shown = async () => [
					...(await page.locator('[data-id]').evaluateAll((boxes) => boxes.map((box) => box.getAttribute('aria-checked')))),
					await page.locator('output').textContent(),
				];
				for (let turn = 0; turn < 2; turn++)
					for (const id of ['one', 'two']) {
						await page.locator(`[data-id=${id}]`).click();
						await expect.poll(shown).toEqual(['false', 'true', 'false|true']);
					}
			});
		});
	},
};
