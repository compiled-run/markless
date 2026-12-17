import { AsyncLocalStorage } from 'node:async_hooks';
import { afterEach, expect, test } from 'vitest';
import { changesAt, heard, openChanges, type CheckedAnswer } from '../src/changes.ts';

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

test.fails('a check a write starts does not run inside the writer’s request context', async () => {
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
