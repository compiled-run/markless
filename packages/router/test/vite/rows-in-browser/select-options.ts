import { expect, test } from 'vitest';
import type { Page } from '@playwright/test';
import { pollIn, type RowSet } from './rows-app.ts';

const blockPage = `import { state } from '@markless/core';

export default function SelectBlock() @{
	let size = state('m');
	let isOpen = state(false);
	const colors = state(['red', 'blue']);
	let color = state('blue');

	<main>
		<button type="button" data-testid="open" onClick={() => (isOpen = !isOpen)}>Open</button>
		@if (isOpen) {
			<p>
				<select data-testid="size" value={size} onChange={(event) => (size = event.currentTarget.value)}>
					<option value="s">Small</option>
					<option value="m">Medium</option>
					<option>Large & wide</option>
				</select>
				<select data-testid="color" value={color} onChange={(event) => (color = event.currentTarget.value)}>
					@for (const name of colors; key name) {
						<option value={name}>{name}</option>
					}
				</select>
			</p>
		}
		<output data-testid="chosen">{size} {color}</output>
	</main>
}
`;

const rowsPage = `import { state } from '@markless/core';

export default function SelectRows() @{
	let tasks = state([{ id: 1, kind: 'b' }]);

	<main>
		<button type="button" data-testid="add" onClick={() => tasks.push({ id: tasks.length + 1, kind: 'c' })}>Add</button>
		@for (const task of tasks; key task.id) {
			<select data-testid="kind" value={task.kind} onChange={(event) => (task.kind = event.currentTarget.value)}>
				@for (const kind of ['a', 'b', 'c']; key kind) {
					<option value={kind}>{kind}</option>
				}
			</select>
		}
	</main>
}
`;

const latePage = `import { state } from '@markless/core';

export default function SelectLate() @{
	let city = state('Oslo');
	const cities = state<string[]>([]);

	<main>
		<button type="button" data-testid="add" onClick={() => cities.push(['Bergen', 'Oslo', 'Voss'][cities.length])}>Add</button>
		<button type="button" data-testid="set" onClick={() => (city = 'Voss')}>Voss</button>
		<select data-testid="city" value={city} onChange={(event) => (city = event.currentTarget.value)}>
			<option value="">None</option>
			@for (const name of cities; key name) {
				<option>{name}</option>
			}
		</select>
		<output data-testid="chosen">{city}</output>
	</main>
}
`;

const chosen = (page: Page, id: string) =>
	page.getByTestId(id).evaluateAll((all) => (all as HTMLSelectElement[]).map((select) => select.value));

// The browser ignores a select's `value` in markup, so an option it draws has to say itself that the state names it.
export const selectOptions: RowSet = {
	files: {
		'pages/select-block.tsui': blockPage,
		'pages/select-rows.tsui': rowsPage,
		'pages/select-late.tsui': latePage,
	},
	tests({ mode, visit }) {
		const poll = pollIn(mode);

		test('a select an @if opens shows the option its state names, each time', async () => {
			await visit('/select-block', async (page) => {
				await page.getByTestId('open').click();
				await poll(() => chosen(page, 'size')).toEqual(['m']);
				expect(await chosen(page, 'color')).toEqual(['blue']);
				await page.getByTestId('size').selectOption('Large & wide');
				await page.getByTestId('color').selectOption('red');
				await poll(() => page.getByTestId('chosen').textContent()).toBe('Large & wide red');
				await page.getByTestId('open').click();
				await poll(() => page.getByTestId('size').count()).toBe(0);
				await page.getByTestId('open').click();
				await poll(() => chosen(page, 'size')).toEqual(['Large & wide']);
				expect(await chosen(page, 'color')).toEqual(['red']);
			});
		});

		test('a select in a list row shows its own row, served or added', async () => {
			await visit('/select-rows', async (page) => {
				expect(await chosen(page, 'kind')).toEqual(['b']);
				await page.getByTestId('add').click();
				await poll(() => chosen(page, 'kind')).toEqual(['b', 'c']);
				await page.getByTestId('kind').first().selectOption('a');
				await page.getByTestId('add').click();
				await poll(() => chosen(page, 'kind')).toEqual(['a', 'c', 'c']);
			});
		});

		test('an option that arrives later is chosen when the state already names it, and no other choice moves', async () => {
			await visit('/select-late', async (page) => {
				await page.getByTestId('add').click();
				await page.getByTestId('add').click();
				await poll(() => chosen(page, 'city')).toEqual(['Oslo']);
				await page.getByTestId('city').selectOption('Bergen');
				await poll(() => page.getByTestId('chosen').textContent()).toBe('Bergen');
				await page.getByTestId('add').click();
				await poll(() => page.getByTestId('city').locator('option').count()).toBe(4);
				expect(await chosen(page, 'city')).toEqual(['Bergen']);
				await page.getByTestId('set').click();
				await poll(() => chosen(page, 'city')).toEqual(['Voss']);
			});
		});
	},
};
