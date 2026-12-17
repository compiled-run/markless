import { DurableObject, env, waitUntil } from 'cloudflare:workers';
import {
	callCoordinator,
	type Coordinator,
	type CoordinatorClass,
	type CoordinatorStub,
} from '../../coordinators.ts';

type Namespace = {
	getByName(name: string): {
		fetch(request: Request): Promise<Response>;
		call(method: string, args: readonly unknown[]): Promise<unknown>;
	};
};

/** On Cloudflare each coordinator is a Durable Object, one per key, reached through the binding the build declared. */
export function objectCoordinator(binding: string, key: string): CoordinatorStub {
	const namespace = (env as Record<string, Namespace | undefined>)[binding];
	if (!namespace)
		throw new Error(
			`The Worker has no "${binding}" binding. Deploy the wrangler.json this build wrote in .output/server.`,
		);
	const object = namespace.getByName(key);
	return {
		fetch: (request) => object.fetch(request),
		call: <T>(method: string, ...args: unknown[]) => {
			const answer = object.call(method, args);
			// A call the caller does not await still finishes after the response; inside an object there is no request to extend.
			try {
				waitUntil(answer.catch(() => {}));
			} catch {}
			return answer as Promise<T>;
		},
	};
}

/** The Durable Object class the Worker entry exports for one coordinator. */
export function coordinatorObject(Class: CoordinatorClass) {
	return class extends DurableObject {
		readonly #coordinator: Coordinator;

		constructor(ctx: DurableObjectState, objectEnv: unknown) {
			super(ctx, objectEnv);
			this.#coordinator = new Class({
				setAlarm: (at) =>
					at === null ? ctx.storage.deleteAlarm() : ctx.storage.setAlarm(at),
				getAlarm: () => ctx.storage.getAlarm(),
				storage: {
					get: (key) => ctx.storage.get(key),
					put: (key, value) => ctx.storage.put(key, value),
					delete: (key) => ctx.storage.delete(key),
				},
			});
		}

		override async fetch(request: Request): Promise<Response> {
			return this.#coordinator.fetch
				? this.#coordinator.fetch(request)
				: new Response('Not found', { status: 404 });
		}

		override async alarm(): Promise<void> {
			await this.#coordinator.alarm?.();
		}

		async call(method: string, args: readonly unknown[]): Promise<unknown> {
			return callCoordinator(this.#coordinator, method, args);
		}
	};
}
