import { expect, test } from 'vitest';
import { sql } from '../../server/db.ts';
import { startApp } from './support/app-server.ts';

test('the built server exits promptly on SIGTERM after a database request, closing its pool', async () => {
	const productionEnvironment = { ...process.env };
	delete productionEnvironment.TEST;
	delete productionEnvironment.CI;
	const before = await openConnections();
	const app = await startApp(productionEnvironment);
	const response = await fetch(`${app.url}/api/jobs`);
	expect(response.status).toBe(200);
	expect(await openConnections()).toBeGreaterThan(before);

	const started = performance.now();
	await app.stop();

	expect(performance.now() - started).toBeLessThan(8_000);
	await expect.poll(openConnections).toBe(before);
});

async function openConnections(): Promise<number> {
	const [row] = await sql<{ connections: number }[]>`
		select count(*)::int as connections
		from pg_stat_activity
		where datname = current_database()
	`;
	return row?.connections ?? 0;
}
