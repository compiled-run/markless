import { listRows } from './rows.ts';

const runs: Record<string, number> = {};

// Reads its answer first and sends it late, so a save made meanwhile is not in it.
export async function slowRead(name: string): Promise<string> {
	const run = (runs[name] = (runs[name] ?? 0) + 1);
	const saved = (await listRows()).length;
	await new Promise((resolve) => setTimeout(resolve, 1200));
	return `${name}: run ${run}, ${saved} saved`;
}

export function resetSlowReads(): void {
	for (const name of Object.keys(runs)) delete runs[name];
}
