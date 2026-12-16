import { expect, test } from 'vitest';
import { runAgent } from '../server/agent/agent.ts';
import { approveQuote } from '../server/quotes/approvals.ts';
import { getAssignment } from '../server/quotes/assignments.ts';
import { balance } from '../server/ledger/balance.ts';
import { type Clock, testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { listEvents } from '../server/jobs/events.ts';
import { getJob, moveJob } from '../server/jobs/jobs.ts';
import { invoiceFollowUpDays, recordInvoice, recordPayment } from '../server/ledger/ledger.ts';
import { handlers } from '../server/tasks/handlers.ts';
import { listTasks, runNext } from '../server/tasks/queue.ts';
import { addQuote } from '../server/quotes/quotes.ts';
import { receiveSmsReply } from '../server/sms/replies.ts';
import { addVendorPhone, createVendor } from '../server/vendors.ts';
import { ingest } from '../server/work-orders/work-orders.ts';

const dispatcher = 'user:dispatcher';
const licensedUntil = new Date('2027-01-01T00:00:00Z');

const workOrder = {
	work_order_id: 'WO-7781',
	site: {
		name: 'Harbour office',
		address: {
			street: '1 Quay Road',
			city: 'Falmouth',
			postcode: 'TR11 3XX',
			coordinates: { latitude: 50.15, longitude: -5.07 },
		},
	},
	trade_code: 'PLMB',
	summary: 'Water coming through the ceiling',
	description: 'A pipe above the meeting room drips onto the table.',
	priority: 'P2',
};

const vendorNear = { lat: 50.16, lng: -5.07, serviceRadiusKm: 25, active: true };

test('a work order becomes a job, is dispatched, started by SMS, invoiced, chased and paid', async () => {
	const clock = testClock();
	await sql`insert into trade_codes (code, trade) values ('PLMB', 'plumbing')`;
	const quay = await createVendor({
		name: 'Quay Plumbing',
		...vendorNear,
		trades: [{ trade: 'plumbing', licensedUntil }],
	});
	const harbour = await createVendor({
		name: 'Harbour Pipes',
		...vendorNear,
		trades: [{ trade: 'plumbing', licensedUntil }],
	});
	await addVendorPhone(quay.id, '+447700900201');

	const received = await ingest('facilities-portal', workOrder, clock);
	if (received.status !== 'stored' || received.order.jobId === null) {
		throw new Error('the work order should have become a job');
	}
	const jobId = received.order.jobId;
	expect(await getJob(jobId)).toMatchObject({
		title: 'Water coming through the ceiling',
		trade: 'plumbing',
		priority: 'urgent',
		state: 'new',
	});

	await moveJob(jobId, 'quoting', dispatcher, clock);
	const cheaper = await addQuote(jobId, { vendorId: quay.id, amountCents: 42_000 }, clock);
	await addQuote(jobId, { vendorId: harbour.id, amountCents: 55_000 }, clock);

	expect(await runNext(handlers, clock)).toMatchObject({
		type: 'dispatch_agent',
		status: 'done',
	});
	expect((await getJob(jobId)).proposedQuoteId).toBe(cheaper.id);
	const decisionEvent = (await listEvents(jobId)).find(
		(event) => event.kind === 'agent_decision',
	);
	expect(decisionEvent?.evidence).toMatchObject({
		vendorId: quay.id,
		reason: 'Quay Plumbing is the cheapest eligible quote at £420.00',
		candidates: [
			{ vendorName: 'Quay Plumbing', amountCents: 42_000, lostBecause: null },
			{ vendorName: 'Harbour Pipes', amountCents: 55_000, lostBecause: 'not proposed' },
		],
	});

	await approveQuote(cheaper.id, dispatcher, clock);
	expect((await getJob(jobId)).state).toBe('assigned');

	const yes = {
		type: 'message.received',
		data: { id: 'sms-1', from: '+447700900201', text: 'YES' },
	} as const;
	await receiveSmsReply(yes, clock);
	await receiveSmsReply(yes, clock);
	expect((await getJob(jobId)).state).toBe('in_progress');

	const invoice = await recordInvoice(
		jobId,
		{ amountCents: 42_000, memo: 'Ceiling leak' },
		clock,
	);
	expect(await listTasks('pending')).toMatchObject([
		{ type: 'follow-up-unpaid-invoice', payload: { jobId, invoiceId: invoice.id } },
	]);

	clock.advance(invoiceFollowUpDays - 1);
	expect(await runNext(handlers, clock)).toBeUndefined();

	clock.advance(1);
	expect(await runNext(handlers, clock)).toMatchObject({
		type: 'follow-up-unpaid-invoice',
		status: 'done',
	});

	await recordPayment(jobId, { amountCents: 42_000 }, clock);
	expect(await balance(jobId)).toBe(0);

	const timeline = (await listEvents(jobId)).map((event) => [
		event.kind,
		event.toState,
		event.actor,
	]);
	expect(timeline).toEqual([
		['transition', 'quoting', dispatcher],
		['agent_decision', null, 'agent'],
		['transition', 'awaiting_approval', 'agent'],
		['transition', 'assigned', dispatcher],
		['transition', 'in_progress', 'webhook:sms'],
		['note', null, 'task:follow-up-unpaid-invoice'],
	]);
});

test('a vendor who says NO sends the job back for quotes, and the next vendor takes it', async () => {
	const clock = testClock();
	await sql`insert into trade_codes (code, trade) values ('PLMB', 'plumbing')`;
	const quay = await plumber('Quay Plumbing', '+447700900201');
	const harbour = await plumber('Harbour Pipes', '+447700900202');
	const jobId = await receiveWorkOrder(clock);
	await moveJob(jobId, 'quoting', dispatcher, clock);

	const quayQuote = await addQuote(jobId, { vendorId: quay.id, amountCents: 42_000 }, clock);
	await runAgent(jobId, clock);
	await approveQuote(quayQuote.id, dispatcher, clock);
	await receiveSmsReply(sms('sms-1', '+447700900201', 'NO'), clock);
	expect((await getJob(jobId)).state).toBe('quoting');

	const harbourQuote = await addQuote(
		jobId,
		{ vendorId: harbour.id, amountCents: 55_000 },
		clock,
	);
	await runAgent(jobId, clock);
	await approveQuote(harbourQuote.id, dispatcher, clock);
	await receiveSmsReply(sms('sms-2', '+447700900202', 'YES'), clock);

	expect(await getAssignment(jobId)).toMatchObject({ vendorId: harbour.id, status: 'confirmed' });
	const timeline = (await listEvents(jobId)).map((event) => [event.toState, event.actor]);
	expect(timeline).toEqual([
		['quoting', dispatcher],
		[null, 'agent'],
		['awaiting_approval', 'agent'],
		['assigned', dispatcher],
		['quoting', 'webhook:sms'],
		[null, 'agent'],
		['awaiting_approval', 'agent'],
		['assigned', dispatcher],
		['in_progress', 'webhook:sms'],
	]);
});

async function plumber(name: string, phone: string) {
	const vendor = await createVendor({
		name,
		...vendorNear,
		trades: [{ trade: 'plumbing', licensedUntil }],
	});
	await addVendorPhone(vendor.id, phone);
	return vendor;
}

async function receiveWorkOrder(clock: Clock): Promise<number> {
	const received = await ingest('facilities-portal', workOrder, clock);
	if (received.order.jobId === null) throw new Error('the work order should have become a job');
	return received.order.jobId;
}

function sms(id: string, from: string, text: string) {
	return { type: 'message.received', data: { id, from, text } } as const;
}
