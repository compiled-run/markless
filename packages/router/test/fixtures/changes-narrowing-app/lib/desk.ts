export async function loadTally(): Promise<number> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).tally();
	return (await (await fetch('/api/tally')).json()) as number;
}

export async function loadOwner(id: string): Promise<string> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).owner(id);
	return (await (await fetch(`/api/jobs/${id}/owner`)).json()) as string;
}
