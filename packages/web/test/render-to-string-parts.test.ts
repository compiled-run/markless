import { ASYNC_PROTOCOL_VERSION } from '@markless/serializer';
import { expect, test } from 'vitest';
import { renderToString, renderToStringParts, ssrContainerHtml } from '../src/render-to-string.ts';

const page = {
	resumeModuleUrl: '/resume.js',
	headInjections: [
		{ tag: 'link', location: 'head', attributes: { rel: 'stylesheet', href: '/page.css' } },
	],
	renderSsr: () => ({
		html: '<button>Add</button><output>0</output>',
		view: {
			version: ASYNC_PROTOCOL_VERSION,
			locators: [{ hostNodeId: 'add', strategy: 'dom-order', index: 0, tagName: 'button' }],
			events: [{ hostNodeId: 'add', eventName: 'click', symbolIds: ['add'] }],
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			branches: [],
			repeats: [],
			asyncBoundaries: [],
		},
	}),
} as const;

test('a page rendered as parts is the page renderToString serves, split where a joining host needs it', async () => {
	const options = { executionLog: 'never', modulePreloads: ['/resume.js'] } as const;
	const served = await renderToString(page as never, options);
	const parts = await renderToStringParts(page as never, options);
	expect(parts.head + ssrContainerHtml(parts)).toBe(served);
	expect(parts.head).toContain('href="/page.css"');
	expect(parts.head).toContain('rel="modulepreload"');
	expect(parts.html).toMatch(/^<button[^>]*>Add<\/button><output>0<\/output>$/);
	expect(parts.data.map((script) => /^<script type="([^"]+)"/.exec(script)?.[1])).toEqual(['markless/state', 'markless/view']);
	expect(parts.run).toEqual([expect.stringContaining('data-async-resumer')]);
	expect(parts.locators).toMatchObject([{ hostNodeId: 'add', tagName: 'button' }]);
});
