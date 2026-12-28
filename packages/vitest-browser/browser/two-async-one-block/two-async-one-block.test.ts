import { afterEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../src/index.ts';
import { asked, give } from './answers.ts';
import HarborPage from './harbor-page.tsui';
import LedgerPage from './ledger-page.tsui';
import MeterPage from './meter-page.tsui';
import ProfilePage from './profile-page.tsui';

afterEach(async () => {
	await cleanup();
	delete (globalThis as { __harborShoutRuns?: unknown }).__harborShoutRuns;
});

const text = (selector: string) => document.querySelector(selector)?.textContent?.trim();
const texts = (selector: string) =>
	[...document.querySelectorAll(selector)].map((element) => element.textContent?.trim());
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

async function pinProfile() {
	await expect
		.poll(() => [text('[data-user]'), text('[data-posts]'), text('[data-failure]')])
		.toEqual(['Ada', '2 posts', undefined]);
	click('[data-next-user]');
	await expect
		.poll(() => [text('[data-user]'), text('[data-posts]'), text('[data-failure]')])
		.toEqual(['Grace', '2 posts', undefined]);
}

test('CSR: one @try reading two async values directly shows both', async () => {
	await render(ProfilePage);
	await pinProfile();
});

test('SSR: one @try reading two async values directly serves both and resumes', async () => {
	await renderSSR(ProfilePage);
	await pinProfile();
});

async function pinHarbor() {
	const shown = () => [
		text('[data-sky]'),
		texts('[data-berth]'),
		text('[data-tide]'),
		text('[data-failure]'),
	];
	await expect.poll(shown).toEqual(['CLEAR', ['n1', 's2'], '3 m', undefined]);
	click('[data-next-port]');
	await expect.poll(shown).toEqual(['GREY', ['n1', 's2'], '3 m', undefined]);
}

test('CSR: three async values, one through a sync computed, gate one @try', async () => {
	await render(HarborPage);
	await pinHarbor();
	// The sync computed never runs before the async value it reads exists.
	expect((globalThis as { __harborShoutRuns?: unknown }).__harborShoutRuns).not.toContain(
		undefined,
	);
});

test('SSR: three async values, one through a sync computed, are all served and resume', async () => {
	await renderSSR(HarborPage);
	await pinHarbor();
});

test('CSR: a rejection among two async values shows the @catch arm', async () => {
	await render(LedgerPage);
	await expect
		.poll(() => [text('[data-failure]'), text('[data-owner]')])
		.toEqual(['ledger offline', undefined]);
});

test('SSR: a rejection among two async values serves the @catch arm', async () => {
	await renderSSR(LedgerPage);
	await expect
		.poll(() => [text('[data-failure]'), text('[data-owner]')])
		.toEqual(['ledger offline', undefined]);
});

// One text reads both values. The answer that comes last is the same as before, so only the first one changes the text.
for (const [first, last, shown] of [
	['power', 'water', '7 kW, 0 l'],
	['water', 'power', '0 kW, 7 l'],
] as const) {
	const refresh = async () => {
		await expect.poll(() => text('[data-meter]')).toBe('0 kW, 0 l');
		click('[data-measure]');
		await expect.poll(asked).toEqual(['power', 'water']);
		give(first, 7);
		// A few frames with one answer in: the text keeps the old pair instead of mixing the two.
		for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
		expect(text('[data-meter]')).toBe('0 kW, 0 l');
		give(last, 0);
		await expect.poll(() => text('[data-meter]')).toBe(shown);
	};

	test(`SSR: a first refresh shows the new ${first} answer when an unchanged ${last} answer comes after it`, async () => {
		await renderSSR(MeterPage);
		await refresh();
	});

	test(`CSR: a first refresh shows the new ${first} answer when an unchanged ${last} answer comes after it`, async () => {
		await render(MeterPage);
		await expect.poll(asked).toEqual(['power', 'water']);
		give('power', 0);
		give('water', 0);
		await refresh();
	});
}
