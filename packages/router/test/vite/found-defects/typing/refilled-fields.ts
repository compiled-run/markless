import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

const page = (body: string) => `import { computed, state } from '@markless/core';
import { textbox } from '@markless/ui';
export default function Page() @{
	${body}
}
`;
const pages: Readonly<Record<string, string>> = {
	'refilled-late': page(`let text = state(''); let pick = state('a'); let own = state('a');
	const tell = () => { document.title += 'pick'; };
	const words = computed(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); return ['a', 'b']; });
	<main>
		<input id="text" value={text} onInput={(event) => { text = event.currentTarget.value; }} />
		@try {
			<section>
				<select id="pick" value={pick} onChange={(event) => { pick = event.currentTarget.value; tell(); }}>@for (const word of words; key word) { <option value={word}>{word}</option> }</select>
				<select id="own" value={own} onChange={(event) => { own = event.currentTarget.value; }}>@for (const word of words; key word) { <option value={word}>{word}</option> }</select>
			</section>
		} @pending { <p>wait</p> }
		<output>{[text, pick, own].join('|')}</output>
	</main>`),
	'refilled-kept': page(`let name = state(''); let on = state(false); let hue = state('red'); let pick = state('a'); let note = state(''); let label = state(''); let runs = state(0);
	<main>
		<input id="name" value={name} onInput={(event) => { name = event.currentTarget.value.toUpperCase(); runs++; }} />
		<input id="on" type="checkbox" checked={on} onChange={(event) => { on = event.currentTarget.checked; runs++; }} />
		<input id="red" type="radio" name="hue" value="red" checked={hue === 'red'} onChange={(event) => { hue = event.currentTarget.value; runs++; }} />
		<input id="blue" type="radio" name="hue" value="blue" checked={hue === 'blue'} onChange={(event) => { hue = event.currentTarget.value; runs++; }} />
		<select id="pick" value={pick} onChange={(event) => { pick = event.currentTarget.value; runs++; }}><option value="a">a</option><option value="b">b</option></select>
		<textarea id="note" value={note} onInput={(event) => { note = event.currentTarget.value; runs++; }} />
		<textbox.root value={label} onChange={(text) => { label = text; }}><textbox.label>label</textbox.label><textbox.input id="label" /></textbox.root>
		<button type="button" disabled={name === ''}>send</button>
		<output>{[name, on, hue, pick, note, label].join('|')}</output><b>{runs}</b>
	</main>`),
	'refilled-undone': page(`let pick = state('a'); let on = state(false); let press = state(false); let inner = state('a'); let text = state('');
	let rows = state([{ id: 1, on: false }, { id: 2, on: false }]);
	const tell = (what: string) => { document.title += what; };
	<main>
		<select id="pick" value={pick} onChange={(event) => { pick = event.currentTarget.value; tell('pick'); }}><option value="a">a</option><option value="b">b</option></select>
		<input id="on" type="checkbox" checked={on} onChange={(event) => { on = event.currentTarget.checked; tell('on'); }} />
		<input id="press" type="checkbox" checked={press} onClick={() => { press = !press; }} />
		<div onChange={() => tell('group')}><select id="inner" value={inner} onChange={(event) => { inner = event.currentTarget.value; }}><option value="a">a</option><option value="b">b</option></select></div>
		@for (const row of rows; key row.id) { <input class="row" type="checkbox" checked={row.on} onChange={(event) => { row.on = event.currentTarget.checked; tell('row'); }} /> }
		<input id="text" value={text} onInput={(event) => { text = event.currentTarget.value; tell('text'); }} />
		<output>{[pick, on, press, inner, rows.some((row) => row.on), text].join('|')}</output>
	</main>`),
	'refilled-sort': page(`<main><select id="sort" onChange={(event) => { location.href = '/refilled-kept?by=' + event.currentTarget.value; }}><option value="new">new</option><option value="old">old</option></select></main>`),
};

const shown = (page: Page) =>
	page.evaluate(() =>
		[...document.querySelectorAll<HTMLInputElement>('input,select,textarea')]
			.filter((field) => field.type !== 'radio' || field.checked)
			.map((field) => (field.type === 'checkbox' ? field.checked : field.value)),
	);
const output = (page: Page) => page.locator('output').textContent();
const leaveAndReturn = async (page: Page) => {
	await page.goto('/refilled-sort');
	await page.goBack();
};

// Going back loads these pages again, and each engine then puts the visitor's edits back without an event.
export const refilledFields: FoundDefects = {
	files: Object.fromEntries(Object.entries(pages).map(([name, source]) => [`pages/${name}.tsui`, source])),
	tests({ visit }) {
		test('what was typed and chosen is kept, and the state follows', async () => {
			await visit('/refilled-kept', async (page) => {
				await page.fill('#name', 'joe');
				await page.click('#on');
				await page.click('#blue');
				await page.selectOption('#pick', 'b');
				await page.fill('#note', 'hi');
				await page.fill('#label', 'tag');
				await expect.poll(() => output(page)).toBe('JOE|true|blue|b|hi|tag');
				await leaveAndReturn(page);
				await expect.poll(() => output(page)).toBe('JOE|true|blue|b|hi|tag');
				expect(await shown(page)).toEqual(['JOE', true, 'blue', 'b', 'hi', 'tag']);
				expect(await page.locator('button').isEnabled()).toBe(true);
				expect(await page.locator('b').textContent()).toBe('5');
			});
		});
		test('a page left untouched runs no handler', async () => {
			await visit('/refilled-kept', async (page) => {
				await leaveAndReturn(page);
				await page.waitForLoadState('networkidle');
				expect([await output(page), await page.locator('b').textContent()]).toEqual(['|false|red|a||', '0']);
			});
		});
		test('a choice whose handler does more goes back to what was served, typed text stays', async () => {
			await visit('/refilled-undone', async (page) => {
				await page.selectOption('#pick', 'b');
				await page.click('#on');
				await page.click('#press');
				await page.selectOption('#inner', 'b');
				await page.locator('.row').last().click();
				await page.fill('#text', 'hey');
				await expect.poll(() => output(page)).toBe('b|true|true|b|true|hey');
				await leaveAndReturn(page);
				await expect.poll(() => output(page)).toBe('a|false|false|a|false|hey');
				expect(await shown(page)).toEqual(['a', false, false, 'a', false, false, 'hey']);
				expect(await page.title()).toBe('text');
			});
		});
		test('a choice in a block streamed in later is treated the same', async () => {
			await visit('/refilled-late', async (page) => {
				await page.fill('#text', 'hey');
				await page.selectOption('#pick', 'b');
				await page.selectOption('#own', 'b');
				await expect.poll(() => output(page)).toBe('hey|b|b');
				await leaveAndReturn(page);
				await expect.poll(() => output(page)).toMatch(/^hey\|a\|/);
				await page.waitForLoadState('networkidle');
				const [text, pick, own] = await shown(page);
				expect(await output(page)).toBe([text, pick, own].join('|'));
				expect(await page.title()).toBe('');
			});
		});
		test('going back to a menu that opens a page stays there', async () => {
			await visit('/refilled-sort', async (page) => {
				await page.selectOption('#sort', 'old');
				await page.waitForURL('**/refilled-kept?by=old');
				await page.goBack();
				await page.waitForLoadState('networkidle');
				await expect.poll(() => shown(page)).toEqual(['new']);
				expect(new URL(page.url()).pathname).toBe('/refilled-sort');
			});
		});
	},
};
