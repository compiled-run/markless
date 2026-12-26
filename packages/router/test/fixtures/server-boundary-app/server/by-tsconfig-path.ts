const apiKey = process.env.VENDOR_API_KEY ?? 'missing';

export async function quoteTotal(jobs: number): Promise<number> {
	return jobs * 100 + apiKey.length;
}
