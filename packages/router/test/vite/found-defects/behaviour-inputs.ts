import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import type { FoundDefects } from './shared-app.ts';

const got = (page: Page, selector: string) =>
	page
		.locator(selector)
		.evaluateAll((elements) => elements.map((el) => (el as HTMLElement).dataset.got));

// A behaviour factory's arguments reach it after resume, whether each is state, a prop, a computed or an expression over them.
export const behaviourInputs: FoundDefects = {
	files: {
		'lib/behave.ts': `export const mark = (value: unknown) => (el: HTMLElement) => {
	el.dataset.got = String(value);
};
`,
		'lib/Badge.tsrx': `import { computed } from '@markless/core';
import { mark } from './behave.ts';

export function Badge({ label, size }: { label?: string | null; size: number }) @{
	const twice = computed(() => size * 2);

	<p>
		<span data-plain attach={mark(label)}>plain</span>
		<span data-fallback attach={mark(label ?? undefined)}>fallback</span>
		<span data-computed attach={mark(twice)}>computed</span>
	</p>
}
`,
		'pages/factory-prop.tsrx': `import { Badge } from '../lib/Badge.tsrx';

export default function FactoryProp() @{
	const rows = [{ id: 1, name: 'one' }, { id: 2, name: 'two' }];

	<main>
		<Badge label="north" size={3} />
		@for (const row of rows; key row.id) {
			<Badge label={row.name} size={row.id} />
		}
	</main>
}
`,
		'pages/factory-local.tsrx': `import { computed, state } from '@markless/core';
import { mark } from '../lib/behave.ts';

export default function FactoryLocal() @{
	let size = state(4);
	const twice = computed(() => size * 2);

	<main>
		<span data-state attach={mark(size)}>state</span>
		<span data-computed attach={mark(twice)}>computed</span>
		<span data-expression attach={mark(size + 1)}>expression</span>
		<span data-list attach={mark([size, twice])}>list</span>
		<button onClick={() => (size = size + 1)}>Grow</button>
	</main>
}
`,
	},
	tests({ visit }) {
		test('a behaviour factory in the page receives state, computed and expression arguments, and follows them', async () => {
			await visit('/factory-local', async (page) => {
				await expect.poll(() => got(page, '[data-state]')).toEqual(['4']);
				await expect.poll(() => got(page, '[data-computed]')).toEqual(['8']);
				await expect.poll(() => got(page, '[data-expression]')).toEqual(['5']);
				await expect.poll(() => got(page, '[data-list]')).toEqual(['4,8']);
				await page.getByRole('button', { name: 'Grow' }).click();
				await expect.poll(() => got(page, '[data-state]')).toEqual(['5']);
				await expect.poll(() => got(page, '[data-computed]')).toEqual(['10']);
				await expect.poll(() => got(page, '[data-expression]')).toEqual(['6']);
			});
		});

		test('a behaviour factory in a component receives its props, an expression over them and its computeds', async () => {
			await visit('/factory-prop', async (page) => {
				await expect.poll(() => got(page, '[data-plain]')).toEqual(['north', 'one', 'two']);
				await expect
					.poll(() => got(page, '[data-fallback]'))
					.toEqual(['north', 'one', 'two']);
				await expect.poll(() => got(page, '[data-computed]')).toEqual(['6', '2', '4']);
			});
		});
	},
};
