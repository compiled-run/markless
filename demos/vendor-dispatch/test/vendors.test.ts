import { expect, test } from 'vitest';
import type { Trade } from '../lib/trades.ts';
import { type TestClock, testClock } from '../server/clock.ts';
import { sql } from '../server/db.ts';
import { createJob, moveJob } from '../server/jobs/jobs.ts';
import { addQuote } from '../server/quotes/quotes.ts';
import { createSite } from '../server/sites.ts';
import { cheapestQualifiedVendor, createVendor, quoteCandidates } from '../server/vendors.ts';

const day = 24 * 60 * 60 * 1000;

function daysFrom(clock: TestClock, days: number) {
	return new Date(clock.now().getTime() + days * day);
}

async function quotingJob(clock: TestClock) {
	const site = await createSite({ name: 'Market hall', lat: 51.5, lng: -0.12 });
	const job = await createJob(
		{ siteId: site.id, trade: 'plumbing', title: 'Leaking boiler' },
		clock,
	);
	await moveJob(job.id, 'quoting', 'user:ada', clock);
	return job;
}

async function quotingVendor(
	clock: TestClock,
	jobId: number,
	amountCents: number,
	vendor: {
		name: string;
		lat?: number;
		radius?: number;
		active?: boolean;
		trade?: Trade;
		licensedDays?: number;
	},
) {
	const created = await createVendor({
		name: vendor.name,
		lat: vendor.lat ?? 51.5,
		lng: -0.12,
		serviceRadiusKm: vendor.radius ?? 50,
		active: vendor.active ?? true,
		trades: [
			{
				trade: vendor.trade ?? 'plumbing',
				licensedUntil: daysFrom(clock, vendor.licensedDays ?? 365),
			},
		],
	});
	await addQuote(jobId, { vendorId: created.id, amountCents }, clock);
	return created;
}

async function fixture() {
	const clock = testClock();
	const job = await quotingJob(clock);
	const vendors = {
		wrongTrade: await quotingVendor(clock, job.id, 500, {
			name: 'Sparks',
			trade: 'electrical',
		}),
		expired: await quotingVendor(clock, job.id, 600, { name: 'Lapsed', licensedDays: -1 }),
		outsideRadius: await quotingVendor(clock, job.id, 700, {
			name: 'Far',
			lat: 52.4,
			radius: 20,
		}),
		inactive: await quotingVendor(clock, job.id, 800, { name: 'Dormant', active: false }),
		fartherTie: await quotingVendor(clock, job.id, 900, { name: 'Three km', lat: 51.527 }),
		nearerTie: await quotingVendor(clock, job.id, 900, { name: 'One km', lat: 51.509 }),
	};
	return { clock, job, vendors };
}

test('of the qualified vendors near the site, the cheapest wins, and a price tie goes to the nearer one', async () => {
	const { clock, job, vendors } = await fixture();
	const cheapest = await cheapestQualifiedVendor(job.id, clock);
	expect(cheapest).toMatchObject({
		vendorId: vendors.nearerTie.id,
		vendorName: 'One km',
		amountCents: 900,
	});
	expect(cheapest?.distanceKm).toBeCloseTo(1.0, 1);
});

test('every pending quote comes back ranked, each disqualified one naming the rule it failed', async () => {
	const { clock, job } = await fixture();
	const candidates = await quoteCandidates(job.id, clock);
	expect(
		candidates.map((candidate) => [candidate.vendorName, candidate.disqualifiedBecause]),
	).toEqual([
		['One km', null],
		['Three km', null],
		['Sparks', 'vendor does not do plumbing'],
		['Lapsed', 'plumbing licence has expired'],
		['Far', 'site is outside the vendor service radius'],
		['Dormant', 'vendor is inactive'],
	]);
});

test('a vendor exactly at the edge of its radius is near', async () => {
	const clock = testClock();
	const job = await quotingJob(clock);
	const edge = await quotingVendor(clock, job.id, 900, { name: 'Edge', lat: 51.6 });
	const [measured] = await quoteCandidates(job.id, clock);
	await sql`update vendors set service_radius_km = ${measured.distanceKm} where id = ${edge.id}`;
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(edge.id);
});

test('the cheapest vendor loses only because it lacks the trade', async () => {
	const { clock, job, vendors } = await fixture();
	await sql`update vendor_trades set trade = 'plumbing' where vendor_id = ${vendors.wrongTrade.id}`;
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(vendors.wrongTrade.id);
});

test('a licence that ended before the clock now disqualifies', async () => {
	const { clock, job, vendors } = await fixture();
	await sql`delete from quotes where vendor_id = ${vendors.wrongTrade.id}`;
	await sql`update vendor_trades set licensed_until = ${daysFrom(clock, 30)} where vendor_id = ${vendors.expired.id}`;
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(vendors.expired.id);
});

test('a vendor further from the site than its own radius is not near', async () => {
	const { clock, job, vendors } = await fixture();
	await sql`delete from quotes where vendor_id in (${vendors.wrongTrade.id}, ${vendors.expired.id})`;
	await sql`update vendors set service_radius_km = 150 where id = ${vendors.outsideRadius.id}`;
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(vendors.outsideRadius.id);
});

test('an inactive vendor is not qualified', async () => {
	const { clock, job, vendors } = await fixture();
	await sql`delete from quotes where vendor_id in (${vendors.wrongTrade.id}, ${vendors.expired.id}, ${vendors.outsideRadius.id})`;
	await sql`update vendors set active = true where id = ${vendors.inactive.id}`;
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(vendors.inactive.id);
});

test('a tie on price and distance goes to the lower vendor id', async () => {
	const clock = testClock();
	const job = await quotingJob(clock);
	const first = await quotingVendor(clock, job.id, 900, { name: 'First' });
	await quotingVendor(clock, job.id, 900, { name: 'Second' });
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(first.id);
});

test('only pending quotes count', async () => {
	const { clock, job, vendors } = await fixture();
	await sql`update quotes set status = 'rejected' where vendor_id = ${vendors.nearerTie.id}`;
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(vendors.fartherTie.id);
});

test('advancing the clock past a licence end disqualifies the vendor', async () => {
	const clock = testClock();
	const job = await quotingJob(clock);
	const shortLicence = await quotingVendor(clock, job.id, 400, {
		name: 'Short licence',
		licensedDays: 2,
	});
	const longLicence = await quotingVendor(clock, job.id, 900, { name: 'Long licence' });
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(shortLicence.id);
	clock.advance(3);
	expect((await cheapestQualifiedVendor(job.id, clock))?.vendorId).toBe(longLicence.id);
});

test('no qualified vendor gives undefined', async () => {
	const clock = testClock();
	const job = await quotingJob(clock);
	await quotingVendor(clock, job.id, 400, { name: 'Sparks', trade: 'electrical' });
	expect(await cheapestQualifiedVendor(job.id, clock)).toBeUndefined();
});
