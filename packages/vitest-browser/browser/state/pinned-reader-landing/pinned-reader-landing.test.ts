import { afterEach, expect } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { asked, hold, release, reset } from '../../rows/reads/matched-values/gates.ts';
import { busy, each, poll, text } from '../../async/uc-witnesses/support.ts';
import { Places } from './places.tsui';

// A reader held at the inputs a value was fetched with moves on when that value lands, even when what it reads compares equal.
afterEach(() => {
	reset();
	cleanup();
});

const places = { csr: () => render(Places), ssr: () => renderSSR(Places) };
const options = (container: HTMLElement, selector: string) =>
	[...(container.querySelector<HTMLSelectElement>(selector)?.options ?? [])].map((option) => option.text).join('|');
function pick(container: HTMLElement, selector: string, value: string): void {
	const select = container.querySelector<HTMLSelectElement>(selector)!;
	select.value = value;
	select.dispatchEvent(new Event('change', { bubbles: true }));
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

each('a city picked from the old list during the wait: once the new cities land the line names the new country', places, async (container) => {
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Nairobi, Kenya');
	hold('cities:Peru');
	pick(container, '[data-country]', 'Peru');
	await expect.poll(() => busy(container, '[data-city]'), poll).toBe(true);
	await settle();
	pick(container, '[data-city]', 'Kisumu');
	await expect.poll(() => text(container, '[data-selection]'), poll).toContain('Kisumu');
	await settle();
	expect(text(container, '[data-selection]'), 'the country stays matched to the cities shown').toBe('Selection: Kisumu, Kenya');
	const before = asked.length;
	release('cities:Peru');
	await expect.poll(() => options(container, '[data-city]'), poll).toBe('Lima|Cusco|Arequipa');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Kisumu, Peru');
	expect(asked.slice(before), 'reaching the line asks for nothing').toEqual([]);
});
