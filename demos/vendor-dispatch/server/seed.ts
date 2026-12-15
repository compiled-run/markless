import type { Trade } from '../lib/trades.ts';
import { runAgent } from './agent.ts';
import type { Clock } from './clock.ts';
import { createJob, moveJob } from './jobs.ts';
import { addQuote, approveQuote } from './quotes.ts';
import { createSite } from './sites.ts';
import { createVendor } from './vendors.ts';

const actor = 'user:seed';
const yearInMilliseconds = 365 * 24 * 60 * 60 * 1000;

export async function seed(clock: Clock) {
	const nextYear = new Date(clock.now().getTime() + yearInMilliseconds);
	const lastYear = new Date(clock.now().getTime() - yearInMilliseconds);

	const warehouse = await createSite({ name: 'Riverside warehouse', lat: 51.5033, lng: -0.0196 });
	const office = await createSite({ name: 'Old Street office', lat: 51.5257, lng: -0.0877 });
	const school = await createSite({ name: 'Hillside school', lat: 51.4613, lng: -0.1156 });

	const vendor = (
		name: string,
		lat: number,
		lng: number,
		trades: Trade[],
		licensedUntil = nextYear,
	) =>
		createVendor({
			name,
			lat,
			lng,
			serviceRadiusKm: 15,
			active: true,
			trades: trades.map((trade) => ({ trade, licensedUntil })),
		});
	const flowRight = await vendor('Flow Right Plumbing', 51.51, -0.05, ['plumbing']);
	const pipeline = await vendor('Pipeline and Sons', 51.49, -0.1, ['plumbing', 'heating']);
	const brightSparks = await vendor('Bright Sparks Electrical', 51.52, -0.08, ['electrical']);
	const lapsed = await vendor('Lapsed Electrics', 51.5, -0.09, ['electrical'], lastYear);
	await createVendor({
		name: 'Faraway Roofing',
		lat: 52.2,
		lng: 0.12,
		serviceRadiusKm: 10,
		active: true,
		trades: [{ trade: 'roofing', licensedUntil: nextYear }],
	});

	const job = async (siteId: number, trade: Trade, title: string) =>
		await createJob({ siteId, trade, title }, clock);
	const quoting = async (
		siteId: number,
		trade: Trade,
		title: string,
		quotes: [number, number][],
	) => {
		const created = await job(siteId, trade, title);
		await moveJob(created.id, 'quoting', actor, clock);
		for (const [vendorId, amountCents] of quotes)
			await addQuote(created.id, { vendorId, amountCents }, clock);
		return created;
	};

	await job(school.id, 'roofing', 'Gutter blocked above the hall');
	await quoting(office.id, 'plumbing', 'Dripping tap in the kitchen', [[flowRight.id, 9_500]]);

	const awaiting = await quoting(warehouse.id, 'electrical', 'Loading bay lights flicker', [
		[lapsed.id, 18_000],
		[brightSparks.id, 24_000],
	]);
	await runAgent(awaiting.id, clock);

	for (const [title, finalState] of [
		['Boiler pressure keeps dropping', 'assigned'],
		['Leak under the sinks', 'in_progress'],
		['Radiator valve replaced', 'completed'],
	] as const) {
		const done = await quoting(warehouse.id, 'plumbing', title, [
			[flowRight.id, 31_000],
			[pipeline.id, 27_500],
		]);
		const decision = await runAgent(done.id, clock);
		await approveQuote(decision.quoteId!, actor, clock);
		if (finalState === 'assigned') continue;
		await moveJob(done.id, 'in_progress', actor, clock);
		if (finalState === 'completed') await moveJob(done.id, 'completed', actor, clock);
	}

	const cancelled = await job(office.id, 'electrical', 'Socket sparks when used');
	await moveJob(cancelled.id, 'cancelled', actor, clock);
}
