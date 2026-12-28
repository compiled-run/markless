import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

const SET = 'fields = fields.map((one) => (one.id === field.id ? { ...one, value: text } : one));';
const box = (root: string, parts: string) =>
	`<textbox.root value={field.value} onChange={(text: string) => { ${SET} }} ${root}><textbox.label>{field.id}</textbox.label>${parts}</textbox.root>`;
const input = '<textbox.input data-id={field.id} />';

const page = (row: string, more = '') => `import { state } from '@markless/core';
import { textbox } from '@markless/ui';
${more}export default function Page() @{
	let fields = state([{ id: 'one', value: '' }, { id: 'two', value: '' }]);
	<main>
		@for (const field of fields; key field.id) { <section>${row}</section> }
		<button type="button" onClick={() => { fields = fields.map((one) => ({ ...one, value: 'set' })); }}>set</button>
		<output>{fields.map((field) => field.value).join('|')}</output>
	</main>
}
`;

const pages: Readonly<Record<string, string>> = {
	'library-field': page(box('', input)),
	'library-textarea': page(box('', '<textbox.textarea data-id={field.id} />')),
	'library-field-required': page(box('required={!field.value}', `${input}@if (!field.value) { <textbox.error>required</textbox.error> }`)),
	'library-field-in-child': page(
		`<Row field={field} onText={(text) => { ${SET} }} />`,
		`function Row({ field, onText }: { field: { id: string; value: string }; onText: (text: string) => void }) @{
	let opened = state(0);
	<div><textbox.root value={field.value} onChange={(text: string) => onText(text)}>${input}</textbox.root><i data-count onClick={() => opened++}>{opened}</i></div>
}
`,
	),
	'library-field-cleared': page(
		`<Row field={field} onText={(text) => { ${SET} }} />`,
		`export function Row({ field, onText }: { field: { id: string; value: string }; onText: (text: string) => void }) @{
	<div><textbox.root value={field.value} onChange={(text: string) => onText(text)}>${input}</textbox.root>@if (field.value) { <Clear onClear={() => onText('')} /> }</div>
}
function Clear({ onClear }: { onClear: () => void }) @{
	<button type="button" data-clear onClick={() => onClear()}>clear</button>
}
`,
	),
};

// A key changes the row's item, which the library's root copies into its shared() state: the row must keep the field being typed in.
export const libraryFields: FoundDefects = {
	files: Object.fromEntries(Object.entries(pages).map(([name, source]) => [`pages/${name}.tsui`, source])),
	tests({ visit }) {
		test.each(Object.keys(pages))('%s in a list keeps the caret and every letter', async (name) => {
			await visit(`/${name}`, async (page) => {
				const field = page.locator('[data-id=one]');
				const handle = (await field.elementHandle())!;
				const now = async () => [
					await field.inputValue(),
					await page.locator('output').textContent(),
					await handle.evaluate((element) => document.activeElement === element),
				];
				await field.focus();
				let typed = '';
				for (const letter of 'anna') {
					await page.keyboard.press(letter);
					typed += letter;
					await expect.poll(now).toEqual([typed, `${typed}|`, true]);
				}
				await page.keyboard.type('bella');
				await expect.poll(now).toEqual(['annabella', 'annabella|', true]);
				if (name === 'library-field-required') {
					const notes = () => page.locator('section').evaluateAll((rows) => rows.map((row) => row.textContent));
					await expect.poll(notes).toEqual(['one', 'tworequired']);
					await field.fill('');
					await expect.poll(notes).toEqual(['onerequired', 'tworequired']);
					await expect.poll(now).toEqual(['', '|', true]);
				}
				if (name === 'library-field-in-child') {
					await page.locator('[data-count]').first().click();
					await field.focus();
					await page.keyboard.press('End');
					await page.keyboard.press('c');
					await expect.poll(now).toEqual(['annabellac', 'annabellac|', true]);
					expect(await page.locator('[data-count]').first().textContent()).toBe('1');
				}
				if (name === 'library-field-cleared') {
					await expect.poll(() => page.locator('[data-clear]').count()).toBe(1);
					await page.locator('[data-clear]').click();
					await expect.poll(async () => [await field.inputValue(), await page.locator('output').textContent()]).toEqual(['', '|']);
					await expect.poll(() => page.locator('[data-clear]').count()).toBe(0);
				}
				await page.locator('button').click();
				await expect.poll(async () => [await field.inputValue(), await page.locator('[data-id=two]').inputValue()]).toEqual(['set', 'set']);
				expect(await handle.evaluate((element) => element.isConnected)).toBe(true);
			});
		});
	},
};
