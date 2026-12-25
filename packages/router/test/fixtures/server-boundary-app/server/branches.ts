import { listRows } from './rows.ts';

let secretRuns = 0;

export async function savedRows(name: string): Promise<string> {
	return `${name}: ${(await listRows()).length} saved`;
}

export async function secretRun(): Promise<string> {
	secretRuns += 1;
	return `secret: run ${secretRuns}`;
}

export function resetBranches(): void {
	secretRuns = 0;
}
