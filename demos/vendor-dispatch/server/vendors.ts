import type { ISql } from 'postgres';
import type { Trade } from '../lib/trades.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';

export type Vendor = {
	id: number;
	name: string;
	lat: number;
	lng: number;
	serviceRadiusKm: number;
	active: boolean;
};

export type NewVendor = Omit<Vendor, 'id'> & { trades: { trade: Trade; licensedUntil: Date }[] };

export type QuoteCandidate = {
	quoteId: number;
	vendorId: number;
	vendorName: string;
	amountCents: number;
	distanceKm: number;
	disqualifiedBecause: string | null;
};

export async function createVendor(vendor: NewVendor): Promise<Vendor> {
	return await sql.begin(async (transaction) => {
		const [created] = await transaction<Vendor[]>`
			insert into vendors (name, lat, lng, service_radius_km, active)
			values (
				${vendor.name},
				${vendor.lat},
				${vendor.lng},
				${vendor.serviceRadiusKm},
				${vendor.active}
			)
			returning *
		`;
		for (const { trade, licensedUntil } of vendor.trades) {
			await transaction`
				insert into vendor_trades (vendor_id, trade, licensed_until)
				values (${created.id}, ${trade}, ${licensedUntil})
			`;
		}
		return created;
	});
}

export async function addVendorPhone(vendorId: number, phone: string): Promise<void> {
	await sql`
		insert into vendor_phones (phone, vendor_id)
		values (${phone}, ${vendorId})
	`;
}

export async function cheapestQualifiedVendor(
	jobId: number,
	clock: Clock,
): Promise<QuoteCandidate | undefined> {
	const [first] = await quoteCandidates(jobId, clock);
	if (!first || first.disqualifiedBecause !== null) return undefined;
	return first;
}

export async function quoteCandidates(
	jobId: number,
	clock: Clock,
	database: ISql = sql,
): Promise<QuoteCandidate[]> {
	return await database<QuoteCandidate[]>`
		select
			quotes.id as quote_id,
			vendors.id as vendor_id,
			vendors.name as vendor_name,
			quotes.amount_cents,
			distance.km as distance_km,
			disqualified.reason as disqualified_because
		from quotes
		join jobs on jobs.id = quotes.job_id
		join sites on sites.id = jobs.site_id
		join vendors on vendors.id = quotes.vendor_id
		left join vendor_trades
			on vendor_trades.vendor_id = vendors.id and vendor_trades.trade = jobs.trade
		cross join lateral (
			select great_circle_km(sites.lat, sites.lng, vendors.lat, vendors.lng) as km
		) as distance
		cross join lateral (
			select case
				when not vendors.active then 'vendor is inactive'
				when vendor_trades.vendor_id is null then 'vendor does not do ' || jobs.trade
				when vendor_trades.licensed_until <= ${clock.now()}
					then jobs.trade || ' licence has expired'
				when distance.km > vendors.service_radius_km
					then 'site is outside the vendor service radius'
			end as reason
		) as disqualified
		where quotes.job_id = ${jobId} and quotes.status = 'pending'
		order by disqualified.reason is not null, quotes.amount_cents, distance.km, vendors.id
	`;
}
