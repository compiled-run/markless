// The street's corners, how long a taxi takes to reach each one, what one taxi does next when it stops moving, and the sentence the live region speaks.
export const CORNERS = [
	{ id: 'elm', name: 'Elm', trip: 1000 },
	{ id: 'oak', name: 'Oak', trip: 1500 },
	{ id: 'ash', name: 'Ash', trip: 2000 },
	{ id: 'fig', name: 'Fig', trip: 2500 },
] as const;

export type Corner = (typeof CORNERS)[number]['id'];

/** Where you want to be picked up; empty before you have dropped the pin on a corner. */
export type Pickup = Corner | '';

/** A taxi spends its last moment pulling in to the kerb, finishing as it arrives. */
export const PULL_MS = 200;

export function tripOf(pickup: Pickup): number {
	return CORNERS.find((corner) => corner.id === pickup)?.trip ?? 0;
}

/** The corner's place along the street, 1 to 4, or 0 before the pin is on one. */
export const placeOf = (pickup: Pickup) => CORNERS.findIndex((corner) => corner.id === pickup) + 1;

export const nameOf = (pickup: Pickup) => CORNERS.find((corner) => corner.id === pickup)?.name ?? '';

export function sendTaxi(pickup: Pickup): Promise<Pickup> {
	return new Promise((resolve) => {
		setTimeout(() => resolve(pickup), tripOf(pickup));
	});
}

export type Phase = 'drive' | 'pull' | 'parked' | 'leave';

export type Cab = {
	call: number;
	corner: Corner;
	name: string;
	to: number;
	lane: number;
	drive: number;
	phase: Phase;
};

/** A taxi sent for `call`, heading for the corner at `to` on the drawing. */
export function dispatched(call: number, corner: Corner, to: number): Cab {
	const drive = Math.max(0, tripOf(corner) - PULL_MS);
	return { call, corner, name: nameOf(corner), to, lane: call % 2, drive, phase: 'drive' };
}

/** The taxi's next step once it has stopped moving, or undefined when it has gone. */
export function next(cab: Cab, newest: number): Cab | undefined {
	if (cab.phase === 'drive') {
		const phase = cab.call === newest ? 'pull' : 'leave';
		return { ...cab, phase };
	}
	if (cab.phase === 'pull') return { ...cab, phase: 'parked' };
	return undefined;
}

/** A taxi still pulling in belongs to an older call once you move the pin. */
export function overtaken(cab: Cab): Cab {
	if (cab.phase !== 'pull') return cab;
	return { ...cab, phase: 'leave' };
}

/** The corner a drop at `x` lands on, given each corner's x in the same units. */
export function nearest(x: number, spots: readonly number[]): Corner {
	let best = 0;
	spots.forEach((spot, i) => {
		const kept = spots[best] ?? spot;
		if (Math.abs(spot - x) < Math.abs(kept - x)) best = i;
	});
	return CORNERS[best]?.id ?? 'elm';
}

/** The corner one step left or right of `pickup`; from the start, right is the first corner. */
export function beside(pickup: Pickup, step: number): Corner {
	const at = CORNERS.findIndex((corner) => corner.id === pickup);
	const to = at < 0 ? (step > 0 ? 0 : -1) : at + step;
	const clamped = Math.max(0, Math.min(CORNERS.length - 1, to));
	return CORNERS[clamped]?.id ?? 'elm';
}

/** Names joined as people say them: "Elm", "Elm and Oak", "Elm, Oak and Ash". */
export function listed(names: readonly string[]): string {
	if (names.length < 2) return names.join('');
	return names.slice(0, -1).join(', ') + ' and ' + names.at(-1);
}

const seconds = (ms: number) => (ms === 1000 ? '1 second' : ms / 1000 + ' seconds');

export function describeCall(cab: Cab, others: readonly Cab[]): string {
	const said = `You wait at ${nameOf(cab.corner)}. A taxi is on its way, ${seconds(tripOf(cab.corner))} out.`;
	const driving = others.filter((one) => one.phase === 'drive' || one.phase === 'pull');
	if (driving.length === 0) return said;
	const list = listed(driving.map((one) => nameOf(one.corner)));
	const taxis = driving.length === 1 ? 'taxi' : 'taxis';
	return `${said} The ${taxis} for ${list} ${driving.length === 1 ? 'is' : 'are'} still driving there.`;
}

export const describeEmpty = (cab: Cab) =>
	`The taxi for ${nameOf(cab.corner)} got there after you moved, and drove off empty.`;

export const describePickup = (cab: Cab) =>
	`Your taxi is at ${nameOf(cab.corner)}.`;

export const describeSame = (pickup: Pickup) =>
	`You are already waiting at ${nameOf(pickup)}.`;
