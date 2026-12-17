export async function loadBoard(page: string): Promise<{ page: string; viewer: string; writes: number }> {
	if (import.meta.env.SSR) return (await import('../server/board.ts')).board(page);
	return (await (await fetch(`/api/board?page=${page}`)).json()) as { page: string; viewer: string; writes: number };
}
