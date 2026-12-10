import { ASYNC_PROTOCOL_VERSION, createProtocolStatePayload } from '@markless/serializer';
import { afterEach, expect, test } from 'vitest';
import { renderToString } from '../src/index.ts';
import { fetchAhead } from '../src/fns/fetch-ahead.ts';

test('a file preload renders as rel="preload" with its destination, after the module preloads', async () => {
	const html = await renderToString(
		() => ({
			html: '<button type="button">Ring</button>',
			state: createProtocolStatePayload({ cells: [] }),
			view: {
				version: ASYNC_PROTOCOL_VERSION,
				locators: [
					{ hostNodeId: 'h0', strategy: 'dom-order', index: 0, tagName: 'button' },
				],
				events: [{ hostNodeId: 'h0', eventName: 'click', symbolIds: ['symbol:ring'] }],
				domUpdates: [],
				behaviors: [],
				elementHandles: [],
				asyncBoundaries: [],
			},
		}),
		{
			modulePreloads: [
				{ href: '/build/page.js', fetchPriority: 'low' },
				{
					href: '/assets/map-x1.bin',
					as: 'fetch',
					crossOrigin: 'anonymous',
					fetchPriority: 'low',
				},
				{ href: '/assets/sky-x2.webp', as: 'image', type: 'image/webp' },
			],
		},
	);
	expect(html).toContain(
		'<link rel="modulepreload" href="/build/page.js" crossorigin="anonymous" fetchpriority="low">',
	);
	expect(html).toContain(
		'<link rel="preload" as="fetch" href="/assets/map-x1.bin" crossorigin="anonymous" fetchpriority="low">',
	);
	expect(html).toContain(
		'<link rel="preload" as="image" href="/assets/sky-x2.webp" type="image/webp">',
	);
	expect(html.indexOf('/build/page.js')).toBeLessThan(html.indexOf('/assets/map-x1.bin'));
});

type FakeLink = {
	rel: string;
	as: string;
	href: string;
	fetchPriority: string;
	crossOrigin?: string;
};

function fakeDocument() {
	const links: FakeLink[] = [];
	return {
		links,
		head: { append: (link: FakeLink) => links.push(link) },
		createElement: () => ({ rel: '', as: '', href: '', fetchPriority: '' }) as FakeLink,
	};
}

const realDocument = globalThis.document;
afterEach(() => {
	(globalThis as { document?: unknown }).document = realDocument;
});

test('fetchAhead adds one low-priority preload per address, CORS mode only for fetch()', () => {
	const document = fakeDocument();
	(globalThis as { document?: unknown }).document = document;
	fetchAhead('/assets/chime-x.mp3', 'fetch');
	fetchAhead('/assets/chime-x.mp3', 'fetch');
	fetchAhead('/assets/card-x.png', 'image');
	fetchAhead('data:image/png;base64,AAAA', 'image');
	expect(document.links).toEqual([
		{
			rel: 'preload',
			as: 'fetch',
			href: '/assets/chime-x.mp3',
			fetchPriority: 'low',
			crossOrigin: 'anonymous',
		},
		{ rel: 'preload', as: 'image', href: '/assets/card-x.png', fetchPriority: 'low' },
	]);
});

test('fetchAhead does nothing where there is no document', () => {
	(globalThis as { document?: unknown }).document = undefined;
	expect(() => fetchAhead('/assets/server-x.bin', 'fetch')).not.toThrow();
});
