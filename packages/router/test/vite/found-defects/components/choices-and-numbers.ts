import type { Page } from '@playwright/test';
import { expect, test } from 'vitest';
import type { FoundDefects, SharedApp } from '../shared-app.ts';

const choicePage = (wrapped: boolean, forwarded: boolean) => `import type { Children } from '@markless/core';
import { computed, state } from '@markless/core';
import { select } from '@markless/ui';

type Choice = { readonly value: string; readonly label: string };

function Frame({ children }: { readonly children?: Children }) @{
	let wide = state(true);

	<div data-wide={wide}>
		<button type="button" onClick={() => (wide = !wide)}>Width</button>
		{children}
	</div>
}

function ChoiceSelect({
	choices,
	chosen,
	onChoose,
}: {
	readonly choices: readonly Choice[];
	readonly chosen: string;
	readonly onChoose: (value: string) => void;
}) @{
	const shown = computed(() => choices.find((choice) => choice.value === chosen)?.label ?? 'Choose');

	<select.root name="fruit" value={chosen} onChange={${forwarded ? 'onChoose' : '(next: string) => onChoose(next)'}}>
		<select.label>Fruit</select.label>
		<select.trigger data-testid="trigger">{shown}</select.trigger>
		<select.field />
		<select.content>
			@for (const choice of choices; key choice.value) {
				<select.item value={choice.value} data-testid={choice.value}>
					<select.itemlabel>{choice.label}</select.itemlabel>
				</select.item>
			}
		</select.content>
	</select.root>
}

export default function Choosing() @{
	let fruit = state('banana');
	const choices = [
		{ value: 'apple', label: 'Apple' },
		{ value: 'banana', label: 'Banana' },
		{ value: 'cherry', label: 'Cherry' },
	];

	${wrapped ? '<Frame>' : '<div>'}
		<ChoiceSelect choices={choices} chosen={fruit} onChoose={(next: string) => (fruit = next)} />
		<output data-testid="fruit">{fruit}</output>
	${wrapped ? '</Frame>' : '</div>'}
}
`;

const files: Record<string, string> = {
	'pages/numbered.tsui': `import { computed, state } from '@markless/core';
import { pagination } from '@markless/ui';

export default function Numbered() @{
	let page = state(1);
	const places = computed(() => {
		const first = Math.min(Math.max(1, page - 1), 8);
		return [0, 1, 2].map((slot) => ({ slot, value: first + slot }));
	});

	<main>
		<pagination.root count={10} page={page} onChange={(next: number) => (page = next)}>
			<ul>
				@for (const place of places; key place.slot) {
					<li>
						<pagination.item value={place.value}>
							<pagination.itemtrigger data-testid="number">{place.value}</pagination.itemtrigger>
						</pagination.item>
					</li>
				}
			</ul>
			<pagination.forwardtrigger data-testid="forward">Next</pagination.forwardtrigger>
		</pagination.root>
		<output data-testid="page">{page}</output>
	</main>
}
`,
	'pages/choice-wrapped.tsui': choicePage(true, false),
	'pages/choice-forwarded.tsui': choicePage(false, true),
	'pages/two-modals.tsui': `import { element, state } from '@markless/core';
import { modal } from '@markless/ui';

function Panel({ name }: { readonly name: string }) @{
	let isOpen = state(false);
	const heading = element<HTMLSpanElement>();

	<section>
		<button
			type="button"
			data-testid={\`open-\${name}\`}
			onClick={() => {
				isOpen = true;
				heading.dataset.opened = name;
			}}
		>Open {name}</button>
		<modal.root open={isOpen} onChange={(next: boolean) => (isOpen = next)}>
			<modal.content data-testid={\`content-\${name}\`}>
				<modal.title>
					<span el={heading} data-testid={\`heading-\${name}\`}>{name}</span>
				</modal.title>
				<modal.close>Close</modal.close>
			</modal.content>
		</modal.root>
	</section>
}

export default function TwoModals() @{
	<main>
		<Panel name="one" />
		<Panel name="two" />
	</main>
}
`,
};

async function expectChoiceKept(page: Page) {
	await expect.poll(() => page.getByTestId('trigger').textContent()).toBe('Banana');
	await expect.poll(() => page.locator('select[name="fruit"]').inputValue()).toBe('banana');
	await page.getByTestId('trigger').click();
	await page.getByTestId('cherry').click();
	await expect.poll(() => page.getByTestId('fruit').textContent()).toBe('cherry');
	await expect.poll(() => page.getByTestId('trigger').textContent()).toBe('Cherry');
	await expect.poll(() => page.locator('select[name="fruit"]').inputValue()).toBe('cherry');
	await expect.poll(() => page.getByTestId('cherry').getAttribute('aria-selected')).toBe('true');
}

function tests({ visit }: SharedApp) {
	test('numbered pagination items follow their value as the current page moves', async () => {
		await visit('/numbered', async (page) => {
			await page.getByTestId('forward').click();
			await page.getByTestId('forward').click();
			await expect.poll(() => page.getByTestId('page').textContent()).toBe('3');
			await expect.poll(() => page.getByTestId('number').allTextContents()).toEqual(['2', '3', '4']);
			await expect
				.poll(() => page.getByTestId('number').nth(1).getAttribute('aria-current'))
				.toBe('page');
			await page.getByTestId('number').nth(2).click();
			await expect.poll(() => page.getByTestId('page').textContent()).toBe('4');
		});
	});

	test('a select passed through a stateful component as children keeps the value its state holds', async () => {
		await visit('/choice-wrapped', expectChoiceKept);
	});

	test('a select whose component hands its own onChange prop straight to the select keeps the chosen value', async () => {
		await visit('/choice-forwarded', expectChoiceKept);
	});

	test('two instances of a component holding a modal and an element handle each reach their own', async () => {
		await visit('/two-modals', async (page) => {
			await page.getByTestId('open-two').click();
			await expect.poll(() => page.getByTestId('heading-two').getAttribute('data-opened')).toBe('two');
			expect(await page.getByTestId('heading-one').getAttribute('data-opened')).toBeNull();
			// With no backdrop the family leaves showing a closed dialog to the page's CSS, so its open mark is what says it opened.
			await expect.poll(() => page.getByTestId('content-two').getAttribute('ui-open')).toBe('');
			expect(await page.getByTestId('content-one').getAttribute('ui-open')).toBeNull();
			expect(await page.getByTestId('content-one').getAttribute('ui-closed')).toBe('');
		});
	});
}

export const choicesAndNumbers: FoundDefects = { files, tests };
