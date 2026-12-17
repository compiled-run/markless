// A coordinator is one instance of a framework feature's state for the whole app, however many servers answer requests.

/** What the place a coordinator runs in gives it. */
export interface CoordinatorPlace {
	/** Wakes the coordinator's `alarm()` at this time in milliseconds since the epoch; `null` clears it. A coordinator has one alarm. */
	setAlarm(at: number | null): Promise<void>;
	/** The time the alarm is set for, or `null`. */
	getAlarm(): Promise<number | null>;
	/** Values kept for this coordinator: across its restarts where the target persists them, for the process's life otherwise. */
	readonly storage: CoordinatorStorage;
}

export interface CoordinatorStorage {
	get<T = unknown>(key: string): Promise<T | undefined>;
	put(key: string, value: unknown): Promise<void>;
	delete(key: string): Promise<boolean>;
}

/** A coordinator a feature contributes; the build makes one per name and key, and calls its methods through `call`. */
export interface Coordinator {
	fetch?(request: Request): Response | Promise<Response>;
	alarm?(): void | Promise<void>;
}

export type CoordinatorClass = new (place: CoordinatorPlace) => Coordinator;

/** The way request code reaches a coordinator, wherever it runs. */
export interface CoordinatorStub {
	fetch(request: Request): Promise<Response>;
	call<T = unknown>(method: string, ...args: unknown[]): Promise<T>;
}

/** The key a feature uses when the app needs one coordinator of that name. */
export const APP_COORDINATOR_KEY = 'app';

export function callCoordinator(
	coordinator: Coordinator,
	method: string,
	args: readonly unknown[],
): unknown {
	const own = (coordinator as unknown as Record<string, unknown>)[method];
	if (typeof own !== 'function')
		throw new TypeError(`This coordinator has no method "${method}".`);
	return (own as (...args: unknown[]) => unknown).apply(coordinator, [...args]);
}
