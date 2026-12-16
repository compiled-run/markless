import { afterEach, expect, test } from 'vitest';
import { changesAt, heard, openChanges, recordServed, reportChange, type CheckedAnswer } from '../src/changes.ts';

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
});

type Heard = { readonly at: string; readonly values?: Array<{ graphNodeId: string; value: unknown }>; readonly load?: unknown };

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

function answers(values: Record<string, unknown>, failed: string[] = []): CheckedAnswer[] {
	return [
		...Object.entries(values).map(([name, value]) => ({
			graphNodeId: `computed:${name}`,
			snapshot: { status: 'fulfilled', key: null, value },
		})),
		...failed.map((name) => ({ graphNodeId: `computed:${name}`, snapshot: { status: 'rejected', key: null, error: 'down' } })),
	];
}

/** A page's connection whose check answers whatever `data` holds when it runs; its render first records what it served. */
function connect(
	load: string,
	viewer: string,
	data: { current: CheckedAnswer[] | Error },
	at = changesAt(),
	served = true,
) {
	if (served && !(data.current instanceof Error)) recordServed(load, at, data.current);
	const controller = new AbortController();
	opened.push(controller);
	let checks = 0;
	const response = openChanges({
		load,
		viewer,
		at,
		signal: controller.signal,
		check: async () => {
			checks++;
			if (data.current instanceof Error) throw data.current;
			return data.current;
		},
	});
	const messages: Heard[] = [];
	void (async () => {
		let buffer = '';
		for await (const chunk of response.body!) {
			buffer += new TextDecoder().decode(chunk);
			let cut: number;
			while ((cut = buffer.indexOf('\n\n')) >= 0) {
				const data = buffer
					.slice(0, cut)
					.split('\n')
					.filter((line) => line.startsWith('data: '))
					.map((line) => line.slice(6))
					.join('');
				buffer = buffer.slice(cut + 2);
				if (data) messages.push(JSON.parse(data) as Heard);
			}
		}
	})().catch(() => {});
	return { messages, checks: () => checks, response };
}

let loads = 0;
const distinctLoad = () => `load-${loads++}`;

test('a page current at connect hears only that it is caught up, and costs no check', async () => {
	const data = { current: answers({ job: 'open', ledger: [1] }) };
	const page = connect(distinctLoad(), 'a', data);
	await tick(300);
	expect(page.response.headers.get('content-type')).toBe('text/event-stream');
	expect(page.messages).toEqual([{ at: changesAt() }]);
	expect(page.checks()).toBe(0);
});

test('a current page whose render recorded nothing is sent every answer at the first change', async () => {
	const data = { current: answers({ job: 'open', ledger: [1] }) };
	const page = connect(distinctLoad(), 'a', data, changesAt(), false);
	await tick(300);
	expect(page.checks()).toBe(0);

	reportChange();
	await tick(300);
	expect(page.messages.at(-1)?.values?.map((value) => value.graphNodeId)).toEqual(['computed:job', 'computed:ledger']);
});

test('a page that connects before its render recorded what it served takes the record when it arrives', async () => {
	const load = distinctLoad();
	const data = { current: answers({ job: 'open' }) };
	const at = changesAt();
	const page = connect(load, 'a', data, at, false);
	await tick(300);
	recordServed(load, at, data.current);
	const before = page.messages.length;

	reportChange();
	await tick(300);
	expect(page.messages).toHaveLength(before);
});

test('after a change, a viewer is sent only the values whose answer differs', async () => {
	const data = { current: answers({ job: 'open', ledger: [1] }) };
	const page = connect(distinctLoad(), 'a', data);
	await tick(300);

	data.current = answers({ job: 'open', ledger: [1, 2] });
	reportChange();
	await tick(300);
	expect(page.messages.at(-1)?.values).toEqual([{ graphNodeId: 'computed:ledger', value: [1, 2] }]);
});

test('a change that leaves every answer as it was sends the viewer nothing', async () => {
	const data = { current: answers({ job: 'open' }) };
	const page = connect(distinctLoad(), 'a', data);
	await tick(300);
	const before = page.messages.length;

	reportChange('jobs');
	await tick(300);
	expect(page.checks()).toBe(1);
	expect(page.messages).toHaveLength(before);
});

test('viewers of one load share one check, and each is sent the new answer', async () => {
	const load = distinctLoad();
	const data = { current: answers({ job: 'open' }) };
	const first = connect(load, 'a', data);
	const second = connect(load, 'b', data);
	await tick(300);
	const checksBefore = first.checks() + second.checks();

	data.current = answers({ job: 'closed' });
	reportChange();
	await tick(300);
	expect(first.checks() + second.checks() - checksBefore).toBe(1);
	expect(first.messages.at(-1)?.values?.[0]?.value).toBe('closed');
	expect(second.messages.at(-1)?.values?.[0]?.value).toBe('closed');
});

test('the page whose own save made the only change is sent no copy of it, while other viewers are', async () => {
	const load = distinctLoad();
	const data = { current: answers({ ledger: [1] }) };
	const saver = connect(load, 'saver', data);
	const other = connect(load, 'other', data);
	await tick(300);
	const saverBefore = saver.messages.length;

	data.current = answers({ ledger: [1, 2] });
	heard({ viewer: 'saver' });
	await tick(300);
	expect(saver.messages).toHaveLength(saverBefore);
	expect(other.messages.at(-1)?.values?.[0]?.value).toEqual([1, 2]);

	data.current = answers({ ledger: [1, 2, 3] });
	heard({});
	await tick(300);
	expect(saver.messages.at(-1)?.values?.[0]?.value).toEqual([1, 2, 3]);
});

test('a value whose check fails is loaded again by the page itself, and its next good answer is sent', async () => {
	const data = { current: answers({ job: 'open' }) };
	const page = connect(distinctLoad(), 'a', data);
	await tick(300);

	data.current = answers({}, ['job']);
	reportChange();
	await tick(300);
	expect(page.messages.at(-1)?.load).toEqual(['computed:job']);

	data.current = answers({ job: 'open' });
	reportChange();
	await tick(300);
	expect(page.messages.at(-1)?.values).toEqual([{ graphNodeId: 'computed:job', value: 'open' }]);
});

test('a check that throws tells the page to load everything it shows itself', async () => {
	const data: { current: CheckedAnswer[] | Error } = { current: answers({ job: 'open' }) };
	const page = connect(distinctLoad(), 'a', data);
	await tick(300);

	data.current = new Error('down');
	reportChange();
	await tick(300);
	expect(page.messages.at(-1)?.load).toBe('all');
});

test('changes heard in one turn, such as one write heard from its api route and from the database, cost one check', async () => {
	const data = { current: answers({ ledger: [0] }) };
	const page = connect(distinctLoad(), 'a', data);
	await tick(300);
	const before = page.checks();

	for (let write = 1; write <= 50; write++) {
		data.current = answers({ ledger: [write] });
		reportChange();
	}
	await tick(600);
	expect(page.checks() - before).toBe(1);
	expect(page.messages.at(-1)?.values?.[0]?.value).toEqual([50]);
});

test('a burst spread over a second costs at most four checks a second, and the last answer arrives', async () => {
	const data = { current: answers({ ledger: [0] }) };
	const page = connect(distinctLoad(), 'a', data);
	await tick(300);
	const before = page.checks();

	for (let write = 1; write <= 50; write++) {
		data.current = answers({ ledger: [write] });
		reportChange();
		await tick(20);
	}
	await tick(600);
	expect(page.checks() - before).toBeLessThanOrEqual(6);
	expect(page.messages.at(-1)?.values?.[0]?.value).toEqual([50]);
});

test('a page whose answers predate a change, or come from another process, is checked and sent them at connect', async () => {
	const data = { current: answers({ job: 'open' }) };
	const stale = connect(distinctLoad(), 'a', data, 'another-process.3');
	await tick(300);
	expect(stale.messages.at(-1)?.values).toEqual([{ graphNodeId: 'computed:job', value: 'open' }]);
});

test('a page shown again within five minutes is compared with what it held, not sent it again', async () => {
	const load = distinctLoad();
	const data = { current: answers({ job: 'open', ledger: [1] }) };
	const first = connect(load, 'returning', data);
	await tick(300);
	opened.pop()!.abort();
	await tick(300);

	data.current = answers({ job: 'open', ledger: [1, 2] });
	reportChange();
	await tick(300);
	const again = connect(load, 'returning', data, first.messages[0]!.at);
	await tick(300);
	expect(again.messages.at(-1)?.values).toEqual([{ graphNodeId: 'computed:ledger', value: [1, 2] }]);
});
