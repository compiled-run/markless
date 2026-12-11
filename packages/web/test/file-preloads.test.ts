import { afterEach, expect, test } from 'vitest';
import { fetchAhead } from '../src/fns/fetch-ahead.ts';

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

test('fetchAhead adds one low-priority fetch preload per address', () => {
	const document = fakeDocument();
	(globalThis as { document?: unknown }).document = document;
	fetchAhead('/build/assets/chime-x.mp3');
	fetchAhead('/build/assets/chime-x.mp3');
	fetchAhead('/build/assets/level-y.glb');
	expect(document.links).toEqual(
		['/build/assets/chime-x.mp3', '/build/assets/level-y.glb'].map((href) => ({
			rel: 'preload',
			as: 'fetch',
			href,
			fetchPriority: 'low',
			crossOrigin: 'anonymous',
		})),
	);
});

test('fetchAhead does nothing where there is no document', () => {
	(globalThis as { document?: unknown }).document = undefined;
	expect(() => fetchAhead('/build/assets/server-x.bin')).not.toThrow();
});
