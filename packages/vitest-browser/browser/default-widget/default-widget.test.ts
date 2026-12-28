import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import Page from './page.tsui';

afterEach(() => cleanup());

/** Each widget: its name, whether its label names its input, and whether its input is described by its help. */
const seen = () =>
	[...document.querySelectorAll('[data-root]')].map((root) => {
		const input = root.querySelector('input')!,
			help = root.querySelector('[data-help]')!,
			name = root.getAttribute('data-root');
		return [
			name,
			root.querySelector('label')!.control === input && input.getAttribute('data-of') === name,
			help.id !== '' && input.getAttribute('aria-describedby') === help.id && help.getAttribute('data-help') === name,
		];
	});

for (const mode of ['CSR', 'SSR'])
	test(`${mode}: a widget wrapped in a default export is the widget a named one is`, async () => {
		await (mode === 'CSR' ? render(Page) : renderSSR(Page));
		expect(seen()).toEqual(['default', 'named', 'hint'].map((name) => [name, true, true]));
	});
