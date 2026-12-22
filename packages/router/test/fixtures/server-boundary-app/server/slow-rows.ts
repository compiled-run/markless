const apiKey = process.env.VENDOR_API_KEY ?? 'missing';
let rows = 0;

// Read when the render starts, answered later, so a save sent meanwhile is not in the answer.
export async function slowRowCount(): Promise<string> {
	const seen = rows;
	await new Promise((resolve) => setTimeout(resolve, 600));
	return `${seen} rows (${apiKey.length})`;
}

export function addSlowRow(): void {
	rows += 1;
}

export function resetSlowRows(): void {
	rows = 0;
}
