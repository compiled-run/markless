import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

const page = `import { state } from '@markless/core';
export default function Page() @{
	let on = state(false);
	let size = state('m');
	let picked = state('a');
	let kept = state('c');
	let rows = state([{ id: 'one', done: false }, { id: 'two', done: false }]);
	<main>
		<input data-id="box" type="checkbox" checked={on} onChange={() => { on = false; }} />
		<select data-id="size" value={size} onChange={(event) => { size = event.currentTarget.value === 'l' ? 'm' : event.currentTarget.value; }}>
			<option value="s">s</option><option value="m">m</option><option value="l">l</option>
		</select>
		<input data-id="a" type="radio" name="picked" checked={picked === 'a'} onChange={() => { picked = 'a'; }} />
		<input data-id="b" type="radio" name="picked" checked={picked === 'b'} onChange={() => { picked = 'a'; }} />
		<input data-id="c" type="radio" name="kept" checked={kept === 'c'} onChange={() => { kept = 'c'; }} />
		<input data-id="d" type="radio" name="kept" checked={kept === 'd'} onChange={() => { kept = 'd'; }} />
		<input data-id="e" type="radio" name="kept" checked={kept === 'e'} onChange={() => { kept = kept === 'd' ? 'd' : 'c'; }} />
		@for (const row of rows; key row.id) {
			<input data-id={row.id} type="checkbox" checked={row.done} onChange={(event) => { row.done = event.currentTarget.checked && row.id === 'two'; }} />
		}
		<output>{[on, size, picked, ...rows.map((row) => row.done)].join(' ')}</output>
	</main>
}
`;

// The state stays as it was, so nothing paints the field: it must go back by itself, every time.
export const refusedChoices: FoundDefects = {
	files: { 'pages/refused-choices.tsui': page },
	tests({ visit }) {
		test('a box, a choice and a radio button its handler refuses go back', async () => {
			await visit('/refused-choices', async (page) => {
				const at = (id: string) => page.locator(`[data-id=${id}]`);
				const shown = async () => [
					await at('box').isChecked(),
					await at('size').inputValue(),
					await at('a').isChecked(),
					await at('b').isChecked(),
					await at('one').isChecked(),
					await at('two').isChecked(),
					await page.locator('output').textContent(),
				];
				for (let turn = 0; turn < 2; turn++) {
					await at('box').click();
					await at('size').selectOption('l');
					await at('b').click();
					await at('one').click();
					await expect.poll(shown).toEqual([false, 'm', true, false, false, false, 'false m a false false']);
				}
				await at('size').selectOption('s');
				await at('two').click();
				await expect.poll(shown).toEqual([false, 's', true, false, false, true, 'false s a false true']);
			});
		});
		test('a refused radio button gives the mark back to the last one chosen, not to the first', async () => {
			await visit('/refused-choices', async (page) => {
				const chosen = () => page.locator('[name=kept]:checked').evaluateAll((inputs) => inputs.map((input) => (input as HTMLElement).dataset.id));
				await page.click('[data-id=d]');
				await expect.poll(chosen).toEqual(['d']);
				await page.click('[data-id=e]');
				await expect.poll(chosen).toEqual(['d']);
			});
		});
	},
};
