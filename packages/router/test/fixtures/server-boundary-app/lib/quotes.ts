export async function loadQuoteTotal(jobs: number): Promise<number> {
	if (import.meta.env.SSR) {
		const { quoteTotal } = await import('../server/vendors.ts');
		return quoteTotal(jobs);
	}
	const response = await fetch(`/api/quote?jobs=${jobs}`);
	return (await response.json()).total;
}
