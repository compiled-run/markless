import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { CoordinatorPlace } from '../src/coordinators.ts';

const answers: Array<() => Response | Promise<Response>> = [];
const calls: Request[] = [];
vi.mock('nitro/app', () => ({
	serverFetch: async (path: string, init: RequestInit) => {
		calls.push(new Request(`http://app${path}`, init));
		const next = answers.shift();
		if (!next) throw new Error('no answer queued');
		return next();
	},
}));

const { dueWaker, readNextDue, WAKE_HEADER } = await import('../src/vite/runtime/due-route.ts');

function place() {
	const alarms: Array<number | null> = [];
	const value: CoordinatorPlace = {
		setAlarm: async (at) => void alarms.push(at),
		getAlarm: async () => alarms.at(-1) ?? null,
		storage: { get: async () => undefined, put: async () => {}, delete: async () => false },
	};
	return { value, alarms };
}

const json = (body: unknown) => () => Response.json(body);
const settle = () => new Promise((done) => setTimeout(done, 0));

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(1_000_000);
	answers.length = 0;
	calls.length = 0;
});
afterEach(() => vi.useRealTimers());

test('the answer a route gives is read as a time, an ISO date, null, or not an answer', () => {
	expect(readNextDue({ nextDue: 5 })).toBe(5);
	expect(readNextDue(JSON.parse(JSON.stringify({ nextDue: new Date(7) })))).toBe(7);
	expect(readNextDue({ nextDue: null })).toBeNull();
	expect(readNextDue({ next: 5 })).toBeUndefined();
	expect(readNextDue({ nextDue: 'soon' })).toBeUndefined();
	expect(readNextDue(undefined)).toBeUndefined();
});

test('made, it calls the route with the wake header and arms the time the route answers', async () => {
	answers.push(json({ nextDue: 1_005_000 }));
	const { value, alarms } = place();
	new (dueWaker('/api/due'))(value);
	await settle();
	expect(calls).toHaveLength(1);
	expect(calls[0]!.method).toBe('POST');
	expect(calls[0]!.headers.get(WAKE_HEADER)).toMatch(/^[\w-]{72}$/);
	expect(alarms).toEqual([1_005_000]);
});

test('calls asked for during one share one more call', async () => {
	let release!: () => void;
	answers.push(
		() =>
			new Promise<Response>(
				(done) => (release = () => done(Response.json({ nextDue: null }))),
			),
	);
	answers.push(json({ nextDue: 1_002_000 }));
	const { value, alarms } = place();
	const waker = new (dueWaker('/api/due'))(value) as unknown as { rearm(): Promise<void> };
	await settle();
	void waker.rearm();
	void waker.rearm();
	const last = waker.rearm();
	release();
	await last;
	expect(calls).toHaveLength(2);
	expect(alarms).toEqual([null, 1_002_000]);
});

test('work still due after a run is asked about once more at once, then held a second when the answer repeats', async () => {
	answers.push(json({ nextDue: 999_000 }), json({ nextDue: 999_000 }));
	const { value, alarms } = place();
	new (dueWaker('/api/due'))(value);
	while (alarms.length === 0) await settle();
	expect(calls).toHaveLength(2);
	expect(alarms).toEqual([1_001_000]);
});

test('a route that fails or answers without nextDue is reported and asked again later, doubling the wait', async () => {
	const reported: unknown[] = [];
	answers.push(
		() => new Response('down', { status: 500 }),
		json({ ran: 1 }),
		json({ nextDue: null }),
	);
	const { value, alarms } = place();
	const waker = new (dueWaker('/api/due', (error) => reported.push(error)))(value) as unknown as {
		alarm(): Promise<void>;
	};
	await settle();
	await waker.alarm();
	await waker.alarm();
	expect(alarms).toEqual([1_001_000, 1_002_000, null]);
	expect(String(reported[0])).toContain('/api/due answered 500');
	expect(String(reported[1])).toContain('must answer JSON with nextDue');
});

test('a time further out than a timer can wait is asked about again at the bound', async () => {
	answers.push(json({ nextDue: 1_000_000 + 40 * 24 * 3600 * 1000 }));
	const { value, alarms } = place();
	new (dueWaker('/api/due'))(value);
	await settle();
	expect(alarms).toEqual([1_000_000 + 2 ** 31 - 1]);
});
