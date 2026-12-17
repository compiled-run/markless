export async function loadPayroll(): Promise<{ total: number }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).payroll();
	return (await (await fetch('/api/payroll')).json()) as { total: number };
}

export async function loadBalance(): Promise<{ user: string; total: number }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).balance();
	return (await (await fetch('/api/balance')).json()) as { user: string; total: number };
}

export async function loadBoard(page: string): Promise<{ page: string; viewer: string; writes: number }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).board(page);
	return (await (await fetch(`/api/board?page=${page}`)).json()) as { page: string; viewer: string; writes: number };
}

export async function loadJob(id: string): Promise<{ id: string; owner: string; notes: string }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).job(id);
	return (await (await fetch(`/api/job/${id}`)).json()) as { id: string; owner: string; notes: string };
}
