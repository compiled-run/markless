import { appendFileSync } from 'node:fs';

export function note(line: string): void {
	appendFileSync(process.env.LIFECYCLE_LOG!, `${line}\n`);
}

// A stand-in for a connection pool: its open timer keeps the process alive until close() runs.
const scope = globalThis as { poolInstances?: number };
export const instance = (scope.poolInstances = (scope.poolInstances ?? 0) + 1);
const connection = setInterval(() => {}, 60_000);

export function closePool(): void {
	clearInterval(connection);
	note(`closed pool ${instance}`);
}
