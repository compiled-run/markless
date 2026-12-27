import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import { deferred, poll, shows } from '../../async/refresh/back-revalidate/support.ts';
import { installServer, resetServer, server } from '../../async/refresh/mutations-refresh/server.ts';
import { PlainForm } from './plain-form.tsui';

// The first submit of a page is still loading the code that sends it when the second one arrives.
installServer();
beforeEach(() => resetServer());
afterEach(() => cleanup());

for (const [mode, open] of [
	['CSR', () => render(PlainForm)],
	['SSR', () => renderSSR(PlainForm)],
] as const) {
	test(`${mode}: two identical submits in one task send one POST`, async () => {
		const container = (await open()).container as HTMLElement;
		await shows(container, '[data-names]', 'Ada');
		const form = container.querySelector<HTMLFormElement>('[data-form]')!;
		const submitter = container.querySelector<HTMLButtonElement>('[data-submit]')!;
		const answer = deferred<void>();
		server.nextPost = [{ wait: answer.promise }];
		submitter.click();
		submitter.click();
		await expect.poll(() => form.getAttribute('aria-busy'), poll).toBe('true');
		answer.resolve();
		await expect.poll(() => form.hasAttribute('aria-busy'), poll).toBe(false);
		expect(server.posts).toEqual(['POST /mut/items name=Grace&via=button']);
		submitter.click();
		await expect.poll(() => server.posts.length, poll).toBe(2);
	});

	test(`${mode}: a field changed between two submits in one task sends both`, async () => {
		const container = (await open()).container as HTMLElement;
		await shows(container, '[data-names]', 'Ada');
		const field = container.querySelector<HTMLInputElement>('[data-field]')!;
		const submitter = container.querySelector<HTMLButtonElement>('[data-submit]')!;
		submitter.click();
		field.value = 'Turing';
		submitter.click();
		await expect.poll(() => server.posts, poll).toEqual([
			'POST /mut/items name=Grace&via=button',
			'POST /mut/items name=Turing&via=button',
		]);
	});
}
