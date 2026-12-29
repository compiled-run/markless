import { cleanup, render, renderSSR } from '@markless/vitest-browser';
import { afterEach, expect, test } from 'vitest';
import BesideElements from './beside-elements.tsui';
import Doubled from './doubled.tsui';
import Failed from './failed.tsui';
import InIf from './in-if.tsui';
import InTry from './in-try.tsui';
import Late from './late.tsui';
import Waited from './waited.tsui';
import Words from './words.tsui';

afterEach(() => cleanup());

// Each page is the only component of its file, so the build has no other root to take.
const pages = {
	'several values': [() => renderSSR(Words), () => render(Words), (taps: number) => `${taps} of ${taps + 1} taps`],
	'beside an element': [() => renderSSR(BesideElements), () => render(BesideElements), (taps: number) => `${taps}!${taps}`],
	'in an @if': [() => renderSSR(InIf), () => render(InIf), String],
	'a computed': [() => renderSSR(Doubled), () => render(Doubled), (taps: number) => String(taps * 2)],
	'empty at first': [() => renderSSR(Late), () => render(Late), (taps: number) => (taps > 1 ? 'big' : '')],
	'in a @try': [() => renderSSR(InTry), () => render(InTry), String],
	'a value the page waits for': [() => renderSSR(Waited), () => render(Waited), (taps: number) => `${taps} ${taps}`],
	'in a @catch': [() => renderSSR(Failed), () => render(Failed), (taps: number) => `no ${taps} ${taps}`],
} as const;

for (const [shape, [served, drawn, expected]] of Object.entries(pages))
	for (const [mode, open] of [['served', served], ['drawn in the browser', drawn]] as const)
		test(`${mode}: live text at the root of a page follows its value, ${shape}`, async () => {
			const { container } = await open();
			const button = container.querySelector<HTMLElement>('[data-tap]')!;
			const shown = () =>
				[...button.parentNode!.childNodes]
					.filter((node) => node instanceof Text || (node instanceof HTMLElement && node.localName === 'b'))
					.map((node) => node.textContent)
					.join('');
			for (const taps of [0, 1, 2]) {
				await expect.poll(shown).toBe(expected(taps));
				button.click();
			}
		});
