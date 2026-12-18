// The compiles of each source still running, which an edit waits out before it drops the source's claims.
type RunningCompiles = {
	count: number;
	readonly finished: Promise<void>;
	readonly markFinished: () => void;
};

export class RunningSourceCompiles {
	readonly #bySource = new Map<string, RunningCompiles>();

	start(source: string): void {
		const running = this.#bySource.get(source);
		if (running) {
			running.count += 1;
			return;
		}
		let markFinished!: () => void;
		const finished = new Promise<void>((resolve) => (markFinished = resolve));
		this.#bySource.set(source, { count: 1, finished, markFinished });
	}

	finish(source: string): void {
		const running = this.#bySource.get(source);
		if (!running) return;
		running.count -= 1;
		if (running.count > 0) return;
		this.#bySource.delete(source);
		running.markFinished();
	}

	has(source: string): boolean {
		return this.#bySource.has(source);
	}

	// Compiles that start while this waits are waited for too: they may also have read the replaced text.
	async settled(source: string): Promise<void> {
		let running = this.#bySource.get(source);
		while (running) {
			await running.finished;
			running = this.#bySource.get(source);
		}
	}
}
