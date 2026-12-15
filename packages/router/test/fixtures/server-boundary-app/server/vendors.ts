const apiKey = process.env.VENDOR_API_KEY ?? 'missing';

export function vendorKeyTail(): string {
	return apiKey.slice(-4);
}

export async function quoteTotal(jobs: number): Promise<number> {
	return jobs * 100 + apiKey.length;
}
