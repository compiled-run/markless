const apiKey = process.env.VENDOR_API_KEY ?? 'missing';

export async function pickedNote(name: string): Promise<string> {
	return `${name} (${apiKey.length})`;
}
