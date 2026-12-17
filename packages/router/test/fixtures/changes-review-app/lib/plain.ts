export async function loadPlainCard(origin: string): Promise<{ link: string; total: number }> {
	if (import.meta.env.SSR) return (await import('../server/board.ts')).plainCard(origin);
	return (await (await fetch('/api/card')).json()) as { link: string; total: number };
}
