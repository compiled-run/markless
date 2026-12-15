import type { Trade } from '../lib/trades.ts';
import { runAgent } from './agent.ts';
import type { Clock } from './clock.ts';
import { createJob, moveJob } from './jobs.ts';
import { addQuote, approveQuote } from './quotes.ts';
import { createSite } from './sites.ts';
import { addVendorPhone, createVendor, type Vendor } from './vendors.ts';

export type SeededJobs = { inProgressJobId: number; completedJobId: number };

type SeedVendor = { name: string; lat: number; lng: number; trades: Trade[]; licensedUntil: Date };

const actor = 'user:seed';
const dayInMilliseconds = 24 * 60 * 60 * 1000;

export async function seedJobs(clock: Clock): Promise<SeededJobs> {
	const nextYear = daysFrom(clock, 365);
	const lastYear = daysFrom(clock, -365);

	const warehouse = await createSite({ name: 'Riverside warehouse', lat: 51.5033, lng: -0.0196 });
	const office = await createSite({ name: 'Old Street office', lat: 51.5257, lng: -0.0877 });
	const school = await createSite({ name: 'Hillside school', lat: 51.4613, lng: -0.1156 });

	const flowRight = await seedVendor(
		{
			name: 'Flow Right Plumbing',
			lat: 51.51,
			lng: -0.05,
			trades: ['plumbing'],
			licensedUntil: nextYear,
		},
		'+447700900101',
	);
	const pipeline = await seedVendor(
		{
			name: 'Pipeline and Sons',
			lat: 51.49,
			lng: -0.1,
			trades: ['plumbing', 'heating'],
			licensedUntil: nextYear,
		},
		'+447700900102',
	);
	const brightSparks = await seedVendor(
		{
			name: 'Bright Sparks Electrical',
			lat: 51.52,
			lng: -0.08,
			trades: ['electrical'],
			licensedUntil: nextYear,
		},
		'+447700900103',
	);
	const lapsed = await seedVendor(
		{
			name: 'Lapsed Electrics',
			lat: 51.5,
			lng: -0.09,
			trades: ['electrical'],
			licensedUntil: lastYear,
		},
		'+447700900104',
	);
	await seedVendor(
		{
			name: 'Faraway Roofing',
			lat: 52.2,
			lng: 0.12,
			trades: ['roofing'],
			licensedUntil: nextYear,
		},
		'+447700900105',
	);

	await createJob(
		{ siteId: school.id, trade: 'roofing', title: 'Gutter blocked above the hall' },
		clock,
	);
	await quotingJob(clock, office.id, 'plumbing', 'Dripping tap in the kitchen', [
		[flowRight, 9_500],
	]);

	const lights = await quotingJob(
		clock,
		warehouse.id,
		'electrical',
		'Loading bay lights flicker',
		[
			[lapsed, 18_000],
			[brightSparks, 24_000],
		],
	);
	await runAgent(lights, clock);

	const plumbingQuotes: [Vendor, number][] = [
		[flowRight, 31_000],
		[pipeline, 27_500],
	];
	await assignedJob(clock, warehouse.id, 'Boiler pressure keeps dropping', plumbingQuotes);

	const inProgress = await assignedJob(
		clock,
		warehouse.id,
		'Leak under the sinks',
		plumbingQuotes,
	);
	await moveJob(inProgress, 'in_progress', actor, clock);

	const completed = await assignedJob(
		clock,
		warehouse.id,
		'Radiator valve replaced',
		plumbingQuotes,
	);
	await moveJob(completed, 'in_progress', actor, clock);
	await moveJob(completed, 'completed', actor, clock);

	const cancelled = await createJob(
		{ siteId: office.id, trade: 'electrical', title: 'Socket sparks when used' },
		clock,
	);
	await moveJob(cancelled.id, 'cancelled', actor, clock);

	return { inProgressJobId: inProgress, completedJobId: completed };
}

async function seedVendor(vendor: SeedVendor, phone: string): Promise<Vendor> {
	const created = await createVendor({
		name: vendor.name,
		lat: vendor.lat,
		lng: vendor.lng,
		serviceRadiusKm: 15,
		active: true,
		trades: vendor.trades.map((trade) => ({ trade, licensedUntil: vendor.licensedUntil })),
	});
	await addVendorPhone(created.id, phone);
	return created;
}

async function quotingJob(
	clock: Clock,
	siteId: number,
	trade: Trade,
	title: string,
	quotes: [Vendor, number][],
): Promise<number> {
	const job = await createJob({ siteId, trade, title }, clock);
	await moveJob(job.id, 'quoting', actor, clock);
	for (const [vendor, amountCents] of quotes) {
		await addQuote(job.id, { vendorId: vendor.id, amountCents }, clock);
	}
	return job.id;
}

async function assignedJob(
	clock: Clock,
	siteId: number,
	title: string,
	quotes: [Vendor, number][],
): Promise<number> {
	const jobId = await quotingJob(clock, siteId, 'plumbing', title, quotes);
	const decision = await runAgent(jobId, clock);
	if (decision.quoteId === null)
		throw new Error(`The seed expected a qualified quote for ${title}`);
	await approveQuote(decision.quoteId, actor, clock);
	return jobId;
}

function daysFrom(clock: Clock, days: number): Date {
	return new Date(clock.now().getTime() + days * dayInMilliseconds);
}
