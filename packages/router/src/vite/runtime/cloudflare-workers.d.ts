// The part of the Workers runtime module cloudflare-coordinators.ts uses; the runtime provides the module itself.

interface DurableObjectState {
	readonly storage: {
		getAlarm(): Promise<number | null>;
		setAlarm(at: number): Promise<void>;
		deleteAlarm(): Promise<void>;
		get<T = unknown>(key: string): Promise<T | undefined>;
		put(key: string, value: unknown): Promise<void>;
		delete(key: string): Promise<boolean>;
	};
}

declare module 'cloudflare:workers' {
	export const env: unknown;
	export function waitUntil(promise: Promise<unknown>): void;
	export abstract class DurableObject {
		readonly ctx: DurableObjectState;
		readonly env: unknown;
		constructor(ctx: DurableObjectState, env: unknown);
		fetch?(request: Request): Promise<Response>;
		alarm?(): Promise<void>;
	}
}
