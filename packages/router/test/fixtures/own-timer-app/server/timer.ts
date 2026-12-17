// Node fires a setTimeout longer than this (about 24.8 days) at once, so a later time is reached in steps.
const LONGEST_MS = 2 ** 31 - 1;
// A task still ready after a second run is held by another server or failed: look again shortly, not at once.
const AGAIN_MS = 1_000;

/** One timer for the earliest waiting task. `run` runs what is ready and returns when the next task is, or null. */
export function startTimer(
	run: () => Promise<number | null>,
	onError: (error: unknown) => void = (error) => console.error(error),
) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let running: Promise<void> | undefined;
	let again = false;
	let held: number | null = null;

	function sleepUntil(at: number | null) {
		clearTimeout(timer);
		if (at === null) return;
		const wait = at - Date.now();
		timer = setTimeout(check, wait > 0 ? Math.min(wait, LONGEST_MS) : AGAIN_MS);
		timer.unref?.();
	}

	// Checks asked for while one runs share one more, so a burst of writes costs two runs.
	function check(): Promise<void> {
		if (running) {
			again = true;
			return running;
		}
		running = (async () => {
			do {
				again = false;
				try {
					const next = await run();
					const ready = next !== null && next <= Date.now();
					// A task that came ready during the run runs at once; the same answer twice means it is held elsewhere.
					if (ready && next !== held) again = true;
					else sleepUntil(next);
					held = ready ? next : null;
				} catch (error) {
					onError(error);
					sleepUntil(Date.now() + AGAIN_MS);
				}
			} while (again);
		})().finally(() => (running = undefined));
		return running;
	}

	void check();
	return { check, stop: () => clearTimeout(timer) };
}
