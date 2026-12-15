import * as v from 'valibot';
import { expect, test } from 'vitest';
import getBalance from '../api/jobs/[id]/balance.get.ts';
import createInvoice from '../api/jobs/[id]/invoices.post.ts';
import listLedger from '../api/jobs/[id]/ledger.get.ts';
import createPayment from '../api/jobs/[id]/payments.post.ts';
import createRefund from '../api/jobs/[id]/refunds.post.ts';
import { Balance, LedgerEntry, LedgerEntryList } from '../lib/ledger.ts';
import { testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { createSite } from '../server/sites.ts';
import { apiContext } from './support/api.ts';

const recordRoutes = { invoices: createInvoice, payments: createPayment, refunds: createRefund };

function record(kind: keyof typeof recordRoutes, id: string | number, body: unknown) {
	const request = new Request(`http://localhost/api/jobs/${id}/${kind}`, {
		method: 'POST',
		body: typeof body === 'string' ? body : JSON.stringify(body),
	});
	return recordRoutes[kind](jobContext(request, id));
}

function get(route: typeof listLedger, id: string | number) {
	return route(jobContext(new Request(`http://localhost/api/jobs/${id}`), id));
}

function jobContext(request: Request, id: string | number) {
	return { ...apiContext(request), params: { id: String(id) } };
}

async function createJob(): Promise<number> {
	const clock = testClock();
	const site = await createSite({ name: 'Riverside works', lat: 52.2, lng: 0.12 });
	const [job] = await sql<{ id: number }[]>`
		insert into jobs (site_id, trade, title, created_at, updated_at)
		values (${site.id}, 'plumbing', 'Leaking pipe', ${clock.now()}, ${clock.now()})
		returning id
	`;
	return job.id;
}

test('invoices, payments and refunds answer 201, and the ledger and balance follow them', async () => {
	const jobId = await createJob();
	const invoice = await record('invoices', jobId, { amountCents: 12_000, memo: ' Repair ' });
	expect(invoice.status).toBe(201);
	expect(v.parse(LedgerEntry, await invoice.json())).toMatchObject({ jobId, kind: 'invoice', amountCents: 12_000, memo: 'Repair' });
	expect((await record('payments', jobId, { amountCents: 5_000 })).status).toBe(201);
	expect((await record('refunds', jobId, { amountCents: 1_000 })).status).toBe(201);

	const ledger = await get(listLedger, jobId);
	expect(ledger.status).toBe(200);
	expect(v.parse(LedgerEntryList, await ledger.json()).map((entry) => entry.kind)).toEqual(['invoice', 'payment', 'refund']);

	const balance = await get(getBalance, jobId);
	expect(balance.status).toBe(200);
	expect(v.parse(Balance, await balance.json())).toEqual({ jobId, balanceCents: 8_000 });
});

test.each(['invoices', 'payments', 'refunds'] as const)('POST %s answers 400 naming each bad field', async (kind) => {
	const jobId = await createJob();
	for (const amountCents of [1.5, 0, -100, '100', undefined]) {
		const response = await record(kind, jobId, { amountCents, memo: 7 });
		expect(response.status).toBe(400);
		expect(Object.keys((await response.json()).fields).sort()).toEqual(['amountCents', 'memo']);
	}
	expect((await record(kind, jobId, 'not json')).status).toBe(400);
	expect(await sql`select id from ledger_entries`).toEqual([]);
});

test.each(['invoices', 'payments', 'refunds'] as const)('POST %s answers 404 for a job that does not exist', async (kind) => {
	const missing = (await createJob()) + 1_000;
	expect((await record(kind, missing, { amountCents: 100 })).status).toBe(404);
	expect((await record(kind, 'not-a-number', { amountCents: 100 })).status).toBe(404);
});

test('the ledger and balance answer 404 for a job that does not exist', async () => {
	const missing = (await createJob()) + 1_000;
	for (const route of [listLedger, getBalance]) {
		const response = await get(route, missing);
		expect(response.status).toBe(404);
		expect(await response.json()).toEqual({ error: 'No such job' });
		expect((await get(route, 'not-a-number')).status).toBe(404);
	}
});

test('a refund larger than what has been paid answers 409 and records nothing', async () => {
	const jobId = await createJob();
	await record('invoices', jobId, { amountCents: 12_000 });
	await record('payments', jobId, { amountCents: 3_000 });
	const response = await record('refunds', jobId, { amountCents: 3_001 });
	expect(response.status).toBe(409);
	expect(await response.json()).toEqual({ error: 'The refund is larger than what has been paid' });
	expect(v.parse(Balance, await (await get(getBalance, jobId)).json()).balanceCents).toBe(9_000);
});
