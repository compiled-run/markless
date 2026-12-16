import type { Trade } from '../../lib/trades.ts';
import { type Clock, daysFrom } from '../clock.ts';
import { addVendorPhone, createVendor, type Vendor } from '../vendors.ts';

export const seedPhones = {
	flowRight: '+447700900101',
	pipeline: '+447700900102',
	brightSparks: '+447700900103',
	lapsed: '+447700900104',
	faraway: '+447700900105',
};

export type SeededVendors = {
	flowRight: Vendor;
	pipeline: Vendor;
	brightSparks: Vendor;
	lapsed: Vendor;
};

type SeedVendor = {
	name: string;
	lat: number;
	lng: number;
	trades: Trade[];
	licensedUntil: Date;
	phone: string;
};

export async function seedVendors(clock: Clock): Promise<SeededVendors> {
	const nextYear = daysFrom(clock, 365);
	const lastYear = daysFrom(clock, -365);

	const flowRight = await seedVendor({
		name: 'Flow Right Plumbing',
		lat: 51.51,
		lng: -0.05,
		trades: ['plumbing'],
		licensedUntil: nextYear,
		phone: seedPhones.flowRight,
	});
	const pipeline = await seedVendor({
		name: 'Pipeline and Sons',
		lat: 51.49,
		lng: -0.1,
		trades: ['plumbing', 'heating'],
		licensedUntil: nextYear,
		phone: seedPhones.pipeline,
	});
	const brightSparks = await seedVendor({
		name: 'Bright Sparks Electrical',
		lat: 51.52,
		lng: -0.08,
		trades: ['electrical'],
		licensedUntil: nextYear,
		phone: seedPhones.brightSparks,
	});
	const lapsed = await seedVendor({
		name: 'Lapsed Electrics',
		lat: 51.5,
		lng: -0.09,
		trades: ['electrical'],
		licensedUntil: lastYear,
		phone: seedPhones.lapsed,
	});
	await seedVendor({
		name: 'Faraway Roofing',
		lat: 52.2,
		lng: 0.12,
		trades: ['roofing'],
		licensedUntil: nextYear,
		phone: seedPhones.faraway,
	});

	return { flowRight, pipeline, brightSparks, lapsed };
}

async function seedVendor(vendor: SeedVendor): Promise<Vendor> {
	const created = await createVendor({
		name: vendor.name,
		lat: vendor.lat,
		lng: vendor.lng,
		serviceRadiusKm: 15,
		active: true,
		trades: vendor.trades.map((trade) => ({ trade, licensedUntil: vendor.licensedUntil })),
	});
	await addVendorPhone(created.id, vendor.phone);
	return created;
}
