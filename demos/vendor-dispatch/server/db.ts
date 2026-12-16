import postgres from 'postgres';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');

export const poolOptions = {
	types: { bigint: { from: [20], parse: (value: string) => Number(value) } },
	transform: { column: { from: postgres.toCamel, to: postgres.fromCamel } },
	idle_timeout: 5,
	connection: {
		lock_timeout: 5_000,
		statement_timeout: 15_000,
		// optional filters `(:x is null or col = :x)` fold away only in a plan made with the values
		plan_cache_mode: 'force_custom_plan',
	},
};

export const sql = postgres(url, poolOptions);
