import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { asked, hold, release, reset } from '../matched-values/gates.ts';
import { busy, each, mounted, poll, text, watch } from '../async-uc-witnesses/support.ts';
import { Places } from './places.tsrx';

// Solid 2's States experiment rebuilt: a country list, then the cities of the picked country, then the pair picked.
afterEach(() => {
	reset();
	cleanup();
});

const places = { csr: () => render(Places), ssr: () => renderSSR(Places) };
const options = (container: HTMLElement, selector: string) =>
	[...(container.querySelector<HTMLSelectElement>(selector)?.options ?? [])].map((option) => option.text).join('|');
const city = (container: HTMLElement) => container.querySelector<HTMLSelectElement>('[data-city]')!;
function pick(container: HTMLElement, selector: string, value: string): void {
	const select = container.querySelector<HTMLSelectElement>(selector)!;
	select.value = value;
	select.dispatchEvent(new Event('change', { bubbles: true }));
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 60));

test('1. first load shows one Loading until the countries and then their cities land (client-rendered)', async () => {
	hold('countries', 'cities:Kenya');
	const container = (await render(Places)).container as HTMLElement;
	await expect.poll(() => text(container, '[data-fallback]'), poll).toBe('Loading');
	release('countries');
	await expect.poll(() => asked.includes('cities:Kenya'), poll).toBe(true);
	expect(text(container, '[data-fallback]'), 'the cities are asked only once the countries landed').toBe('Loading');
	release('cities:Kenya');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Nairobi, Kenya');
	expect(options(container, '[data-country]')).toBe('Kenya|Norway|Peru|Japan');
});

test('1. first load shows one Loading until the countries and then their cities land (server-rendered)', async () => {
	const container = await mounted(await renderSSR(Places));
	expect(text(container, '[data-selection]'), 'the prerendered page has both lists, no Loading').toBe('Selection: Nairobi, Kenya');
	expect(options(container, '[data-city]')).toBe('Nairobi|Mombasa|Kisumu');
	expect(text(container, '[data-fallback]')).toBeNull();
});

each('2. picking a country keeps the old cities and the old pair, marked busy, until the new cities land', places, async (container) => {
	hold('cities:Peru');
	const stop = watch(container, { selection: () => text(container, '[data-selection]') });
	pick(container, '[data-country]', 'Peru');
	await expect.poll(() => busy(container, '[data-city]'), poll).toBe(true);
	expect(options(container, '[data-city]')).toBe('Nairobi|Mombasa|Kisumu');
	expect(text(container, '[data-selection]'), 'never the old city beside the new country').toBe('Selection: Nairobi, Kenya');
	expect(busy(container, '[data-selection]')).toBe(true);
	expect(busy(container, '[data-country]'), 'the country picker shows the choice, never dimmed').toBe(false);
	release('cities:Peru');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Lima, Peru');
	expect(options(container, '[data-city]')).toBe('Lima|Cusco|Arequipa');
	expect(busy(container, '[data-city]')).toBe(false);
	expect(stop().selection).toEqual(['Selection: Nairobi, Kenya', 'Selection: Lima, Peru']);
});

async function pickCityAsksNothing(container: HTMLElement) {
	const before = asked.length;
	pick(container, '[data-city]', 'Kisumu');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Kisumu, Kenya');
	await settle();
	expect(asked.slice(before)).toEqual([]);
}

test('3. picking a city updates the selection at once and asks for nothing (client-rendered)', async () => {
	await pickCityAsksNothing(await mounted(await render(Places)));
});

// Fails on main: the first pick on a prerendered page asks for the Kenya cities again, though they are already shown.
test.fails('3. picking a city updates the selection at once and asks for nothing (server-rendered)', async () => {
	await pickCityAsksNothing(await mounted(await renderSSR(Places)));
});

test('3. picking a city on a prerendered page updates the selection at once', async () => {
	const container = await mounted(await renderSSR(Places));
	pick(container, '[data-city]', 'Kisumu');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Kisumu, Kenya');
	expect(busy(container, '[data-selection]'), 'the extra request marks nothing busy').toBe(false);
});

each('4. two countries picked during a wait: only the last one lands', places, async (container) => {
	hold('cities:Norway', 'cities:Japan');
	const stop = watch(container, { cities: () => options(container, '[data-city]') });
	pick(container, '[data-country]', 'Norway');
	pick(container, '[data-country]', 'Japan');
	release('cities:Norway');
	await settle();
	expect(options(container, '[data-city]')).toBe('Nairobi|Mombasa|Kisumu');
	release('cities:Japan');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Tokyo, Japan');
	expect(stop().cities).toEqual(['Nairobi|Mombasa|Kisumu', 'Tokyo|Osaka|Kyoto']);
});

each('5a. the city picker stays usable during the wait: it is marked busy, not disabled', places, async (container) => {
	hold('cities:Peru');
	pick(container, '[data-country]', 'Peru');
	await expect.poll(() => busy(container, '[data-city]'), poll).toBe(true);
	expect(city(container).disabled).toBe(false);
});

each(
	'5b. a city picked from the old list during the wait: once the new cities land the selection names the new country',
	places,
	async (container) => {
		hold('cities:Peru');
		pick(container, '[data-country]', 'Peru');
		await expect.poll(() => busy(container, '[data-city]'), poll).toBe(true);
		await settle();
		pick(container, '[data-city]', 'Kisumu');
		await settle();
		release('cities:Peru');
		await expect.poll(() => options(container, '[data-city]'), poll).toBe('Lima|Cusco|Arequipa');
		await settle();
		await expect.poll(() => text(container, '[data-selection]'), poll).toMatch(/, Peru$/);
	},
	// Fails on main: the line keeps "Kenya" after Peru's cities land, because the city text did not change.
	test.fails,
);

each('6. picking a country resets the city at once, to the first of the list still shown', places, async (container) => {
	pick(container, '[data-city]', 'Mombasa');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Mombasa, Kenya');
	hold('cities:Peru');
	pick(container, '[data-country]', 'Peru');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Nairobi, Kenya');
	release('cities:Peru');
	await expect.poll(() => text(container, '[data-selection]'), poll).toBe('Selection: Lima, Peru');
});
