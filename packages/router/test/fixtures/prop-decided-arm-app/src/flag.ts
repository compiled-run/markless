export async function loadFlag(): Promise<{ readonly open: boolean }> {
	if (import.meta.env.SSR) {
		const { readFlag } = await import('../server/flag.ts');
		return readFlag();
	}
	const response = await fetch('/api/flag');
	return response.json();
}
