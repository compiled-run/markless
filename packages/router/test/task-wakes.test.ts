import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { taskWakes, type NextRunTime } from '../src/vite/runtime/task-wakes.ts';
import { noWakesMessage } from '../src/vite/nitro-task-wakes.ts';

beforeEach(() => {
	vi.useFakeTimers({ now: 1_000_000 });
});

afterEach(() => {
	vi.useRealTimers();
});

function harness(answers: Record<string, () => NextRunTime | Promise<NextRunTime>>) {
	const armed: (number | null)[] = [];
	const ran: string[] = [];
	const errors: unknown[] = [];
	const tasks = Object.fromEntries(
		Object.entries(answers).map(([name, nextRun]) => [name, async () => ({ nextRun })]),
	);
	const wakes = taskWakes(
		tasks,
		{ set: (at) => void armed.push(at) },
		async (name) => void ran.push(name),
		(error) => void errors.push(error),
	);
	return { wakes, armed, ran, errors };
}

test('the timer is armed for the earliest next run of all waking tasks, and cleared when none has work', async () => {
	let deadlines: NextRunTime = new Date(1_005_000);
	const { wakes, armed } = harness({ deadlines: () => deadlines, reminders: () => 1_003_000 });
	await wakes.recompute();
	expect(armed).toEqual([1_003_000]);
	deadlines = null;
	const quiet = harness({ deadlines: () => deadlines });
	await quiet.wakes.recompute();
	expect(quiet.armed).toEqual([null]);
});

test('a wake runs only the tasks whose time has come, then arms for what is next', async () => {
	let deadlines: NextRunTime = 1_000_000;
	const { wakes, armed, ran } = harness({
		deadlines: () => deadlines,
		reminders: () => 1_009_000,
	});
	await wakes.recompute();
	deadlines = 1_004_000;
	await wakes.fire();
	expect(ran).toEqual(['deadlines']);
	expect(armed.at(-1)).toBe(1_004_000);
});

test("a run that adds another task's work arms for it as well", async () => {
	let reminders: NextRunTime = null;
	const { wakes, armed } = harness({
		deadlines: () => (reminders === null ? 1_000_000 : null),
		reminders: () => reminders,
	});
	await wakes.recompute();
	reminders = 1_002_000;
	await wakes.fire();
	expect(armed.at(-1)).toBe(1_002_000);
});

test('work still due at the same time after a run is held by someone else, so the next look is a second later', async () => {
	const { wakes, armed, ran } = harness({ deadlines: () => 1_000_000 });
	await wakes.recompute();
	await wakes.fire();
	expect(ran).toEqual(['deadlines']);
	expect(armed.at(-1)).toBe(1_001_000);
});

test('the change a held run reports does not cut its wait short, and new work does', async () => {
	let deadlines: NextRunTime = 1_000_000;
	const { wakes, armed } = harness({ deadlines: () => deadlines });
	await wakes.recompute();
	await wakes.fire();
	await wakes.recompute();
	expect(armed.at(-1)).toBe(1_001_000);
	deadlines = 999_000;
	await wakes.recompute();
	expect(armed.at(-1)).toBe(999_000);
});

test('a next run that cannot be read is tried again later, waiting longer each time', async () => {
	const { wakes, armed, errors } = harness({
		deadlines: () => {
			throw new Error('store is down');
		},
	});
	await wakes.recompute();
	await wakes.recompute();
	expect(errors).toHaveLength(2);
	expect(armed).toEqual([1_001_000, 1_002_000]);
});

test('an answer that is not a time is reported, not armed', async () => {
	const { wakes, errors } = harness({ deadlines: () => Number.NaN });
	await wakes.recompute();
	expect(String(errors[0])).toContain('nextRun() answered NaN');
});

test('writes that arrive while a read runs share one more read', async () => {
	let reads = 0;
	let release = () => {};
	const { wakes } = harness({
		deadlines: () => {
			reads++;
			return reads === 1
				? new Promise<NextRunTime>((done) => (release = () => done(null)))
				: null;
		},
	});
	const first = wakes.recompute();
	await vi.advanceTimersByTimeAsync(0);
	const writes = [wakes.recompute(), wakes.recompute(), wakes.recompute()];
	release();
	await Promise.all([first, ...writes]);
	expect(reads).toBe(2);
});

test('a target with no way to wake at a time names the tasks that need one', () => {
	expect(noWakesMessage('vercel', new Map([['deadlines', '/app/tasks/deadlines.ts']]))).toBe(
		'Markless Router: /app/tasks/deadlines.ts exports nextRun, and the vercel target has no way to wake the app at a time. Build for a long-lived server (node, bun, deno-server) or cloudflare-durable.',
	);
});
