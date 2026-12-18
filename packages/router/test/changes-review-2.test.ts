import { afterEach, expect, test, vi } from 'vitest';
import { asksAgain } from '@markless/web/fns/changes-protocol';
import {
	ADDRESS_CONNECTIONS_MAX,
	CONNECTIONS_MAX,
	MERGE_MS,
	heard,
	openChanges,
	producedVersion,
	receiveChange,
	useChangesTarget,
	type RelayedChange,
} from '../src/changes.ts';

// Second review of signal-then-fetch, on the server's side: versions that are times, and what one signal's spread costs a person.

const HUB = Symbol.for('@markless/router/changes');
const scope = globalThis as { [HUB]?: unknown };
const opened: AbortController[] = [];

afterEach(() => {
	vi.useRealTimers();
	for (const connection of opened.splice(0)) connection.abort();
	useChangesTarget(undefined);
	delete scope[HUB];
});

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

type Signal = { readonly v: string; readonly w?: number };

function listen(viewer: string, extra: { client?: string; person?: string } = {}) {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({ viewer, signal: controller.signal, ...extra });
	const heardSignals: Signal[] = [];
	void (async () => {
		let buffer = '';
		for await (const chunk of response.body ?? []) {
			buffer += new TextDecoder().decode(chunk);
			let cut: number;
			while ((cut = buffer.indexOf('\n\n')) >= 0) {
				const data = buffer
					.slice(0, cut)
					.split('\n')
					.find((line) => line.startsWith('data: '));
				buffer = buffer.slice(cut + 2);
				if (data) heardSignals.push(JSON.parse(data.slice(6)) as Signal);
			}
		}
	})().catch(() => {});
	return { response, heard: heardSignals };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test.fails('a write relayed from an instance whose clock runs two seconds behind still reaches a page produced just before it', async () => {
	// Two instances, clocks two seconds apart (a VM resumed from a pause, a container without NTP): the allowance is one.
	vi.useFakeTimers({ toFake: ['Date'] });
	const real = Date.parse('2026-12-17T12:00:10Z');
	// The instance holding connections has run for a minute with no write.
	vi.setSystemTime(real - 60_000);
	const pages = {};
	const relayed: RelayedChange[] = [];
	asInstance(pages, () => useChangesTarget({ relay: () => {} }));
	asInstance(pages, () => listen('early'));
	vi.setSystemTime(real);
	// The page is rendered here; half a second later, the other instance saves, reading its own clock.
	const stamped = asInstance(pages, () => producedVersion());
	vi.setSystemTime(real + 500 - 2_000);
	asInstance({}, () => {
		useChangesTarget({ relay: (change) => relayed.push(change), holdsConnections: false });
		heard({});
	});
	vi.setSystemTime(real + 500);
	const page = asInstance(pages, () => listen('rendered-before-the-write'));
	asInstance(pages, () => receiveChange(relayed[0]!));
	vi.useRealTimers();
	await wait(MERGE_MS + 100);
	expect(asksAgain(stamped, page.heard.at(-1)?.v)).toBe(true);
});

test.fails('one instance whose clock runs an hour ahead does not make every page another instance serves ask again for that hour', async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	const real = Date.parse('2026-12-17T12:00:10Z');
	vi.setSystemTime(real);
	const pages = {};
	asInstance(pages, () => useChangesTarget({ relay: () => {} }));
	asInstance(pages, () => receiveChange({ from: 'ahead', seq: 1, at: real + 3_600_000 }));
	vi.useRealTimers();
	await wait(MERGE_MS + 100);
	// Ten minutes later, by this instance's clock, a page is served and connects: nothing has been written since.
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(real + 600_000);
	const stamped = asInstance(pages, () => producedVersion());
	const page = asInstance(pages, () => listen('served-later'));
	vi.useRealTimers();
	await wait(20);
	expect(asksAgain(stamped, page.heard[0]?.v)).toBe(false);
});

test.fails('a page produced before a restart on a machine whose clock is behind still hears a write made after the restart', async () => {
	// One process, no relay: a blue-green deploy moves it to a machine whose clock is three seconds behind.
	vi.useFakeTimers({ toFake: ['Date'] });
	const real = Date.parse('2026-12-17T12:00:10Z');
	vi.setSystemTime(real);
	const stamped = asInstance({}, () => producedVersion());
	const restarted = {};
	vi.setSystemTime(real + 1_000 - 3_000);
	const page = asInstance(restarted, () => listen('reconnected-after-the-deploy'));
	asInstance(restarted, () => heard({}));
	vi.useRealTimers();
	await wait(MERGE_MS + 100);
	expect(asksAgain(stamped, page.heard.at(-1)?.v)).toBe(true);
});

test.fails('a person’s own save reaches their other tab without waiting out a spread sized for every open page in the process', async () => {
	// A busy process: a thousand other people's pages are open. One person, two tabs, saves in the first.
	for (let other = 0; other < 1_000; other++) listen(`other-${other}`);
	const secondTab = listen('second-tab', { person: 'alice' });
	await wait(MERGE_MS + 50);
	heard({ viewer: 'first-tab' });
	await wait(MERGE_MS + 100);
	const signal = secondTab.heard.at(-1)!;
	// The spread is the time the second tab may wait before it asks; the person who saved sees it in the other tab.
	expect(signal.w ?? 0).toBeLessThanOrEqual(MERGE_MS);
});

test.fails('connections from ten addresses with no cookie do not keep a signed-in person from following', async () => {
	// Ten addresses is one host's IPv6 /64 or ten cheap machines; before the fix, 157 addresses were needed.
	for (let address = 0; address < CONNECTIONS_MAX / ADDRESS_CONNECTIONS_MAX; address++)
		for (let held = 0; held < ADDRESS_CONNECTIONS_MAX; held++) listen(`holder-${address}-${held}`, { client: `2001:db8::${address}` });
	const person = listen('signed-in', { client: '198.51.100.7', person: 'alice' });
	expect(person.response.status).toBe(200);
});

test.fails('at a busy process, a person’s next save is signalled within a second, not when the last signal’s window ends', async () => {
	for (let other = 0; other < 1_000; other++) listen(`other-${other}`);
	const secondTab = listen('second-tab', { person: 'alice' });
	await wait(MERGE_MS + 50);
	heard({ viewer: 'first-tab' });
	await wait(MERGE_MS + 100);
	const afterFirst = secondTab.heard.length;
	// A second save a moment later: with a thousand pages open the window is four seconds, so nothing goes out for that long.
	heard({ viewer: 'first-tab' });
	await wait(1_000);
	expect(secondTab.heard.length).toBe(afterFirst + 1);
});
