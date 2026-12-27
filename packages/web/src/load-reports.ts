/** What a server render tells its host about values that fail to load. */
export type LoadReports = {
	/** A value's load threw; a value that only reads a failed one is not reported again. */
	readonly loadFailed: (error: unknown) => void;
	/** A @try without @catch took a failure, so the page shows nothing in its place. */
	readonly loadUncaught: (error: unknown) => void;
};

type LoadRun = { readonly promise?: Promise<unknown> };

/** The request's table of runs, which tells the host of each run that fails; a visitor who left cancels theirs, which is no failure. */
export function reportedRuns<Run extends LoadRun>(
	reports: LoadReports | undefined,
	signal?: AbortSignal,
): Map<string, Run> {
	return reports ? new ReportedRuns<Run>(reports, signal) : new Map();
}

class ReportedRuns<Run extends LoadRun> extends Map<string, Run> {
	readonly #reports: LoadReports;
	readonly #signal: AbortSignal | undefined;
	readonly #reported = new Set<unknown>();

	constructor(reports: LoadReports, signal: AbortSignal | undefined) {
		super();
		this.#reports = reports;
		this.#signal = signal;
	}

	override set(graphNodeId: string, run: Run): this {
		// A run is filed before it starts.
		queueMicrotask(() => void run.promise?.then((settled) => this.#report(settled)));
		return super.set(graphNodeId, run);
	}

	#report(settled: unknown): void {
		const { status, error } = settled as { readonly status?: string; readonly error?: unknown };
		if (status !== 'rejected' || this.#signal?.aborted || this.#reported.has(error)) return;
		this.#reported.add(error);
		this.#reports.loadFailed(error);
	}
}
