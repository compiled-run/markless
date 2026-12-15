import postgres from 'postgres';
import { afterEach, expect, test, vi } from 'vitest';
import listSites from '../api/sites.get.ts';
import { sql } from '../server/db.ts';
import { plainly, respond } from '../server/errors.ts';
import { listSites as readSites } from '../server/sites.ts';
import { apiContext } from './support/api.ts';

const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

afterEach(() => logged.mockClear());

async function withSitesTableGone(work: () => Promise<void>) {
	await sql`alter table sites rename to sites_gone`;
	try {
		await work();
	} finally {
		await sql`alter table sites_gone rename to sites`;
	}
}

test('an unexpected database error is a 500 with a plain message, and the real error is logged', async () => {
	await withSitesTableGone(async () => {
		const response = await listSites(apiContext(new Request('http://localhost/api/sites'), {}));

		expect(response.status).toBe(500);
		expect(await response.json()).toEqual({
			message: 'Something went wrong on the server. Try again.',
		});
		expect(logged).toHaveBeenCalledOnce();
		expect(String(logged.mock.calls[0]?.[0])).toMatch(/relation "sites" does not exist/);
	});
});

test('a database that cannot be reached is a 503 with a plain message', async () => {
	const unreachable = postgres({ host: '127.0.0.1', port: 1, max: 1, connect_timeout: 2 });
	try {
		const response = await respond(async () => Response.json(await unreachable`select 1`));

		expect(response.status).toBe(503);
		expect(await response.json()).toEqual({
			message: 'The database is not answering. Try again in a moment.',
		});
		expect(logged).toHaveBeenCalledOnce();
	} finally {
		await unreachable.end();
	}
});

test('a page read that fails gets the same plain message, never the database text', async () => {
	await withSitesTableGone(async () => {
		await expect(plainly(() => readSites({ limit: 10 }))).rejects.toThrow(
			/^Something went wrong on the server\. Try again\.$/,
		);
	});
});
