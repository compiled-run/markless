const apiKey = process.env.VENDOR_API_KEY ?? 'missing';
let asks = 0;

export async function askedTimes(): Promise<string> {
	asks += 1;
	return `asked ${asks} with a ${apiKey.length} character key`;
}
