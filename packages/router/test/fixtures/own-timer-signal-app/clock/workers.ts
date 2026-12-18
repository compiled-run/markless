import { env } from 'cloudflare:workers';

type Tokens = { module: string; isolate: string };
type Clock = { getByName(name: string): { arm(ms: number): Promise<void>; tokens(): Promise<Tokens> } };

// A Worker keeps no timer: the app's own Durable Object holds the alarm.
export async function arm(ms: number): Promise<void> {
	await (env as unknown as { CLOCK: Clock }).CLOCK.getByName('app').arm(ms);
}

export async function objectTokens(): Promise<Tokens> {
	return await (env as unknown as { CLOCK: Clock }).CLOCK.getByName('app').tokens();
}
