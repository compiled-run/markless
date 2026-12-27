import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, renderServerHTML, renderSSR, renderStream } from '../../../src/index.ts';
import { askedLater } from './later.ts';
import Page from './served-page.tsui';

// The outer blocks load nothing themselves and are open when the page is served.

let errors: string[] = [];
const onError = (event: ErrorEvent) => errors.push(event.message);
beforeEach(() => {
	askedLater.length = 0;
	errors = [];
	addEventListener('error', onError);
});
afterEach(async () => {
	removeEventListener('error', onError);
	await cleanup();
	expect(errors).toEqual([]);
});

const shown = () =>
	[...document.querySelectorAll('section')].map((section) => section.textContent?.replace(/\s+/g, ' ').trim());
const answered = (id: number) => [`Teammembers ${id}`, `Crewcrew of team ${id}`];

async function staysLive() {
	await new Promise((resolve) => setTimeout(resolve, 100));
	expect(shown()).toEqual(answered(1));
	expect(askedLater).toEqual([]);
	document.querySelector<HTMLElement>('[data-next]')!.click();
	await expect.poll(shown).toEqual(answered(2));
	expect(askedLater.toSorted()).toEqual(['crew of team 2', 'members 2']);
}

test('a served page has every answer and asks for none again', async () => {
	await renderSSR(Page);
	expect(shown()).toEqual(answered(1));
	await staysLive();
});

test('a streamed page is held until the blocks inside have their answers', async () => {
	const { shell, appends } = await renderStream(Page);
	expect(appends).toEqual([]);
	renderServerHTML(shell);
	expect(shown()).toEqual(answered(1));
	await staysLive();
});
