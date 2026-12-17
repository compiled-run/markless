import { DurableObject } from 'cloudflare:workers';
import { serverFetch } from 'nitro/app';
import { runTasks } from './server/run-tasks.ts';

// One object for the whole app: its alarm is set for the earliest waiting task and calls the app back when it fires.
export class TaskClock extends DurableObject {
	#held: number | null = null;

	async check(): Promise<void> {
		let next: number | null;
		try {
			next = await runTasks((request) => serverFetch(request));
		} catch (error) {
			console.error(error);
			next = Date.now() + 1_000;
		}
		const ready = next !== null && next <= Date.now();
		// A task that came ready during the run runs at once; the same answer twice means it is held elsewhere.
		if (ready && next !== this.#held) {
			this.#held = next;
			return this.check();
		}
		this.#held = ready ? next : null;
		if (next === null) await this.ctx.storage.deleteAlarm();
		else await this.ctx.storage.setAlarm(ready ? Date.now() + 1_000 : next);
	}

	override async alarm(): Promise<void> {
		await this.check();
	}
}
