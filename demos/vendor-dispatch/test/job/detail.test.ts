import { expect, test } from 'vitest';
import { testClock } from '../../server/clock.ts';
import { sql } from '../../server/db.ts';
import { NotFoundError } from '../../server/errors.ts';
import { appendEvent, listEventPage } from '../../server/jobs/events.ts';
import { getJobDetail } from '../../server/jobs/detail.ts';
import { createJob, moveJob } from '../../server/jobs/jobs.ts';
import { addQuote } from '../../server/quotes/quotes.ts';
import { createSite } from '../../server/sites.ts';
import { createVendor } from '../../server/vendors.ts';

const clock = testClock();

test('a job detail names the site, and each quote its vendor and distance', async () => {
	const site = await createSite({ name: 'Old school', lat: 55.95, lng: -3.19 });
	const job = await createJob({ siteId: site.id, trade: 'roofing', title: 'Slates off' }, clock);
	const vendor = await createVendor({
		name: 'High roofs',
		lat: 55.96,
		lng: -3.19,
		serviceRadiusKm: 30,
		active: true,
		trades: [{ trade: 'roofing', licensedUntil: new Date('2027-01-01T00:00:00Z') }],
	});
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	await addQuote(job.id, { vendorId: vendor.id, amountCents: 45_000 }, clock);

	const detail = await getJobDetail(job.id);

	expect(detail.site).toEqual(site);
	expect(detail.quotes).toHaveLength(1);
	expect(detail.quotes[0]).toMatchObject({ vendorName: 'High roofs', amountCents: 45_000 });
	expect(detail.quotes[0]?.distanceKm).toBeCloseTo(1.11, 2);
});

test('a job detail carries its newest 50 events and a cursor for the rest', async () => {
	const site = await createSite({ name: 'Busy depot', lat: 51, lng: 0 });
	const job = await createJob({ siteId: site.id, trade: 'roofing', title: 'Leaks' }, clock);
	const note = {
		jobId: job.id,
		kind: 'note',
		fromState: null,
		toState: null,
		actor: 'user:ada',
		evidence: {},
	} as const;
	const noteIds = await sql.begin(async (transaction) => {
		const ids = [];
		for (let count = 0; count < 55; count += 1) {
			ids.push((await appendEvent(transaction, note, clock)).id);
		}
		return ids;
	});

	const detail = await getJobDetail(job.id);
	expect(detail.events.map((event) => event.id)).toEqual(noteIds.slice(5));
	expect(detail.olderEventsBefore).toBe(noteIds[5]);

	const older = await listEventPage(job.id, { before: noteIds[5], limit: 50 });
	expect(older).toMatchObject({ nextBefore: null });
	expect(older.events.map((event) => event.id)).toEqual(noteIds.slice(0, 5));
});

test('a job that does not exist is not found', async () => {
	await expect(getJobDetail(999_999)).rejects.toThrow(NotFoundError);
});
