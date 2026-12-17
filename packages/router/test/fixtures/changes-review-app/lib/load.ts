export async function loadPayroll(): Promise<{ total: number }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).payroll();
	return (await (await fetch('/api/payroll')).json()) as { total: number };
}

export async function loadBalance(): Promise<{ user: string; total: number }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).balance();
	return (await (await fetch('/api/balance')).json()) as { user: string; total: number };
}

export async function loadJob(id: string): Promise<{ id: string; owner: string; notes: string }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).job(id);
	return (await (await fetch(`/api/job/${id}`)).json()) as { id: string; owner: string; notes: string };
}

export async function loadProfile(): Promise<{ name: string; passwordHash: string }> {
	if (import.meta.env.SSR) return (await import('../server/ledger.ts')).profile();
	return (await (await fetch('/api/profile')).json()) as { name: string; passwordHash: string };
}

export async function loadCard(origin: string): Promise<{ link: string; total: number }> {
	if (import.meta.env.SSR) return { link: `${origin}/board`, total: (await import('../server/ledger.ts')).payroll().total };
	return (await (await fetch('/api/card')).json()) as { link: string; total: number };
}
