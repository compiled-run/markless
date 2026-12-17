import { afterEach, expect, test } from 'vitest';
import { changesVersion, heard, openChanges } from '../src/changes.ts';
import {
	blindToken,
	DATA_CHANNEL,
	dataTokens,
	newRecording,
	recordingFor,
	recordInto,
	useDataSecret,
	type DataReport,
} from '../src/data-names.ts';

const opened: AbortController[] = [];
afterEach(() => {
	for (const connection of opened.splice(0)) connection.abort();
	useDataSecret(undefined);
});

type Signal = {
	readonly v: string;
	readonly p?: string;
	readonly k?: string;
	readonly s?: string;
	readonly t?: readonly string[];
};

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

// A data tool reports through the global channel alone: it imports nothing from the framework.
const tool = (report: DataReport) =>
	(globalThis as { [DATA_CHANNEL]?: (report: DataReport) => void })[DATA_CHANNEL]?.(report);

function connect(viewer: string) {
	const controller = new AbortController();
	opened.push(controller);
	const response = openChanges({ viewer, signal: controller.signal });
	const messages: Signal[] = [];
	void (async () => {
		let buffer = '';
		for await (const chunk of response.body ?? []) {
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
				if (data) messages.push(JSON.parse(data) as Signal);
			}
		}
	})().catch(() => {});
	return messages;
}

/** Whether a page holding `tokens` finds one of them in `signal`, as the page's opener does. */
async function touches(signal: Signal, tokens: readonly string[]): Promise<boolean> {
	for (const token of tokens)
		if (signal.t?.includes(await blindToken(signal.s!, token))) return true;
	return false;
}

test('what a data tool reports while a request runs is recorded for that request, and nothing outside one', async () => {
	tool({ reads: ['outside'] });
	const recording = newRecording();
	await recordInto(recording, async () => {
		await tick();
		tool({ reads: ['jobs|id=5', 'jobs|~id'] });
		await Promise.all([tick().then(() => tool({ writes: ['ledger'] })), tick()]);
	});
	expect([...recording.reads]).toEqual(['jobs|id=5', 'jobs|~id']);
	expect([...recording.writes]).toEqual(['ledger']);
	expect(recording.readsUnknown).toBe(false);

	const other = newRecording();
	recordInto(other, () => tool({ reads: 'unknown' }));
	expect(other.readsUnknown).toBe(true);
	expect(other.writesUnknown).toBe(false);
});

test('a request whose first handler ran unrecorded stays unrecorded for every later handler', () => {
	const declined = {};
	expect(recordingFor(declined, false)).toBeUndefined();
	expect(recordingFor(declined, true)).toBeUndefined();
	const started = {};
	const recording = recordingFor(started, true);
	expect(recording).toBeDefined();
	expect(recordingFor(started, false)).toBe(recording);
});

test('a token stands for its name under one deployment key and says nothing of it', async () => {
	useDataSecret('build-one');
	const first = await dataTokens(['ledger_entries|job_id=5', 'ledger_entries|job_id=6']);
	const again = await dataTokens(['ledger_entries|job_id=5']);
	expect(first.t).toHaveLength(2);
	expect(first.t).toContain(again.t[0]);
	expect(again.k).toBe(first.k);
	expect(first.t.join(' ')).not.toMatch(/ledger|job|5|6/);
	useDataSecret('build-two');
	const second = await dataTokens(['ledger_entries|job_id=5']);
	expect(first.t).not.toContain(second.t[0]);
	expect(second.k).not.toBe(first.k);
});

test('instances sharing the deployment secret mint the same tokens; without it each process keys its own', async () => {
	process.env.MARKLESS_DATA_SECRET = 'deployment-secret';
	try {
		useDataSecret(undefined);
		const one = await dataTokens(['jobs|id=5']);
		useDataSecret(undefined);
		expect(await dataTokens(['jobs|id=5'])).toEqual(one);
		delete process.env.MARKLESS_DATA_SECRET;
		useDataSecret(undefined);
		const own = await dataTokens(['jobs|id=5']);
		expect(own.k).not.toBe(one.k);
		expect(own.t).not.toEqual(one.t);
	} finally {
		delete process.env.MARKLESS_DATA_SECRET;
	}
});

test('a write names what it touched only to a page holding one of its tokens, under a salt of each signal', async () => {
	const page = connect('narrow-a');
	await tick(300);
	const job5 = await dataTokens(['ledger|job=5', 'ledger|~job']);
	const job4 = await dataTokens(['ledger|job=4', 'ledger|~job']);
	const paymentOn4 = await dataTokens(['ledger', 'ledger|job=4']);
	heard({ touched: paymentOn4 });
	await tick(300);
	const first = page.at(-1)!;
	expect(first.v).toBe(changesVersion());
	expect(first.k).toBe(paymentOn4.k);
	expect(first.t).toHaveLength(4);
	expect(await touches(first, job4.t)).toBe(true);
	expect(await touches(first, job5.t)).toBe(false);
	expect(first.t!.some((sent) => paymentOn4.t.includes(sent))).toBe(false);

	heard({ touched: paymentOn4 });
	await tick(300);
	const second = page.at(-1)!;
	expect(second.p).toBe(first.v);
	expect(second.s).not.toBe(first.s);
	expect(second.t!.some((sent) => first.t!.includes(sent))).toBe(false);
});

test('a signal pads what it names to a power of two, so its length says little of how much changed', async () => {
	const page = connect('narrow-b');
	await tick(300);
	heard({ touched: await dataTokens(['a', 'b', 'c', 'd', 'e']) });
	await tick(300);
	expect(page.at(-1)!.t).toHaveLength(8);
});

test('a write that could not say what it touched makes every page ask, even beside one that could', async () => {
	const page = connect('narrow-c');
	await tick(300);
	heard({});
	await tick(300);
	expect(page.at(-1)).toEqual({ v: changesVersion(), w: expect.any(Number) });
	heard({ touched: await dataTokens(['ledger']) });
	heard({});
	await tick(300);
	expect(page.at(-1)).toEqual({ v: changesVersion(), w: expect.any(Number) });
});

test('writes merged into one signal name everything any of them touched', async () => {
	const page = connect('narrow-d');
	await tick(300);
	const jobs = await dataTokens(['jobs']);
	const sites = await dataTokens(['sites']);
	heard({ touched: jobs });
	heard({ touched: sites });
	await tick(300);
	const signal = page.at(-1)!;
	expect(await touches(signal, jobs.t)).toBe(true);
	expect(await touches(signal, sites.t)).toBe(true);
});
