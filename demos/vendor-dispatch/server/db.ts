import postgres from 'postgres';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

export const sql = postgres(url, {
	types: { bigint: { from: [20], parse: (value: string) => Number(value) } },
	transform: { column: { from: postgres.toCamel, to: postgres.fromCamel } },
});
