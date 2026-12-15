import { sql } from './db.ts';

export async function listTrades(): Promise<string[]> {
	const rows = await sql<{ trade: string }[]>`
		select trade from vendor_trades
		union
		select trade from jobs
		order by trade
	`;
	return rows.map((row) => row.trade);
}
