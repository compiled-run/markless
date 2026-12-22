const apiKey = process.env.VENDOR_API_KEY ?? 'missing';
let visits = 0;

export async function accountName(): Promise<string> {
	visits += 1;
	return `account ${visits} (${apiKey.length})`;
}

export async function signInName(): Promise<string> {
	return `sign-in (${apiKey.length})`;
}

export function resetAccount(): void {
	visits = 0;
}
