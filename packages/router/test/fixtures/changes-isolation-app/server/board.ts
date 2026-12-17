// The board reads the shared ledger and never the request: what it answers cannot differ between visitors.
const ledger = globalThis as { isolationLedger?: { writes: number }; isolationBoardRuns?: Record<string, number> };
const boardRuns = (ledger.isolationBoardRuns ??= {});

/** How many times each board page's load ran on this server. */
export function runsOf(page: string): number {
	return boardRuns[page] ?? 0;
}

export function board(page: string) {
	boardRuns[page] = (boardRuns[page] ?? 0) + 1;
	return { page, viewer: 'everyone', writes: ledger.isolationLedger?.writes ?? 0 };
}
