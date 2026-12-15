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

export type CheapestQuote = {
	quoteId: number;
	vendorId: number;
	vendorName: string;
	amountCents: number;
	distanceKm: number;
};

export type QuoteCandidate = CheapestQuote & {
	serviceRadiusKm: number;
	active: boolean;
	hasTrade: boolean;
	licenceValid: boolean;
};

export async function createVendor(vendor: NewVendor): Promise<Vendor> {
	return await sql.begin(async (transaction) => {
		const [created] = await transaction<Vendor[]>`
			insert into vendors (name, lat, lng, service_radius_km, active)
			values (${vendor.name}, ${vendor.lat}, ${vendor.lng}, ${vendor.serviceRadiusKm}, ${vendor.active})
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

export async function cheapestQualifiedVendor(
	jobId: number,
	clock: Clock,
): Promise<CheapestQuote | undefined> {
	const [cheapest] = await sql<CheapestQuote[]>`
		select quotes.id as quote_id, vendors.id as vendor_id, vendors.name as vendor_name, quotes.amount_cents,
		       great_circle_km(sites.lat, sites.lng, vendors.lat, vendors.lng) as distance_km
		from quotes
		join jobs on jobs.id = quotes.job_id
		join sites on sites.id = jobs.site_id
		join vendors on vendors.id = quotes.vendor_id
		where quotes.job_id = ${jobId}
		  and quotes.status = 'pending'
		  and vendors.active
		  and exists (
		    select 1 from vendor_trades
		    where vendor_trades.vendor_id = vendors.id
		      and vendor_trades.trade = jobs.trade
		      and vendor_trades.licensed_until > ${clock.now()}
		  )
		  and great_circle_km(sites.lat, sites.lng, vendors.lat, vendors.lng) <= vendors.service_radius_km
		order by quotes.amount_cents, distance_km, vendors.id
		limit 1
	`;
	return cheapest;
}

export async function quoteCandidates(jobId: number, clock: Clock): Promise<QuoteCandidate[]> {
	return await sql<QuoteCandidate[]>`
		select quotes.id as quote_id, vendors.id as vendor_id, vendors.name as vendor_name, quotes.amount_cents,
		       great_circle_km(sites.lat, sites.lng, vendors.lat, vendors.lng) as distance_km,
		       vendors.service_radius_km, vendors.active,
		       vendor_trades.vendor_id is not null as has_trade,
		       coalesce(vendor_trades.licensed_until > ${clock.now()}, false) as licence_valid
		from quotes
		join jobs on jobs.id = quotes.job_id
		join sites on sites.id = jobs.site_id
		join vendors on vendors.id = quotes.vendor_id
		left join vendor_trades on vendor_trades.vendor_id = vendors.id and vendor_trades.trade = jobs.trade
		where quotes.job_id = ${jobId} and quotes.status = 'pending'
		order by quotes.id
	`;
}
