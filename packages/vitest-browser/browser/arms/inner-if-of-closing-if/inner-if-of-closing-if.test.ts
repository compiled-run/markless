import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import Page from './page.tsui';

// One answer closes an @if and changes the @if inside it: the outer one's new content is all there is to draw.
const escaped: string[] = [];
const onError = (event: ErrorEvent) => void escaped.push(String(event.error ?? event.message));
const onRejection = (event: PromiseRejectionEvent) => void escaped.push(String(event.reason));

beforeEach(() => {
	escaped.length = 0;
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);
});
afterEach(() => {
	window.removeEventListener('error', onError);
	window.removeEventListener('unhandledrejection', onRejection);
	cleanup();
});

async function expectEachAnswerShows(container: ParentNode) {
	const shown = () => container.querySelector('[data-shown]')?.textContent?.replace(/\s+/g, ' ').trim();
	const to = (answer: string) => container.querySelector<HTMLElement>(`[data-to="${answer}"]`)!.click();
	await expect.poll(shown).toMatch(/^koala ?0$/);
	for (const [answer, text] of [['none', /^nothing$/], ['note', /^koala ?0$/], ['empty', /^no note$/], ['none', /^nothing$/], ['note', /^koala ?0$/]] as const) {
		to(answer);
		await expect.poll(shown).toMatch(text);
		await new Promise((resolve) => setTimeout(resolve, 100));
		expect(escaped).toEqual([]);
	}
	container.querySelector<HTMLElement>('[data-open]')!.click();
	await expect.poll(shown).toMatch(/^koala ?1$/);
}

test('CSR: an @if inside one that closes in the same answer is let go without an error', async () => {
	await expectEachAnswerShows((await render(Page)).container as HTMLElement);
});

test('SSR resume: an @if inside one that closes in the same answer is let go without an error', async () => {
	await expectEachAnswerShows((await renderSSR(Page)).container);
});
