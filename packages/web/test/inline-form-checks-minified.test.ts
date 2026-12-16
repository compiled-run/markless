import { expect, test } from 'vitest';
import { createProtocolStatePayload, IN_PLACE_POST_OR_GET_POLICY } from '@markless/serializer';
import type { ProtocolViewPayload } from '@markless/serializer';
import { ASYNC_PROTOCOL_VERSION } from '@markless/serializer/protocol';
import { compileInlineResumerSources } from '../../bundler/src/inline-resumer.ts';
import { renderToString } from '../src/index.ts';
import { inPlaceNavigation } from '../src/inline/in-place-navigation.ts';
import { inPlaceSubmission } from '../src/inline/sync-policy-core.ts';

function formPage(withForm: boolean) {
	return () => ({
		html: '<form method="post" action="/api/items"><button>Add</button></form>',
		state: createProtocolStatePayload({ cells: [] }),
		view: {
			version: ASYNC_PROTOCOL_VERSION,
			locators: [{ hostNodeId: 'h0', index: 0, tagName: 'form' }],
			events: [
				withForm
					? {
							hostNodeId: 'h0',
							eventName: 'submit',
							symbolIds: [],
							syncPolicy: IN_PLACE_POST_OR_GET_POLICY,
							inPlaceSubmit: 'reset',
						}
					: { hostNodeId: 'h0', eventName: 'submit', symbolIds: ['symbol:submit'] },
			],
			domUpdates: [],
			behaviors: [],
			elementHandles: [],
			asyncBoundaries: [],
		} as unknown as ProtocolViewPayload,
	});
}

const render = async (withForm: boolean, debug = false) =>
	renderToString({
		renderSsr: formPage(withForm),
		resumeModuleUrl: '/app.js',
		executionLog: 'never',
		inlineResumerSources: await compileInlineResumerSources({ debug, executionLog: 'never' }),
	});

test.fails('a built page serves its form checks minified, the same text from a dev and a production build', async () => {
	const production = await compileInlineResumerSources({ debug: false, executionLog: 'never' });
	const dev = await compileInlineResumerSources({ debug: true, executionLog: 'auto' });
	const html = await render(true);
	expect(production.inPlaceCheck).toBeDefined();
	expect(production.inPlaceNavigation).toBeDefined();
	expect(production.inPlaceCheck!.length).toBeLessThan(inPlaceSubmission.toString().length);
	expect(production.inPlaceNavigation!.length).toBeLessThan(inPlaceNavigation.toString().length);
	expect(dev.inPlaceCheck).toBe(production.inPlaceCheck);
	expect(dev.inPlaceNavigation).toBe(production.inPlaceNavigation);
	expect(html).toContain(`;self.__mInPlace||=${production.inPlaceCheck};`);
	expect(html).toContain(`;self.__mGo||=${production.inPlaceNavigation};`);
	expect(html).not.toContain(inPlaceSubmission.toString());
	expect(html).not.toContain(inPlaceNavigation.toString());
	expect(await render(true, true)).toContain(`;self.__mInPlace||=${production.inPlaceCheck};`);
});

test('a page with no form sent in place carries neither check', async () => {
	const html = await render(false);
	expect(html).not.toContain('__mInPlace');
	expect(html).not.toContain('__mGo');
});
