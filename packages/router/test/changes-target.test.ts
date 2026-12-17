import { afterEach, expect, test } from 'vitest';
import {
	heard,
	openChanges,
	receiveChange,
	resyncChanges,
	useChangesTarget,
	type RelayedChange,
} from '../src/changes.ts';

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
	useChangesTarget(undefined);
});

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
let viewers = 0;

/** An open page's signal connection; counts the signals after the one it gets on connecting. */
function connect() {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({ viewer: `bus-viewer-${viewers++}`, signal: controller.signal });
	let signals = -1;
	void (async () => {
		const decoder = new TextDecoder();
		for await (const chunk of response.body!) signals += decoder.decode(chunk).split('data: ').length - 1;
	})().catch(() => {});
	return { signals: () => signals };
}

test('a write on an instance that holds no connections is relayed, and signals nothing there', async () => {
	const relayed: RelayedChange[] = [];
	useChangesTarget({ relay: (change) => void relayed.push(change), holdsConnections: false });
	const page = connect();
	heard({ viewer: 'writer-page' });
	await tick(300);
	expect(relayed).toEqual([expect.objectContaining({ viewer: 'writer-page' })]);
	expect(page.signals()).toBe(0);
});

test('a change relayed from elsewhere signals every open page here, and is not relayed again', async () => {
	const relayed: RelayedChange[] = [];
	useChangesTarget({ relay: (change) => void relayed.push(change) });
	const page = connect();
	receiveChange({ from: 'another-instance', seq: 1 });
	await tick(300);
	expect(page.signals()).toBe(1);
	expect(relayed).toEqual([]);
});

test('an instance relays its own writes and signals its own pages once, even when the channel echoes them back', async () => {
	const relayed: RelayedChange[] = [];
	useChangesTarget({ relay: (change) => void relayed.push(change) });
	const page = connect();
	heard({});
	await tick(300);
	expect(relayed).toHaveLength(1);
	expect(page.signals()).toBe(1);
	receiveChange(relayed[0]!);
	await tick(300);
	expect(page.signals()).toBe(1);
});

test('the object holding the connections applies a change relayed from a request in its own isolate', async () => {
	const relayed: RelayedChange[] = [];
	useChangesTarget({ relay: (change) => void relayed.push(change), holdsConnections: false });
	const page = connect();
	heard({});
	receiveChange(relayed[0]!);
	await tick(300);
	expect(page.signals()).toBe(1);
});

test('a channel that may have dropped changes signals every open page', async () => {
	useChangesTarget({ relay: () => {} });
	const page = connect();
	resyncChanges();
	await tick(300);
	expect(page.signals()).toBe(1);
});
