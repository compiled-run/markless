// The public board's figures, read from the shared ledger without the request: nothing here can tell visitors apart.
const runs = globalThis as { plainCardRuns?: number; isolationLedger?: { writes: number } };

export function plainCard(origin: string) {
	runs.plainCardRuns = (runs.plainCardRuns ?? 0) + 1;
	return { link: `${origin}/board`, total: 9000 + (runs.isolationLedger?.writes ?? 0) };
}

export function plainCardRuns(): number {
	return runs.plainCardRuns ?? 0;
}
