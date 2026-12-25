const apiKey = process.env.VENDOR_API_KEY ?? 'missing';

export function keyLength(): number {
	return apiKey.length;
}
