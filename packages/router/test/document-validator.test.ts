import { describe, expect, it } from 'vitest';
import { createServerEntry } from '../src/vite/runtime/create-server-entry.ts';
import { DOCUMENT_REVALIDATE, documentResponse } from '../src/vite/runtime/document-validator.ts';

const page = (html: string) =>
	createServerEntry({
		documentModuleLoader: undefined,
		pageModuleLoaders: {
			'pages/index.tsrx': async () => ({ default: { renderSsr: async () => ({ html }) } }),
		},
		routeFileIds: ['pages/index.tsrx'],
	});

const sent = (headers: Record<string, string> = {}, status = 200) => ({
	status,
	headers: new Headers({ 'content-type': 'text/html;charset=utf-8', ...headers }),
});

describe('a rendered document a returning visitor already holds', () => {
	it('carries a validator and asks to be revalidated, never marked public', async () => {
		const response = await page('<main>Hello</main>').fetch(new Request('http://localhost/'));

		expect(response.headers.get('etag')).toMatch(/^W\/"[\w+/]+"$/);
		expect(response.headers.get('cache-control')).toBe(DOCUMENT_REVALIDATE);
		expect(response.headers.get('cache-control')).not.toContain('public');
	});

	it('answers 304 with no body when the visitor holds the same bytes, and the document when it changed', async () => {
		const first = await page('<main>Hello</main>').fetch(new Request('http://localhost/'));
		const etag = first.headers.get('etag')!;
		const ask = (entry: ReturnType<typeof page>, tag: string) =>
			entry.fetch(new Request('http://localhost/', { headers: { 'if-none-match': tag } }));

		const same = await ask(page('<main>Hello</main>'), etag);
		const strongSpelling = await ask(page('<main>Hello</main>'), `"x", ${etag.slice(2)}`);
		const changed = await ask(page('<main>Hello again</main>'), etag);

		expect(same.status).toBe(304);
		expect(await same.text()).toBe('');
		expect(same.headers.get('etag')).toBe(etag);
		expect(strongSpelling.status).toBe(304);
		expect(changed.status).toBe(200);
		expect(await changed.text()).toContain('Hello again');
	});

	it('leaves alone a response the page made uncacheable, gave its own validator, or did not answer with 200', async () => {
		const request = new Request('http://localhost/', { headers: { 'if-none-match': '*' } });

		const noStore = await documentResponse(request, 'a', sent({ 'cache-control': 'no-store' }));
		const own = await documentResponse(request, 'a', sent({ etag: '"v1"' }));
		const missing = await documentResponse(request, 'a', sent({}, 404));

		expect(noStore.status).toBe(200);
		expect(noStore.headers.has('etag')).toBe(false);
		expect(own.status).toBe(200);
		expect(own.headers.get('etag')).toBe('"v1"');
		expect(missing.status).toBe(404);
		expect(missing.headers.has('etag')).toBe(false);
	});

	it('keeps a page rendered for one visitor private', async () => {
		const response = await documentResponse(
			new Request('http://localhost/'),
			'<main>dark</main>',
			sent({ 'cache-control': 'private', vary: 'cookie' }),
		);

		expect(response.headers.get('cache-control')).toBe('private');
		expect(response.headers.has('etag')).toBe(true);
	});
});
