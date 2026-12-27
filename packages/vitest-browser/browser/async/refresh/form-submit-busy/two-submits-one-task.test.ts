import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../../src/index.ts';
import { deferred, poll, shows } from '../back-revalidate/support.ts';
import { installServer, resetServer, server } from '../mutations-refresh/server.ts';
import { NoteForm } from './note-form.tsui';

// The first submit of a page is still loading the code that holds the form when the second one arrives.
installServer();
beforeEach(() => resetServer());
afterEach(() => cleanup());

for (const [mode, open] of [
	['CSR', () => render(NoteForm)],
	['SSR', () => renderSSR(NoteForm)],
] as const) {
	test(`${mode}: two identical submits in one task run an async handler once`, async () => {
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
		expect(server.posts).toEqual(['POST /mut/items Grace']);
		submitter.click();
		await expect.poll(() => server.posts.length, poll).toBe(2);
	});
}
