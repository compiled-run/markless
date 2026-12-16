import * as v from 'valibot';
import { expect, test } from 'vitest';
import getBalance from '../../api/jobs/[id]/balance.get.ts';
import createInvoice from '../../api/jobs/[id]/invoices.post.ts';
import listLedger from '../../api/jobs/[id]/ledger.get.ts';
import createPayment from '../../api/jobs/[id]/payments.post.ts';
import createRefund from '../../api/jobs/[id]/refunds.post.ts';
import { Balance, LedgerEntry, LedgerEntryList } from '../../lib/ledger/ledger.ts';
import { ErrorBody } from '../../lib/validate.ts';
import { sql } from '../../server/db.ts';
import { createJob } from '../fixtures/create-job.ts';
import { apiContext } from '../support/api.ts';

const recordRoutes = { invoices: createInvoice, payments: createPayment, refunds: createRefund };
const recordKinds = ['invoices', 'payments', 'refunds'] as const;

type RecordKind = (typeof recordKinds)[number];

test('invoices, payments and refunds answer 201, and the ledger and balance follow', async () => {
	const jobId = await createJob();

	const invoice = await record('invoices', jobId, { amountCents: 12_000, memo: ' Repair ' });
	expect(invoice.status).toBe(201);
	expect(v.parse(LedgerEntry, await invoice.json())).toMatchObject({
		jobId,
		kind: 'invoice',
		amountCents: 12_000,
		memo: 'Repair',
	});
	expect((await record('payments', jobId, { amountCents: 5_000 })).status).toBe(201);
	expect((await record('refunds', jobId, { amountCents: 1_000 })).status).toBe(201);

	const ledger = await read(listLedger, jobId);
	expect(ledger.status).toBe(200);
	const kinds = v.parse(LedgerEntryList, await ledger.json()).map((entry) => entry.kind);
	expect(kinds).toEqual(['invoice', 'payment', 'refund']);

	const balance = await read(getBalance, jobId);
	expect(balance.status).toBe(200);
	expect(v.parse(Balance, await balance.json())).toEqual({ jobId, balanceCents: 8_000 });
});

test.each(recordKinds)('POST %s answers 400 naming each bad field', async (kind) => {
	const jobId = await createJob();

	for (const amountCents of [1.5, 0, -100, '100', undefined]) {
		const response = await record(kind, jobId, { amountCents, memo: 7 });
		expect(response.status).toBe(400);
		expect(await badFieldNames(response)).toEqual(['amountCents', 'memo']);
	}

	expect((await send(kind, jobId, 'not json')).status).toBe(400);
	expect(await sql`select id from ledger_entries`).toEqual([]);
});

test.each(recordKinds)(
	'POST %s answers 404 for a missing job and 400 for a bad id',
	async (kind) => {
		const missingJobId = (await createJob()) + 1_000;

		expect((await record(kind, missingJobId, { amountCents: 100 })).status).toBe(404);
		expect((await record(kind, 'not-a-number', { amountCents: 100 })).status).toBe(400);
	},
);

test('the ledger and the balance answer 404 for a missing job and 400 for a bad id', async () => {
	const missingJobId = (await createJob()) + 1_000;

	for (const route of [listLedger, getBalance]) {
		const response = await read(route, missingJobId);
		expect(response.status).toBe(404);
		expect(v.parse(ErrorBody, await response.json())).toEqual({ message: 'No such job' });
		expect((await read(route, 'not-a-number')).status).toBe(400);
	}
});

test('a refund larger than what has been paid answers 409 and records nothing', async () => {
	const jobId = await createJob();
	await record('invoices', jobId, { amountCents: 12_000 });
	await record('payments', jobId, { amountCents: 3_000 });

	const response = await record('refunds', jobId, { amountCents: 3_001 });
	expect(response.status).toBe(409);
	expect(v.parse(ErrorBody, await response.json())).toEqual({
		message: 'The refund is larger than what has been paid',
	});

	const balance = v.parse(Balance, await (await read(getBalance, jobId)).json());
	expect(balance.balanceCents).toBe(9_000);
});

function record(kind: RecordKind, jobId: string | number, body: unknown) {
	return send(kind, jobId, JSON.stringify(body));
}

function send(kind: RecordKind, jobId: string | number, body: string) {
	const request = new Request(`http://localhost/api/jobs/${jobId}/${kind}`, {
		method: 'POST',
		body,
	});
	return recordRoutes[kind](jobContext(request, jobId));
}

function read(route: typeof listLedger, jobId: string | number) {
	return route(jobContext(new Request(`http://localhost/api/jobs/${jobId}`), jobId));
}

function jobContext(request: Request, jobId: string | number) {
	return apiContext(request, { id: String(jobId) });
}

async function badFieldNames(response: Response): Promise<string[]> {
	const body = v.parse(ErrorBody, await response.json());
	return Object.keys(body.fields ?? {}).sort();
}
