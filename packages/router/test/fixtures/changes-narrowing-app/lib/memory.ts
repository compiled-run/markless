export async function loadCards(id: string): Promise<string[]> {
	if (import.meta.env.SSR) return (await import('../server/boards.ts')).cards(id);
	return (await (await fetch(`/api/boards/${id}`)).json()) as string[];
}

export async function loadProfile(): Promise<string> {
	if (import.meta.env.SSR) return (await import('../server/profile.ts')).profileName();
	return (await (await fetch('/api/profile')).json()) as string;
}
