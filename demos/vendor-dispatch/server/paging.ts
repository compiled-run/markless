export type Page<Row> = { rows: Row[]; next: number | null };

export function pageOf<Row extends { id: number }>(rows: Row[], limit: number): Page<Row> {
	const page = rows.slice(0, limit);
	const last = page.at(-1);
	if (rows.length <= limit || !last) return { rows: page, next: null };
	return { rows: page, next: last.id };
}
