import { afterEach, expect, test, vi } from 'vitest';
import { asksAgain } from '@markless/web/fns/changes-protocol';
import { heard, openChanges, producedVersion, receiveChange, useChangesTarget, type RelayedChange } from '../src/changes.ts';

// Review of the change relay: what a page served by one instance and connected to another is told.

const HUB = Symbol.for('@markless/router/changes');
const scope = globalThis as { [HUB]?: unknown };
const opened: AbortController[] = [];

afterEach(() => {
	vi.useRealTimers();
	for (const connection of opened.splice(0)) connection.abort();
	useChangesTarget(undefined);
	delete scope[HUB];
});

/** Runs `work` as another server instance: its own hub, as a second process or a Worker isolate has. */
function asInstance<T>(hub: { current?: unknown }, work: () => T): T {
	const outer = scope[HUB];
	if (hub.current === undefined) delete scope[HUB];
	else scope[HUB] = hub.current;
	try {
		return work();
	} finally {
		hub.current = scope[HUB];
		scope[HUB] = outer;
	}
}

async function firstVersion(response: Response): Promise<string | undefined> {
	const reader = response.body!.getReader();
	const { value } = await reader.read();
	return /"v":"([^"]*)"/.exec(new TextDecoder().decode(value))?.[1];
}

test('a page served by one instance and connected to another that has heard the same writes is not told to ask again', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-12-17T12:00:00Z'));
	const served = {};
	const holder = {};
	const relayed: RelayedChange[] = [];
	// Both instances run, and one write on the instance that serves pages reaches the one holding connections.
	asInstance(served, () => useChangesTarget({ relay: (change) => relayed.push(change), holdsConnections: false }));
	asInstance(holder, () => useChangesTarget({ relay: () => {} }));
	vi.setSystemTime(new Date('2026-12-17T12:00:10Z'));
	asInstance(served, () => heard({}));
	asInstance(holder, () => receiveChange(relayed[0]!));
	await new Promise((resolve) => setTimeout(resolve, 20));
	// A page served a while after that write, as most page views are, connects to the other instance.
	vi.setSystemTime(new Date('2026-12-17T12:00:20Z'));
	const stamped = asInstance(served, () => producedVersion());
	const controller = new AbortController();
	opened.push(controller);
	const connected = asInstance(holder, () => openChanges({ viewer: 'page-on-another-instance', signal: controller.signal }));
	expect(asksAgain(stamped, await firstVersion(connected))).toBe(false);
	// A write after the page was produced still makes it ask.
	vi.setSystemTime(new Date('2026-12-17T12:00:30Z'));
	asInstance(served, () => heard({}));
	asInstance(holder, () => receiveChange(relayed[1]!));
	await new Promise((resolve) => setTimeout(resolve, 300));
	const again = new AbortController();
	opened.push(again);
	const reconnected = asInstance(holder, () => openChanges({ viewer: 'page-after-a-write', signal: again.signal }));
	expect(asksAgain(stamped, await firstVersion(reconnected))).toBe(true);
});
