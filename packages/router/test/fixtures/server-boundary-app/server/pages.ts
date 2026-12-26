const apiKey = process.env.VENDOR_API_KEY ?? 'missing';
const rows: string[] = ['a', 'b', 'c', 'd', 'e', 'f'];

export async function listPage(page: number, filter = ''): Promise<string[]> {
	const shown = rows.filter((row) => row.includes(filter));
	return shown.slice((page - 1) * 2, page * 2).map((row) => `${row} (${apiKey.length})`);
}

export async function openEntry(open: string | null): Promise<string> {
	return `${open ?? 'none'} (${apiKey.length})`;
}

export function addPageRow(): void {
	rows.unshift(`new${rows.length}`);
}

// Answered later than asked, so a second address change overtakes the first answer.
export async function slowPage(page: number): Promise<string> {
	await new Promise((resolve) => setTimeout(resolve, page === 2 ? 900 : 100));
	return `page ${page} (${apiKey.length})`;
}

export async function findItem(id: string): Promise<string> {
	return `item ${id} seen ${(seen[id] = (seen[id] ?? 0) + 1)} (${apiKey.length})`;
}

const seen: Record<string, number> = {};

export function resetPages(): void {
	rows.splice(0, rows.length, 'a', 'b', 'c', 'd', 'e', 'f');
	for (const id of Object.keys(seen)) delete seen[id];
}
