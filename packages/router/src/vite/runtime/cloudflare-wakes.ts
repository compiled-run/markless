import { hearChanges } from '../../changes.ts';
import { taskWakes, type TaskWakes, type WakingTasks } from './task-wakes.ts';

// Nitro's cloudflare-durable entry exports its object under this name and reaches it through a binding of the same name.
const OBJECT_BINDING = '$DurableObject';
// One instance of that class holds the wakes; Nitro's own instance of it never arms them.
const WAKES_INSTANCE = 'markless-task-wakes';

type ObjectId = { equals(other: ObjectId): boolean };
type Namespace = {
	idFromName(name: string): ObjectId;
	get(id: ObjectId): { wake(): Promise<void> };
};
type ObjectState = {
	readonly id: ObjectId;
	readonly storage: {
		setAlarm(at: number): Promise<void>;
		deleteAlarm(): Promise<void>;
		getAlarm(): Promise<number | null>;
	};
	blockConcurrencyWhile<T>(work: () => Promise<T>): Promise<T>;
};
type Env = Readonly<Record<string, unknown>>;
type ObjectClass = new (state: never, env: never) => { alarm?(...args: unknown[]): unknown };

const wakesObject = (env: Env | undefined) => {
	const namespace = env?.[OBJECT_BINDING] as Namespace | undefined;
	return namespace?.get(namespace.idFromName(WAKES_INSTANCE));
};

/**
 * Nitro's object class with the wakes: its one instance keeps the earliest next run as its alarm, which outlives a
 * restart, and reads every task's next run again each time it starts, so an alarm that was lost heals.
 */
export function wakingObject<Base extends ObjectClass>(
	Base: Base,
	tasks: WakingTasks,
	run: (name: string) => Promise<unknown>,
): Base {
	// @ts-expect-error: a mixin's constructor takes the base's own arguments.
	return class WakingObject extends Base {
		readonly #wakes: TaskWakes | undefined;

		constructor(state: ObjectState, env: Env) {
			super(state as never, env as never);
			const namespace = env[OBJECT_BINDING] as Namespace | undefined;
			if (!namespace || !state.id.equals(namespace.idFromName(WAKES_INSTANCE))) return;
			this.#wakes = taskWakes(
				tasks,
				{
					async set(at) {
						if (at === null) return state.storage.deleteAlarm();
						if ((await state.storage.getAlarm()) !== at)
							await state.storage.setAlarm(at);
					},
				},
				run,
			);
			const wakes = this.#wakes;
			void state.blockConcurrencyWhile(() => wakes.recompute());
		}

		/** Reads every task's next run again; a write in a Worker calls it. */
		wake(): Promise<void> {
			return this.#wakes?.recompute() ?? Promise.resolve();
		}

		async alarm(...args: unknown[]): Promise<unknown> {
			await this.#wakes?.fire();
			return super.alarm?.(...args);
		}
	};
}

/** What `cloudflare:workers` gives the Worker: its bindings, and a way to finish work after the answer is sent. */
export type WorkerPlatform = {
	readonly env: Env;
	waitUntil(promise: Promise<unknown>): void;
};

/**
 * After every change this isolate hears (a write an api/ route ran, a task that finished), the wakes object reads each
 * task's next run again. The call goes through the object even from its own isolate, so its storage is only ever
 * touched inside its own requests.
 */
export function wakeOnChanges(platform: WorkerPlatform): void {
	hearChanges(() => {
		const object = wakesObject(platform.env);
		if (object)
			platform.waitUntil(object.wake().catch((error: unknown) => console.error(error)));
	});
}

let isolateWoke = false;

/** A Worker isolate's first request asks the wakes object to read again, so an alarm lost while nothing ran heals. */
export function wakeOnIsolateStart(
	env: Env | undefined,
	context: { waitUntil(promise: Promise<unknown>): void },
): void {
	if (isolateWoke) return;
	const object = wakesObject(env);
	if (!object) return;
	isolateWoke = true;
	context.waitUntil(object.wake().catch((error: unknown) => console.error(error)));
}
