import {
	callCoordinator,
	type Coordinator,
	type CoordinatorClass,
	type CoordinatorPlace,
	type CoordinatorStub,
} from '../../coordinators.ts';

// Api files and the page server entry are separate bundles in one process, so the coordinators live on globalThis.
const PROCESS_COORDINATORS = Symbol.for('@markless/router/coordinators');

// setTimeout fires at once for a delay past 2^31 - 1 ms.
const LONGEST_TIMEOUT_MS = 2 ** 31 - 1;

type Made = { readonly coordinator: Coordinator; readonly stub: CoordinatorStub; readonly stop: () => void };

function made(): Map<string, Made> {
	const scope = globalThis as { [PROCESS_COORDINATORS]?: Map<string, Made> };
	return (scope[PROCESS_COORDINATORS] ??= new Map());
}

function processPlace(wake: () => Coordinator): CoordinatorPlace & { stop(): void } {
	let at: number | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let stopped = false;
	const kept = new Map<string, unknown>();
	return {
		storage: {
			get: async <T>(key: string) => kept.get(key) as T | undefined,
			put: async (key, value) => void kept.set(key, value),
			delete: async (key) => kept.delete(key),
		},
		stop() {
			stopped = true;
			clearTimeout(timer);
		},
		async setAlarm(next) {
			clearTimeout(timer);
			at = next;
			if (next === null || stopped) return;
			timer = setTimeout(
				() => {
					// A time past the longest timeout is reached in hops.
					if (Date.now() < next) return void this.setAlarm(next);
					at = null;
					void Promise.resolve(wake().alarm?.()).catch((error: unknown) =>
						console.error(error),
					);
				},
				Math.min(Math.max(0, next - Date.now()), LONGEST_TIMEOUT_MS),
			);
			// A pending wake never keeps a stopping server alive.
			(timer as { unref?: () => void }).unref?.();
		},
		async getAlarm() {
			return at;
		},
	};
}

/** A server that is one process holds each coordinator in memory. */
export function processCoordinator(
	name: string,
	key: string,
	Class: CoordinatorClass,
): CoordinatorStub {
	const id = `${name}/${key}`;
	const known = made().get(id);
	if (known) return known.stub;
	let coordinator: Coordinator | undefined;
	const place = processPlace(() => coordinator!);
	coordinator = new Class(place);
	const stub: CoordinatorStub = {
		fetch: async (request) =>
			coordinator.fetch
				? coordinator.fetch(request)
				: new Response('Not found', { status: 404 }),
		call: async <T>(method: string, ...args: unknown[]) =>
			(await callCoordinator(coordinator, method, args)) as T,
	};
	made().set(id, { coordinator, stub, stop: place.stop });
	return stub;
}

/** A stopping server wakes no coordinator again. */
export function stopProcessCoordinators(): void {
	for (const entry of made().values()) entry.stop();
}
