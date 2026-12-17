export async function loadJob(id: string): Promise<{ title: string; total: number }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).job(id);
	return (await (await fetch(`/api/jobs/${id}`)).json()) as { title: string; total: number };
}
