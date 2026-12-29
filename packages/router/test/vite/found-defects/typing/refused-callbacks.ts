import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

const page = `import { computed, state } from '@markless/core';
import { checkbox, textbox } from '@markless/ui';
function Field({ value, onText }: { value: string; onText: (next: string) => void }) @{
	<input data-id="own" value={value} onInput={(event) => onText(event.currentTarget.value)} />
}
export default function Page() @{
	let on = state(false);
	let short = state('');
	let digits = state('');
	let low = state('');
	let own = state('');
	let raw = state('');
	let kept = state('');
	const big = computed(() => low.toUpperCase());
	const clean = computed(() => ({ text: raw.replace(/[^0-9]/g, ''), typed: raw.length }));
	const keep = (value: string) => { kept = value; };
	<main>
		<checkbox.root checked={on} onChange={() => { on = false; }}><checkbox.trigger data-id="box">agree</checkbox.trigger></checkbox.root>
		<textbox.root value={short} onChange={(next: string) => { short = next.slice(0, 3); }}><textbox.input data-id="short" /></textbox.root>
		<textbox.root value={digits} onChange={(next: string) => { digits = next.replace(/[^0-9]/g, ''); }}><textbox.input data-id="digits" /></textbox.root>
		<textbox.root value={big} onChange={(next: string) => { low = next.toLowerCase().slice(0, 3); }}><textbox.input data-id="big" /></textbox.root>
		<textbox.root value={clean.text} onChange={(next: string) => { raw = next; }}><textbox.input data-id="clean" /></textbox.root>
		<textbox.root value={kept} onChange={(next: string) => { keep(next.slice(0, 3)); }}><textbox.input data-id="kept" /></textbox.root>
		<Field value={own} onText={(next) => { own = next.slice(0, 3); }} />
		<output>{[on, short, digits, low, own].join(' ')}</output>
	</main>
}
`;

// The component has changed its own copy by the time the page refuses: it must show the page's state again, every time.
export const refusedCallbacks: FoundDefects = {
	files: { 'pages/refused-callbacks.tsui': page },
	tests({ visit }) {
		test('a component whose callback refuses or limits the change shows the state again', async () => {
			await visit('/refused-callbacks', async (page) => {
				const at = (id: string) => page.locator(`[data-id=${id}]`);
				const shown = async () => [
					await at('box').getAttribute('aria-checked'),
					...(await Promise.all(['short', 'digits', 'big', 'own', 'clean', 'kept'].map((id) => at(id).inputValue()))),
					await page.locator('output').textContent(),
				];
				for (let turn = 0; turn < 2; turn++) {
					await at('box').click();
					for (const id of ['short', 'big', 'own', 'kept']) {
						await at(id).focus();
						await page.keyboard.press('End');
						await page.keyboard.type('abcde');
					}
					for (const id of ['digits', 'clean']) {
						await at(id).focus();
						await page.keyboard.press('End');
						await page.keyboard.type(turn === 0 ? '1x2' : 'yz');
					}
					await expect.poll(shown).toEqual(['false', 'abc', '12', 'ABC', 'abc', '12', 'abc', 'false abc 12 abc abc']);
				}
			});
		});
	},
};
