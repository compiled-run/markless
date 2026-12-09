import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { asked, reset } from '../matched-values/gates.ts';
import { click, each, mounted, poll, text } from '../async-uc-witnesses/support.ts';
import { Places } from './places.tsrx';
import { ServedFailure } from './served-failure.tsrx';
import { ObjectKey } from './object-key.tsrx';

// A page that resumes with its values served asks for nothing a pick does not change.
afterEach(() => {
	reset();
	cleanup();
});

function pick(container: HTMLElement, selector: string, value: string): void {
	const select = container.querySelector<HTMLSelectElement>(selector)!;
	select.value = value;
	select.dispatchEvent(new Event('change', { bubbles: true }));
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

each('picking a city updates the selection at once and asks for nothing', { csr: () => render(Places), ssr: () => renderSSR(Places) }, async (container) => {
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Nairobi, Kenya');
	const before = asked.length;
	pick(container, '[data-city]', 'Kisumu');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Kisumu, Kenya');
	await settle();
	expect(asked.slice(before)).toEqual([]);
});

each('a different country picked first still asks for its cities', { csr: () => render(Places), ssr: () => renderSSR(Places) }, async (container) => {
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Nairobi, Kenya');
	const before = asked.length;
	pick(container, '[data-country]', 'Peru');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Lima, Peru');
	expect(asked.slice(before)).toEqual(['cities:Peru']);
});

test('a value the server could not answer is not asked again by a click that writes nothing it reads (server-rendered)', async () => {
	const container = await mounted(await renderSSR(ServedFailure));
	expect(text(container, '[data-failed]')).toBe('offline');
	click(container, '[data-note]');
	await expect.poll(() => text(container, '[data-noted]'), poll).toBe('noted');
	await settle();
	expect(asked.filter((name) => name.startsWith('forecast:'))).toEqual([]);
});

test('a value the server could not answer is asked again by a retry, with the key it was served for (server-rendered)', async () => {
	const container = await mounted(await renderSSR(ServedFailure));
	expect(text(container, '[data-failed]')).toBe('offline');
	click(container, '[data-retry]');
	await expect.poll(() => text(container, '[data-forecast]'), poll).toBe('sun in NORTH');
	expect(asked.filter((name) => name.startsWith('forecast:'))).toEqual(['forecast:NORTH']);
});

test('a value the server could not answer is asked again when its key moves (server-rendered)', async () => {
	const container = await mounted(await renderSSR(ServedFailure));
	click(container, '[data-south]');
	await expect.poll(() => text(container, '[data-forecast]'), poll).toBe('sun in SOUTH');
	expect(asked.filter((name) => name.startsWith('forecast:'))).toEqual(['forecast:SOUTH']);
});

each('a write inside an object the key holds still asks, and a key read through a computed holding a function renders', { csr: () => render(ObjectKey), ssr: () => renderSSR(ObjectKey) }, async (container) => {
	await expect.poll(() => text(container, '[data-results]'), poll).toBe('found a');
	expect(text(container, '[data-label]')).toBe('label x');
	click(container, '[data-b]');
	await expect.poll(() => text(container, '[data-results]'), poll).toBe('found b');
	expect(asked).toContain('results:b');
});
