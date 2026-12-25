import { expect, test } from 'vitest';
import type { RowSet } from './rows-app.ts';

const imports = `import { state } from '@markless/core';
import { Chip, Counter, Icon } from '../src/parts.tsrx';
`;

export const rowUpdates: RowSet = {
	files: {
		'pages/updated-arms.tsrx': `${imports}
export default function UpdatedArmsPage() @{
	let items = state([{ id: 'a', t: 'A' }, { id: 'b', t: 'B' }]);
	let mark = state(0);
	let openId = state('');

	<main>
		<button type="button" data-testid="bump" onClick={() => mark++}>Mark</button>
		<ul>
			@for (const item of items; key item.id) {
				<li data-testid="run">{item.t} at {mark} <Icon name={item.t} /></li>
			}
		</ul>
		<ul>
			@for (const item of items; key item.id) {
				<li>
					<button type="button" data-testid={'open-' + item.id} onClick={() => (openId = item.id)}>open</button>
					@if (openId === item.id) { <Counter label={item.t} /> } @else { <s>shut</s> }
				</li>
			}
		</ul>
	</main>
}
`,
		'pages/updated-twice.tsrx': `import { state } from '@markless/core';

function Line({ label }: { readonly label: string }) @{
	<li data-testid="line">{label}</li>
}

export default function UpdatedTwicePage() @{
	let items = state([{ id: 'a', t: 'A' }, { id: 'z', t: 'Z' }]);

	<main>
		<button type="button" data-testid="warm" onClick={() => (items = items.map((x) => (x.id === 'a' ? { ...x, t: 'warm' } : x)))}>Warm</button>
		<button type="button" data-testid="twice" onClick={() => {
			items = items.map((x) => (x.id === 'a' ? { ...x, t: 'B' } : x));
			items = items.map((x) => (x.id === 'a' ? { ...x, t: 'C' } : x));
		}}>Twice</button>
		<button type="button" data-testid="back" onClick={() => {
			items = items.map((x) => (x.id === 'a' ? { ...x, t: 'D' } : x));
			items = items.map((x) => (x.id === 'a' ? { ...x, t: 'C' } : x));
		}}>Back</button>
		<button type="button" data-testid="gone" onClick={() => {
			items = items.map((x) => (x.id === 'z' ? { ...x, t: 'Y' } : x));
			items = items.filter((x) => x.id !== 'z');
		}}>Gone</button>
		<button type="button" data-testid="new" onClick={() => {
			items = [...items, { id: 'n', t: 'N' }];
			items = items.map((x) => (x.id === 'n' ? { ...x, t: 'M' } : x));
		}}>New</button>
		<button type="button" data-testid="reverse" onClick={() => (items = [...items].reverse())}>Reverse</button>
		<ul>
			@for (const item of items; key item.id) { <Line label={item.t} /> }
		</ul>
	</main>
}
`,
		'pages/updated-index.tsrx': `${imports}
export default function UpdatedIndexPage() @{
	let items = state([{ id: 'a', t: 'A' }, { id: 'b', t: 'B' }, { id: 'c', t: 'C' }]);

	<main>
		<button type="button" data-testid="drop" onClick={() => (items = items.slice(1))}>Drop</button>
		<ul>
			@for (const item of items; index i; key item.id) {
				<li><Icon name={item.t} /><Counter label={item.t} /><span data-testid="at">{i + 1}</span></li>
			}
		</ul>
	</main>
}
`,
		'pages/updated-outer-item.tsrx': `${imports}
export default function UpdatedOuterItemPage() @{
	let lists = state([{ id: 'l', title: 'Outer', items: [{ id: 'one', t: 'One' }] }]);

	<main>
		<button type="button" data-testid="add" onClick={() => (lists = lists.map((x) => ({ ...x, items: [...x.items, { id: 'two', t: 'Two' }] })))}>Add</button>
		@for (const list of lists; key list.id) {
			<ol>@for (const item of list.items; key item.id) { <li><Icon name={item.t} /><Chip name={list.title} /></li> }</ol>
		}
	</main>
}
`,
	},
	tests({ browserName, mode, visit }) {
		if (browserName !== 'chromium' || mode !== 'build') return;

		test('a list with text beside a component leaves another list drawing its arm', async () => {
			await visit('/updated-arms', async (page) => {
				await page.getByTestId('bump').click();
				await expect.poll(() => page.getByTestId('run').first().textContent()).toMatch(/A at 1/);
				await page.getByTestId('open-a').click();
				await expect.poll(() => page.getByTestId('count').allTextContents()).toEqual(['A 0']);
			});
		});

		test('two writes to a row in one handler show the last', async () => {
			await visit('/updated-twice', async (page) => {
				const lines = () => page.getByTestId('line').allTextContents();
				await page.getByTestId('warm').click();
				await expect.poll(lines).toEqual(['warm', 'Z']);
				await page.getByTestId('twice').click();
				await expect.poll(lines).toEqual(['C', 'Z']);
				await page.getByTestId('reverse').click();
				await expect.poll(lines).toEqual(['Z', 'C']);
				await page.getByTestId('back').click();
				await page.getByTestId('gone').click();
				await expect.poll(lines).toEqual(['C']);
				await page.getByTestId('new').click();
				await expect.poll(lines).toEqual(['C', 'M']);
				await page.getByTestId('reverse').click();
				await expect.poll(lines).toEqual(['M', 'C']);
			});
		});

		test('rows count again after the first leaves', async () => {
			await visit('/updated-index', async (page) => {
				await page.getByTestId('drop').click();
				await expect.poll(() => page.getByTestId('at').allTextContents()).toEqual(['1', '2']);
			});
		});

		test('an inner row added in the browser reads the outer item', async () => {
			await visit('/updated-outer-item', async (page) => {
				await page.getByTestId('add').click();
				await expect.poll(() => page.getByTestId('tag').allTextContents()).toEqual(['Outer', 'Outer']);
			});
		});
	},
};
