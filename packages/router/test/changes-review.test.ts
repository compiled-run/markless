import { afterEach, expect, test } from 'vitest';
import { changesVersion, openChanges, useChangesTarget } from '../src/changes.ts';

// Review of the change relay: what a page served by one instance and connected to another is told.

const HUB = Symbol.for('@markless/router/changes');
const scope = globalThis as { [HUB]?: unknown };
const opened: AbortController[] = [];

afterEach(() => {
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

test.fails('a page served by one instance and connected to another that has heard the same writes is not told to ask again', async () => {
	const served = {};
	const holder = {};
	// No write anywhere: the page is current, wherever it connects.
	const stamped = asInstance(served, () => {
		useChangesTarget({ relay: () => {}, holdsConnections: false });
		return changesVersion();
	});
	const controller = new AbortController();
	opened.push(controller);
	const connected = asInstance(holder, () => openChanges({ viewer: 'page-on-another-instance', signal: controller.signal }));
	expect(await firstVersion(connected)).toBe(stamped);
});
