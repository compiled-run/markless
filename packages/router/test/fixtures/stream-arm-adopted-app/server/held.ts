// Reading the environment keeps this module on the server, so the browser asks the page for its answers.
const where = process.env.HOST ? 'server' : 'unknown';
type Held = Record<string, { count: number; release: Array<() => void> }>;
const held = ((globalThis as unknown as { heldReads?: Held }).heldReads ??= {});
const of = (name: string) => (held[name] ??= { count: 0, release: [] });

/** Answers its name, how often it was asked and where, once a test posts the name to `/api/release`. */
export async function heldRead(name: string): Promise<string> {
	const entry = of(name);
	const count = ++entry.count;
	await new Promise<void>((release) => entry.release.push(release));
	return `${name} ${count} ${where}`;
}
export function releaseReads(name: string): void {
	for (const release of of(name).release.splice(0)) release();
}
