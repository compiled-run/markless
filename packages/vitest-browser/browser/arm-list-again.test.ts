import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../src/index.ts';
import Alone from './arm-list-again/alone.tsui';
import Deep from './arm-list-again/deep.tsui';
import Flat from './arm-list-again/flat.tsui';
import Inner from './arm-list-again/inner.tsui';
import Nested from './arm-list-again/nested.tsui';
import Text from './arm-list-again/text.tsui';

afterEach(() => cleanup());

const draws = {
	'CSR flat': () => render(Flat),
	'CSR nested': () => render(Nested),
	'CSR text': () => render(Text),
	'CSR inner': () => render(Inner),
	'CSR alone': () => render(Alone),
	'CSR deep': () => render(Deep),
	'SSR deep': () => renderSSR(Deep),
	'SSR flat': () => renderSSR(Flat),
	'SSR nested': () => renderSSR(Nested),
	'SSR text': () => renderSSR(Text),
	'SSR inner': () => renderSSR(Inner),
	'SSR alone': () => renderSSR(Alone),
};

for (const [name, draw] of Object.entries(draws))
	for (const isChanged of [false, true])
		test(`${name}: a list in an @if follows its data after the @if hid and showed it${isChanged ? ' with other rows' : ''}`, async () => {
			const { container } = await draw();
			const shown = () => [...container.querySelectorAll('li')].map((row) => row.textContent).join('');
			const press = (word: string) => [...container.querySelectorAll('button')].find((each) => each.textContent === word)!.click();
			let rows = 'ab';
			const flip = () => {
				rows = rows === 'ab' ? 'c' : 'ab';
				press('rows');
			};
			for (let round = 0; round < 3; round++) {
				press('phase');
				await expect.poll(shown, `hidden, round ${round}`).toBe('');
				if (isChanged) flip();
				press('phase');
				await expect.poll(shown, `shown again, round ${round}`).toBe(rows);
				flip();
				await expect.poll(shown, `first change, round ${round}`).toBe(rows);
				flip();
				await expect.poll(shown, `second change, round ${round}`).toBe(rows);
			}
		});
