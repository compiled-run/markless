import { createPool } from 'fake-pool';

export const pool = createPool(process.env.DATABASE_URL ?? 'postgres://localhost:5432/dispatch');

export function poolUrl(): string {
	return pool.url;
}
