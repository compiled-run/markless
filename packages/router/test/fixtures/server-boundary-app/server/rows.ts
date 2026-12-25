const apiKey = process.env.VENDOR_API_KEY ?? 'missing';
const rows: string[] = [];

export async function listRows(): Promise<string[]> {
	return rows.map((row) => `${row} (${apiKey.length})`);
}

export function addRow(): void {
	rows.push(`row ${rows.length + 1}`);
}

export function resetRows(): void {
	rows.length = 0;
}
