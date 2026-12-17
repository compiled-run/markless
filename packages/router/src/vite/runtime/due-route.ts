import { defineHandler } from 'nitro';
import { serverFetch } from 'nitro/app';
import { heard, hearChanges } from '../../changes.ts';
import type {
	Coordinator,
	CoordinatorClass,
	CoordinatorPlace,
	CoordinatorStub,
} from '../../coordinators.ts';
import { runRequestFile, type RequestFileHandler } from './request-handler.ts';

/** The header only the deploy target's own call to the due route carries; its value never leaves the process. */
export const WAKE_HEADER = 'x-markless-wake';

// Api files and the server entry are separate bundles in one process or isolate, so the secret lives on globalThis.
const WAKE_SECRET = Symbol.for('@markless/router/wake-secret');

function wakeSecret(): string {
	const scope = globalThis as { [WAKE_SECRET]?: string };
	return (scope[WAKE_SECRET] ??= crypto.randomUUID() + crypto.randomUUID());
}

function sameText(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let differs = 0;
	for (let index = 0; index < a.length; index++)
		differs |= a.charCodeAt(index) ^ b.charCodeAt(index);
	return differs === 0;
}

/** The due route's default export, as the route Nitro runs: only the deploy target's own call reaches it; any other request finds nothing. */
export function dueRouteHandler(handler: RequestFileHandler) {
	return defineHandler((event) => {
		const marker = (event as { readonly req?: Request }).req?.headers.get(WAKE_HEADER);
		if (!marker || !sameText(marker, wakeSecret()))
			return new Response('Not found', {
				status: 404,
				headers: { 'content-type': 'text/plain; charset=utf-8' },
			});
		return runRequestFile(handler, event as never);
	});
}

// Work still due right after a run is held by another server's row lock (or past the run's own cap); asking again at once would spin.
const HELD_MS = 1_000;
const FAILED_FIRST_MS = 1_000;
const FAILED_MOST_MS = 60_000;
// setTimeout fires at once past 2^31 - 1 ms; a later time is asked about again at that bound.
const LONGEST_WAIT_MS = 2 ** 31 - 1;

/** What the due route's JSON `nextDue` may be: a time, an ISO date a `Date` became, or nothing due. */
export function readNextDue(body: unknown): number | null | undefined {
	if (!body || typeof body !== 'object' || !('nextDue' in body)) return undefined;
	const value = (body as { readonly nextDue: unknown }).nextDue;
	if (value === null) return null;
	const time =
		typeof value === 'number'
			? value
			: typeof value === 'string'
				? Date.parse(value)
				: Number.NaN;
	return Number.isFinite(time) ? time : undefined;
}

/**
 * The coordinator that calls the app's due route: when it is made (the server starts), at the time the route last
 * said work is next due, and after any write the framework ran. The route's own table stays the only record of what
 * is due, so a lost or stale wake heals at the next call. Calls never overlap; calls asked for during one share one more.
 */
export function dueWaker(
	route: string,
	report: (error: unknown) => void = (error) => console.error(error),
): CoordinatorClass {
	return class DueWaker implements Coordinator {
		readonly #place: CoordinatorPlace;
		#running: Promise<void> | undefined;
		#again = false;
		#failedFor = FAILED_FIRST_MS;
		#stillDue: number | undefined;

		constructor(place: CoordinatorPlace) {
			this.#place = place;
			void this.ask();
		}

		alarm(): Promise<void> {
			return this.ask();
		}

		/** A write the framework ran may have added earlier work. */
		rearm(): Promise<void> {
			return this.ask();
		}

		ask(): Promise<void> {
			if (this.#running) {
				this.#again = true;
				return this.#running;
			}
			const running = (async () => {
				do {
					this.#again = false;
					await this.#callOnce();
				} while (this.#again);
			})();
			this.#running = running.finally(() => {
				this.#running = undefined;
			});
			return this.#running;
		}

		async #callOnce(): Promise<void> {
			let next: number | null | undefined;
			try {
				next = await this.#call();
			} catch (error) {
				report(error);
				const wait = this.#failedFor;
				this.#failedFor = Math.min(wait * 2, FAILED_MOST_MS);
				return this.#place.setAlarm(Date.now() + wait);
			}
			this.#failedFor = FAILED_FIRST_MS;
			const now = Date.now();
			if (next !== null && next <= now && next !== this.#stillDue) {
				// Work that came due during the run: call again at once; the same answer again means someone else holds it.
				this.#stillDue = next;
				this.#again = true;
				return;
			}
			const held = next !== null && next <= now;
			if (!held) this.#stillDue = undefined;
			if (next === null) return this.#place.setAlarm(null);
			await this.#place.setAlarm(
				Math.min(held ? now + HELD_MS : next, now + LONGEST_WAIT_MS),
			);
		}

		async #call(): Promise<number | null> {
			const response = await serverFetch(route, {
				method: 'POST',
				headers: { [WAKE_HEADER]: wakeSecret() },
			});
			if (!response.ok)
				throw new Error(
					`Markless Router: the due route ${route} answered ${response.status}; it must be a POST api/ route that answers 200.`,
				);
			// The route ran as an ordinary write, so open pages ask again for what they show.
			heard({ dueRoute: true });
			const next = readNextDue(await response.json().catch(() => undefined));
			if (next === undefined)
				throw new TypeError(
					`Markless Router: the due route ${route} must answer JSON with nextDue: the time work is next due (a Date or milliseconds), or null when none is waiting.`,
				);
			return next;
		}
	};
}

type RequestHooks = { readonly hooks?: { hook(name: 'request', handler: () => void): unknown } };

/**
 * After every write the framework runs (other than the due route's own), the due coordinator calls the route again.
 * It starts listening at the first request, since a Worker allows no timers or random values outside one.
 */
export function rearmOnWrites(app: RequestHooks, due: () => CoordinatorStub): void {
	let listening = false;
	app.hooks?.hook('request', () => {
		if (listening) return;
		listening = true;
		hearChanges((change) => {
			if (change.dueRoute) return;
			void due()
				.call('rearm')
				.catch((error: unknown) => console.error(error));
		});
	});
}
