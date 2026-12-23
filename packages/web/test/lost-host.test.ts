import { describe as group, expect, test, vi } from 'vitest';
import { reportCopiedHost, reportTakenHost } from '../src/fns/lost-host.ts';

type Fake = {
	localName: string;
	isConnected: boolean;
	parentElement: Fake | null;
	attributes: Array<{ name: string; value: string }>;
	getAttribute(name: string): string | null;
	cloneNode(): { outerHTML: string };
	previousElementSibling: null;
	nextElementSibling: null;
	children: Fake[];
};

function fake(localName: string, attributes: Record<string, string>, parent: Fake | null = null): Fake {
	return {
		localName,
		isConnected: true,
		parentElement: parent,
		attributes: Object.entries(attributes).map(([name, value]) => ({ name, value })),
		getAttribute: (name) => attributes[name] ?? null,
		cloneNode: () => ({ outerHTML: `${localName} ${JSON.stringify(attributes)}` }),
		previousElementSibling: null,
		nextElementSibling: null,
		children: [],
	};
}

async function reported(run: () => unknown): Promise<string[]> {
	const messages: string[] = [];
	vi.stubGlobal('reportError', (error: Error) => messages.push(error.message));
	try {
		await run();
	} finally {
		vi.unstubAllGlobals();
	}
	return messages;
}

group('a press that reached no handler', () => {
	const press = (host: Fake, options: { served?: Fake[]; taken?: Fake[]; census?: Fake[] } = {}, target = host) =>
		reported(() =>
			reportCopiedHost({
				root: { __marklessServed: options.served ?? [], __marklessCensus: options.census },
				target,
				eventName: 'click',
				hosts: options.taken ?? [],
				answers: () => true,
			}),
		);

	test('names a copy of a served element, once', async () => {
		const copy = fake('button', { id: 'save', 'm:on': 'click:3' });
		const inner = fake('b', {}, copy);
		const served = [fake('p', {})];
		const messages = await press(copy, { served }, inner);
		expect(messages).toHaveLength(1);
		expect(messages[0]).toContain('<button id="save">');
		expect(await press(copy, { served })).toEqual([]);
	});

	test('names a copy of an element that was taken out', async () => {
		const taken = { ...fake('button', { class: 'add' }), isConnected: false };
		expect(await press(fake('button', { class: 'add' }), { taken: [taken] })).toHaveLength(1);
		expect(await press(fake('button', { class: 'other' }), { taken: [taken] })).toEqual([]);
	});

	test.each([
		['a longer event name', { 'm:on': 'dblclick:3' }],
		['an entry without a record', { 'm:on': 'click' }],
		['no handler at all', {}],
	])('says nothing about %s', async (_name, attributes) => {
		expect(await press(fake('a', attributes), { served: [fake('p', {})] })).toEqual([]);
	});

	test('says nothing about a host that left the page after the press, or one Markless drew', async () => {
		const taken = { ...fake('nav', { class: 'open' }), isConnected: false };
		expect(await press(taken, { taken: [taken] })).toEqual([]);
		const drawn = fake('nav', { class: 'open' });
		expect(await press(drawn, { taken: [taken], census: [drawn] })).toEqual([]);
	});

	test('says nothing about the element the server sent', async () => {
		const host = fake('button', { 'm:on': 'click:3' });
		expect(await press(host, { served: [host] })).toEqual([]);
	});
});

group('an update for an element that left the page', () => {
	const off = (host: Fake): Fake => ({ ...host, isConnected: false });
	const total = () => off(fake('p', { id: 'total', value: 'private' }));

	test('is reported once while the element is still the one to update', async () => {
		const taken = total();
		const root = { ...fake('main', {}), __marklessCensus: [taken] };
		const run = () => reportTakenHost(root, taken, () => true);
		const messages = await reported(async () => (await run(), await run()));
		expect(messages).toHaveLength(1);
		expect(messages[0]).toContain('<p id="total">');
		expect(messages[0]).not.toContain('private');
	});

	test('is no loss when Markless let it go, or the whole page left', async () => {
		const taken = total();
		const main = { ...fake('main', {}), __marklessCensus: [taken] };
		const swapped = { ...main, __marklessCensus: [] };
		expect(await reported(() => reportTakenHost(main, taken, () => false))).toEqual([]);
		expect(await reported(() => reportTakenHost(swapped, taken, () => true))).toEqual([]);
		expect(
			await reported(() => reportTakenHost({ ...main, isConnected: false }, taken, () => true)),
		).toEqual([]);
	});
});
