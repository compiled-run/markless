import { expect, test } from 'vitest';
import type { FoundDefects } from './shared-app.ts';

const files: Readonly<Record<string, string>> = {
	'pages/modals/index.tsrx': `import { state } from '@markless/core';
import { modal } from '@markless/ui';

export default function Page() @{
	let shown = state(true);

	<main>
		<button type="button" data-testid="toggle" onClick={() => (shown = !shown)}>Toggle</button>
		@if (shown) {
			<modal.root data-testid="root">
				<modal.trigger data-testid="trigger">Delete</modal.trigger>
				<modal.content>
					<modal.title>Delete?</modal.title>
				</modal.content>
			</modal.root>
		}
	</main>
}
`,
	'pages/modals/later.tsrx': `import { state } from '@markless/core';
import { modal as dialog } from '@markless/ui';

export default function Later() @{
	let note = state('');

	<section>
		@if (note !== '') {
			<dialog.root data-testid="root">
				<p>{note}</p>
				<dialog.trigger data-testid="trigger">Discard note</dialog.trigger>
				<dialog.backdrop data-testid="backdrop">
					<dialog.content>
						<dialog.title>Discard?</dialog.title>
						<dialog.close data-testid="close">Keep</dialog.close>
					</dialog.content>
				</dialog.backdrop>
			</dialog.root>
		} @else {
			<em data-testid="empty">No note</em>
		}
		<button type="button" data-testid="write" onClick={() => (note = 'groceries')}>Write</button>
		<button type="button" data-testid="clear" onClick={() => (note = '')}>Clear</button>
	</section>
}
`,
	'pages/modals/pair.tsrx': `import { state } from '@markless/core';
import { modal } from '@markless/ui';

export default function Pair() @{
	let armed = state(false);
	let changes = state(0);

	<article>
		<modal.root data-testid="served-root">
			<modal.trigger data-testid="served-trigger">Settings</modal.trigger>
			<modal.content>
				<modal.title>Settings</modal.title>
			</modal.content>
		</modal.root>
		<output data-testid="changes">{changes}</output>
		<button type="button" data-testid="arm" onClick={() => (armed = !armed)}>Arm</button>
		@if (armed) {
			<modal.root data-testid="armed-root" onChange={() => (changes = changes + 1)}>
				<modal.content>
					<modal.title>Armed</modal.title>
					<modal.close data-testid="armed-close">Done</modal.close>
				</modal.content>
				<modal.trigger data-testid="armed-trigger">Open armed</modal.trigger>
			</modal.root>
		}
	</article>
}
`,
	'pages/modals/nested.tsrx': `import { state } from '@markless/core';
import { modal } from '@markless/ui';

function Confirm({ label }: { readonly label: string }) @{
	let asking = state(false);

	<div>
		<button type="button" data-testid="ask" onClick={() => (asking = !asking)}>{label}</button>
		@if (asking) {
			<modal.root data-testid="nested-root">
				<modal.trigger data-testid="nested-trigger">Really?</modal.trigger>
				<modal.backdrop data-testid="nested-backdrop">
					<modal.content>
						<modal.title>Sure?</modal.title>
						<modal.close data-testid="nested-close">No</modal.close>
					</modal.content>
				</modal.backdrop>
			</modal.root>
		}
	</div>
}

export default function Nested() @{
	<main>
		<h1>Archive</h1>
		<Confirm label="Archive" />
	</main>
}
`,
	'pages/modals/drawer.tsrx': `import { state } from '@markless/core';
import { collapsible, modal } from '@markless/ui';

function SheetBody() @{
	<collapsible.root>
		<collapsible.trigger data-testid="details">Details</collapsible.trigger>
		<collapsible.content data-testid="facts">Facts</collapsible.content>
	</collapsible.root>
}

function Row({ person }: { readonly person: { readonly name: string } }) @{
	let isOpen = state(false);

	<modal.root open={isOpen} onChange={(open: boolean) => (isOpen = open)}>
		<modal.trigger data-testid="row">{person.name}</modal.trigger>
		<modal.backdrop>
			<modal.content>
				<modal.title>{person.name}</modal.title>
				@if (isOpen) {
					<SheetBody />
				}
			</modal.content>
		</modal.backdrop>
	</modal.root>
}

export default function Drawer() @{
	const people = [{ name: 'Aang' }, { name: 'Katara' }];

	<ul>
		@for (const person of people; key person.name) {
			<li>
				<Row person={person} />
			</li>
		}
	</ul>
}
`,
};

// A @markless/ui modal inside an @if arm builds, and works again each time the arm shows it.
export const modalInIfArm: FoundDefects = {
	files,
	tests({ visit }) {
		test('an @if arm can hold a modal, and the modal opens after the arm shows it again', async () => {
			await visit('/modals', async (page) => {
				const trigger = page.getByTestId('trigger');
				await trigger.click();
				await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
				await page.getByTestId('toggle').click();
				await expect.poll(() => page.getByTestId('root').count()).toBe(0);
				await page.getByTestId('toggle').click();
				await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false');
				await trigger.click();
				await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true');
				await expect
					.poll(() => page.getByTestId('root').getAttribute('ui-open'))
					.not.toBeNull();
			});
		});

		test('a modal an @if first shows in the browser opens and closes, and again after a re-show', async () => {
			await visit('/modals/later', async (page) => {
				await expect.poll(() => page.getByTestId('root').count()).toBe(0);
				for (let round = 0; round < 2; round++) {
					await page.getByTestId('write').click();
					await expect.poll(() => page.getByTestId('empty').count()).toBe(0);
					await expect.poll(() => page.getByTestId('backdrop').isHidden()).toBe(true);
					await page.getByTestId('trigger').click();
					await expect.poll(() => page.getByTestId('backdrop').isVisible()).toBe(true);
					await page.getByTestId('close').click();
					await expect.poll(() => page.getByTestId('backdrop').isHidden()).toBe(true);
					await page.getByTestId('clear').click();
					await expect.poll(() => page.getByTestId('root').count()).toBe(0);
					await expect.poll(() => page.getByTestId('empty').count()).toBe(1);
				}
			});
		});

		test('a modal an @if shows beside a served modal is its own instance and reports its changes', async () => {
			await visit('/modals/pair', async (page) => {
				const served = page.getByTestId('served-trigger');
				for (let round = 0; round < 2; round++) {
					await page.getByTestId('arm').click();
					const armed = page.getByTestId('armed-trigger');
					await expect.poll(() => armed.getAttribute('aria-expanded')).toBe('false');
					await armed.click();
					await expect.poll(() => armed.getAttribute('aria-expanded')).toBe('true');
					expect(await served.getAttribute('aria-expanded')).toBe('false');
					await page.getByTestId('armed-close').click();
					await expect.poll(() => armed.getAttribute('aria-expanded')).toBe('false');
					await expect
						.poll(() => page.getByTestId('changes').textContent())
						.toBe(String(2 * (round + 1)));
					await page.getByTestId('arm').click();
					await expect.poll(() => page.getByTestId('armed-root').count()).toBe(0);
				}
				await served.click();
				await expect.poll(() => served.getAttribute('aria-expanded')).toBe('true');
			});
		});

		test('a modal in an @if a component of the page holds opens each time the @if shows it', async () => {
			await visit('/modals/nested', async (page) => {
				for (let round = 0; round < 2; round++) {
					await page.getByTestId('ask').click();
					await expect
						.poll(() => page.getByTestId('nested-backdrop').isHidden())
						.toBe(true);
					await page.getByTestId('nested-trigger').click();
					await expect
						.poll(() => page.getByTestId('nested-backdrop').isVisible())
						.toBe(true);
					await page.getByTestId('nested-close').click();
					await expect
						.poll(() => page.getByTestId('nested-backdrop').isHidden())
						.toBe(true);
					await page.getByTestId('ask').click();
					await expect.poll(() => page.getByTestId('nested-root').count()).toBe(0);
				}
			});
		});

		test('a collapsible in a drawer body an @if builds on open answers its trigger', async () => {
			await visit('/modals/drawer', async (page) => {
				await page.getByTestId('row').first().click();
				const details = page.getByTestId('details');
				await expect.poll(() => details.count()).toBe(1);
				await details.click();
				await expect.poll(() => details.getAttribute('aria-expanded')).toBe('true');
				await expect.poll(() => page.getByTestId('facts').isVisible()).toBe(true);
			});
		});
	},
};
