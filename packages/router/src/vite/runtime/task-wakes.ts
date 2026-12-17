/** What a task file's `nextRun` export answers: when the task next has work, or nothing when none is waiting. */
export type NextRunTime = Date | number | null | undefined;

/** A task file that says when it next has work. */
export type WakingTask = { readonly nextRun: () => NextRunTime | Promise<NextRunTime> };

/** Each waking task by its Nitro task name, loaded from the page server's build. */
export type WakingTasks = Readonly<Record<string, () => Promise<WakingTask>>>;

/** The one timer a deploy target provides: wake at this time, or never. */
export type WakeTimer = { readonly set: (at: number | null) => void | Promise<void> };

export type TaskWakes = {
	/** Reads every task's next run from the app's store and arms the timer for the earliest. */
	readonly recompute: () => Promise<void>;
	/** Runs each task whose time has come, then arms the timer for the next. */
	readonly fire: () => Promise<void>;
};

// Work still due at the time a run just took is held by someone else; looking again at once would spin.
const HELD_MS = 1_000;
const FAILED_FIRST_MS = 1_000;
const FAILED_MOST_MS = 60_000;

/**
 * Wakes each task at the time its own `nextRun` reads from the app's store, so the store stays the only record of
 * what is due: a lost or stale wake heals at the next read. Reads and runs never overlap.
 */
export function taskWakes(
	tasks: WakingTasks,
	timer: WakeTimer,
	run: (name: string) => Promise<unknown>,
	report: (error: unknown) => void = (error) => console.error(error),
): TaskWakes {
	const due = new Map<string, number>();
	const stored = new Map<string, number | null>();
	const failedFor = new Map<string, number>();
	const held = new Set<string>();
	let chain: Promise<void> = Promise.resolve();
	let waiting: Promise<void> | undefined;

	const serial = (work: () => Promise<void>) => {
		const next = chain.then(work);
		chain = next.catch(report);
		return next;
	};

	async function read(name: string): Promise<number | null> {
		const value = await (await tasks[name]!()).nextRun();
		if (value === null || value === undefined) return null;
		const time = value instanceof Date ? value.getTime() : value;
		if (!Number.isFinite(time))
			throw new TypeError(
				`Markless Router: task "${name}" nextRun() answered ${String(value)}, not a time.`,
			);
		return time;
	}

	async function settle(name: string, ran = false): Promise<void> {
		const before = stored.get(name);
		let time: number | null;
		try {
			time = await read(name);
		} catch (error) {
			report(error);
			const wait = failedFor.get(name) ?? FAILED_FIRST_MS;
			failedFor.set(name, Math.min(wait * 2, FAILED_MOST_MS));
			due.set(name, Date.now() + wait);
			return;
		}
		failedFor.delete(name);
		stored.set(name, time);
		const stuck = time !== null && time === before && time <= Date.now();
		if (stuck && ran) {
			held.add(name);
			due.set(name, Date.now() + HELD_MS);
			return;
		}
		// A read the run's own change caused sees the same held work; only a new answer ends the wait.
		if (stuck && held.has(name)) return;
		held.delete(name);
		if (time === null) due.delete(name);
		else due.set(name, time);
	}

	const arm = () => {
		const times = [...due.values()];
		return timer.set(times.length > 0 ? Math.min(...times) : null);
	};

	return {
		recompute() {
			return (waiting ??= serial(async () => {
				waiting = undefined;
				for (const name of Object.keys(tasks)) await settle(name);
				await arm();
			}));
		},
		fire() {
			return serial(async () => {
				const now = Date.now();
				const ran = new Set<string>();
				for (const [name, time] of due) {
					if (time > now) continue;
					ran.add(name);
					try {
						await run(name);
					} catch (error) {
						report(error);
					}
				}
				// A run can add or move another task's work as well as its own.
				for (const name of Object.keys(tasks)) await settle(name, ran.has(name));
				await arm();
			});
		},
	};
}
