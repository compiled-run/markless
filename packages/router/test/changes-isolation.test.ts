import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, expect, test } from 'vitest';
import { changesAt, heard, openChanges, recordServed, type CheckedAnswer } from '../src/changes.ts';
import { changesLoadKey, changesWho, pageRequestHeaders } from '../src/changes-viewer.ts';

// What the changes hub must never do across viewers, or let one client make it do; a test.fails is an open defect whose fix makes it a plain test.

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

const answer = (value: unknown): CheckedAnswer[] => [
	{ graphNodeId: 'computed:job', snapshot: { status: 'fulfilled', key: null, value } as never },
];

function connect(load: string, viewer: string, check: () => Promise<CheckedAnswer[]>, at: string | null = null) {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({ load, viewer, at, signal: controller.signal, check });
	const texts: string[] = [];
	void (async () => {
		for await (const chunk of response.body!) texts.push(new TextDecoder().decode(chunk));
	})().catch(() => {});
	return { controller, texts };
}

let loads = 0;
const distinctLoad = () => `isolation-load-${loads++}`;

test.fails('a load whose last viewer left while its check ran is not checked again at later changes', async () => {
	let checks = 0;
	let release: () => void = () => {};
	const page = connect(distinctLoad(), 'leaver', async () => {
		checks++;
		await new Promise<void>((done) => (release = done));
		return answer(checks);
	});
	await tick(20);
	expect(checks).toBe(1);
	page.controller.abort();
	release();
	await tick(20);
	for (let change = 0; change < 3; change++) {
		heard({});
		await tick(300);
		release();
	}
	await tick(20);
	expect(checks).toBe(1);
});

test('a check a write starts does not run inside the writer’s request context', async () => {
	const request = new AsyncLocalStorage<string>();
	const ranAs: Array<string | undefined> = [];
	await request.run('viewer-a', async () => {
		connect(distinctLoad(), 'a', async () => {
			ranAs.push(request.getStore());
			return answer(ranAs.length);
		});
		await tick(300);
	});
	ranAs.length = 0;
	request.run('writer-x', () => heard({}));
	await tick(300);
	expect(ranAs).toHaveLength(1);
	expect(ranAs[0]).not.toBe('writer-x');
});

test.fails('a viewer that never wrote learns nothing about how many writes other viewers made', async () => {
	const before = connect(distinctLoad(), 'counter', async () => answer('same'));
	await tick(20);
	heard({});
	heard({});
	heard({});
	const after = connect(distinctLoad(), 'counter-2', async () => answer('same'));
	await tick(20);
	const stamp = (texts: string[]) => /"at":"([^"]+)"/.exec(texts.join(''))?.[1];
	expect(stamp(after.texts)).toBe(stamp(before.texts));
	expect(changesAt()).toBeDefined();
});

test.fails('one client cannot make every change run unbounded distinct loads', async () => {
	let checks = 0;
	for (let index = 0; index < 200; index++)
		connect(`flood-${index}`, `flood-viewer-${index}`, async () => {
			checks++;
			return answer('public');
		});
	await tick(300);
	checks = 0;
	heard({});
	await tick(300);
	expect(checks).toBeLessThan(200);
});

// Who a check runs as, who shares one, and whose write may skip a page.

const answerAs = (who: unknown): CheckedAnswer[] => [
	{ graphNodeId: 'computed:who', snapshot: { status: 'fulfilled', value: who } as CheckedAnswer['snapshot'] },
];

// A host's request context, as an auth library or the server's own request store keeps it.
const requestContext = new AsyncLocalStorage<string>();
let writes = 0;

function connectAs(load: string, viewer: string, who: string) {
	const at = changesAt();
	recordServed(load, at, answerAs([who, writes]));
	const controller = new AbortController();
	opened.push(controller);
	const messages: Array<{ values?: Array<{ value: unknown }> }> = [];
	const response = requestContext.run(who, () =>
		openChanges({
			load,
			viewer,
			who: changesWho(new Headers({ cookie: `session=${who}` })),
			at,
			signal: controller.signal,
			check: async () => answerAs([requestContext.getStore(), writes]),
		}),
	);
	void (async () => {
		const decoder = new TextDecoder();
		for await (const chunk of response.body!)
			for (const line of decoder.decode(chunk).split('\n'))
				if (line.startsWith('data: ')) messages.push(JSON.parse(line.slice(6)));
	})().catch(() => {});
	return messages;
}

test('a write naming another person’s connection does not stop that connection’s update', async () => {
	const carol = connectAs('isolation-own-save', 'carol-page', 'carol');
	await tick(50);
	const before = carol.length;

	writes++;
	heard({ viewer: 'carol-page', who: changesWho(new Headers({ cookie: 'session=mallory' })) });
	await tick(300);
	expect(carol.length).toBeGreaterThan(before);
});

test('the page whose own save it was, from the same person, is still sent no copy of it', async () => {
	const dave = connectAs('isolation-own-save-kept', 'dave-page', 'dave');
	await tick(50);
	const before = dave.length;

	writes++;
	heard({ viewer: 'dave-page', who: changesWho(new Headers({ cookie: 'session=dave' })) });
	await tick(300);
	expect(dave.length).toBe(before);
});

const browser = {
	cookie: 'theme=dark',
	'user-agent': 'Probe/1',
	'accept-language': 'en',
	'sec-ch-ua-platform': '"macOS"',
};
const navigation = (extra: Record<string, string> = {}) =>
	new Headers({
		...browser,
		accept: 'text/html',
		'accept-encoding': 'gzip, br',
		referer: 'https://shop.example/elsewhere',
		'upgrade-insecure-requests': '1',
		'sec-fetch-dest': 'document',
		'sec-fetch-mode': 'navigate',
		'sec-fetch-user': '?1',
		...extra,
	});
const eventSource = (extra: Record<string, string> = {}) =>
	new Headers({
		...browser,
		accept: 'text/event-stream',
		'accept-encoding': 'gzip',
		'cache-control': 'no-cache',
		referer: 'https://shop.example/board',
		'sec-fetch-dest': 'empty',
		'sec-fetch-mode': 'cors',
		...extra,
	});
const page = new URL('https://shop.example/board');
const key = (headers: Headers) => changesLoadKey(page, pageRequestHeaders(headers), undefined);

test('two viewers whose requests differ in any header that can say who is asking never share a check', () => {
	expect(key(eventSource({ 'x-user': 'alice' }))).not.toBe(key(eventSource({ 'x-user': 'bob' })));
	expect(key(eventSource({ 'x-forwarded-for': '10.0.0.1' }))).not.toBe(key(eventSource({ 'x-forwarded-for': '10.0.0.2' })));
	expect(key(eventSource({ 'accept-language': 'fr' }))).not.toBe(key(eventSource()));
	expect(key(eventSource({ cookie: 'session=a' }))).not.toBe(key(eventSource({ cookie: 'session=b' })));
});

test('a browser’s connection shares its page render’s record, and viewers with identical requests share one check', () => {
	expect(key(eventSource())).toBe(key(navigation()));
	expect(key(eventSource({ 'last-event-id': 'p1.4' }))).toBe(key(eventSource()));
});
