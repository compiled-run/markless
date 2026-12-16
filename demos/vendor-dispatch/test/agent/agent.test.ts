import { expect, test } from 'vitest';
import { runAgent } from '../../server/agent/agent.ts';
import { testClock } from '../../server/clock.ts';
import { ConflictError } from '../../server/errors.ts';
import { listEvents } from '../../server/jobs/events.ts';
import { createJob, getJob, moveJob } from '../../server/jobs/jobs.ts';
import { addQuote } from '../../server/quotes/quotes.ts';
import { createSite } from '../../server/sites.ts';
import { cheapestQualifiedVendor, createVendor } from '../../server/vendors.ts';

const licensedUntil = new Date('2027-01-01T00:00:00Z');

async function jobWithQuotes(clock = testClock()) {
	const site = await createSite({ name: 'Depot', lat: 52.48, lng: -1.9 });
	const job = await createJob(
		{ siteId: site.id, trade: 'glazing', title: 'Cracked window' },
		clock,
	);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	const near = { lat: 52.49, lng: -1.9, serviceRadiusKm: 20 };
	const cheapUnlicensed = await createVendor({
		name: 'Cheap',
		...near,
		active: true,
		trades: [],
	});
	const winner = await createVendor({
		name: 'Clear view',
		...near,
		active: true,
		trades: [{ trade: 'glazing', licensedUntil }],
	});
	const pricier = await createVendor({
		name: 'Pane',
		...near,
		active: true,
		trades: [{ trade: 'glazing', licensedUntil }],
	});
	await addQuote(job.id, { vendorId: cheapUnlicensed.id, amountCents: 10_000 }, clock);
	await addQuote(job.id, { vendorId: winner.id, amountCents: 20_000 }, clock);
	await addQuote(job.id, { vendorId: pricier.id, amountCents: 30_000 }, clock);
	return { clock, job, winner };
}

test('running the agent records its decision with every candidate and moves the job to awaiting_approval', async () => {
	const { clock, job, winner } = await jobWithQuotes();
	const decision = await runAgent(job.id, clock);
	expect(decision.vendorId).toBe(winner.id);
	expect((await getJob(job.id)).state).toBe('awaiting_approval');

	const [, decided, moved] = await listEvents(job.id);
	expect(decided).toMatchObject({
		kind: 'agent_decision',
		actor: 'agent',
		fromState: null,
		toState: null,
	});
	expect(decided.evidence).toEqual({
		vendorId: winner.id,
		quoteId: decision.quoteId,
		reason: 'Clear view is the cheapest qualified glazing vendor in range',
		candidates: decision.evidence.candidates,
	});
	expect(decision.evidence.candidates.map((candidate) => candidate.lostBecause)).toEqual([
		null,
		'higher price',
		'vendor does not do glazing',
	]);
	expect(moved).toMatchObject({
		kind: 'transition',
		fromState: 'quoting',
		toState: 'awaiting_approval',
		actor: 'agent',
	});
	expect(moved.evidence).toEqual({ quoteId: decision.quoteId });
});

test('the agent picks the same vendor as the cheapest qualified vendor query', async () => {
	const { clock, job } = await jobWithQuotes();
	const cheapest = await cheapestQualifiedVendor(job.id, clock);
	expect((await runAgent(job.id, clock)).quoteId).toBe(cheapest?.quoteId);
});

test('with no qualified quote the decision is recorded and the job stays quoting', async () => {
	const clock = testClock();
	const site = await createSite({ name: 'Depot', lat: 52.48, lng: -1.9 });
	const job = await createJob(
		{ siteId: site.id, trade: 'glazing', title: 'Cracked window' },
		clock,
	);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	const decision = await runAgent(job.id, clock);
	expect(decision).toMatchObject({ vendorId: null, quoteId: null });
	expect((await getJob(job.id)).state).toBe('quoting');
	expect((await listEvents(job.id)).map((event) => event.kind)).toEqual([
		'transition',
		'agent_decision',
	]);
});

test('the agent refuses a job that is not quoting and records nothing', async () => {
	const clock = testClock();
	const site = await createSite({ name: 'Depot', lat: 52.48, lng: -1.9 });
	const job = await createJob(
		{ siteId: site.id, trade: 'glazing', title: 'Cracked window' },
		clock,
	);
	await expect(runAgent(job.id, clock)).rejects.toThrow(ConflictError);
	expect(await listEvents(job.id)).toEqual([]);
});
