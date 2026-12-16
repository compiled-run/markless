import type { ISql } from 'postgres';
import type { Trade } from '../lib/trades.ts';
import type { Clock } from './clock.ts';
import { sql } from './db.ts';
import selectQuoteCandidates from './vendors/quote-candidates.sql';

type QuoteCandidateRow = (typeof selectQuoteCandidates)['~reylo']['element'];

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
	const rows = await selectQuoteCandidates.run(database, {
		jobId,
		now: clock.now().toISOString(),
	});
	return rows.map(quoteCandidateFromRow);
}

function quoteCandidateFromRow(row: QuoteCandidateRow): QuoteCandidate {
	return {
		quoteId: Number(row.quote_id),
		vendorId: Number(row.vendor_id),
		vendorName: row.vendor_name,
		amountCents: Number(row.amount_cents),
		distanceKm: row.distance_km,
		disqualifiedBecause: row.disqualified_because,
	};
}
