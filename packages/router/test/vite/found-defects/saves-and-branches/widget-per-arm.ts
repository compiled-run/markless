import { expect, test } from 'vitest';
import type { FoundDefects } from '../shared-app.ts';

// A component with shared() state inside an @if keeps its own state when its owner also takes a changing prop.
export const widgetPerArm: FoundDefects = {
	files: {
		'pages/tallies.tsrx': `import { shared, state } from '@markless/core';
import type { Children } from '@markless/core';

const tally = shared(
	() => {
		const own = state({ count: 0 });

		return {
			...own,
			more() {
				own.count = own.count + 1;
			},
		};
	},
	{ scope: 'subtree' },
);

function TallyRoot({ children }: { readonly children?: Children }) @{
	const own = tally();

	<div data-count={own.count}>{children}</div>
}

function TallyButton() @{
	const own = tally();

	<button type="button" data-tally onClick={() => own.more()}>{own.count}</button>
}

function Counter() @{
	<TallyRoot><TallyButton /></TallyRoot>
}

function Panel({ name, note }: { readonly name: string; readonly note: string }) @{
	let open = state(false);

	<section data-panel={name}>
		<button type="button" data-open onClick={() => (open = !open)}>{note}</button>
		@if (open) {
			<Counter />
		}
	</section>
}

export default function Tallies() @{
	let note = state('open');

	<main>
		<button type="button" data-note onClick={() => (note = note + '!')}>Note</button>
		<Panel name="left" note={note} />
		<Panel name="right" note={note} />
	</main>
}
`,
	},
	tests({ visit }) {
		test('two components with shared() state in @if arms count apart when their owner also takes a changing prop', async () => {
			await visit('/tallies', async (page) => {
				const panel = (name: string) => page.locator(`[data-panel="${name}"]`);
				const counts = () => page.locator('[data-tally]').allTextContents();
				await panel('left').locator('[data-open]').click();
				await panel('right').locator('[data-open]').click();
				await expect.poll(counts).toEqual(['0', '0']);
				await panel('left').locator('[data-tally]').click();
				await panel('left').locator('[data-tally]').click();
				await panel('right').locator('[data-tally]').click();
				await expect.poll(counts).toEqual(['2', '1']);
				await page.locator('[data-note]').click();
				await expect
					.poll(() => panel('left').locator('[data-open]').textContent())
					.toBe('open!');
				expect(await counts()).toEqual(['2', '1']);
				await panel('left').locator('[data-open]').click();
				await panel('left').locator('[data-open]').click();
				await expect.poll(counts).toEqual(['0', '1']);
				await panel('left').locator('[data-tally]').click();
				await expect.poll(counts).toEqual(['1', '1']);
			});
		});
	},
};
