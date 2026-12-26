// The caddie acts out the router's early fetch: rest on a club for 20 ms, focus it or press it, and he takes hold of it where it stands in the bag; a click on the club he has hold of goes to the golfer at once, a click on any other waits while he takes hold of it first.

/** The scene is 280 units wide; the ground is at y 150. */
export const GROUND = 150;
/** The ball's centre on its tee. */
export const TEE = { x: 138, y: 144 };
/** Every club is held by the caddie this far down the shaft from its grip's middle. */
export const HOLD = 39;
/** The golfer's hands at address. */
export const ADDRESS = { x: 136, y: 106 };
/** How far a club he has hold of rises in the bag. */
export const LIFT = 6;
/** His reaching shoulder when he stands at home; he leans toward a club, at most this far. */
export const SHOULDER = { x: 79, y: 90 };
const LEAN = 14;

type Seed = {
	readonly id: string;
	readonly name: string;
	readonly frame: number;
	readonly early: boolean;
	/** From the middle of the grip to the middle of the head; how far the drawn head reaches past that, and how far above it it begins. */
	readonly length: number;
	readonly tip: number;
	readonly neck: number;
	/** Where the caddie holds it in the bag, and how far it leans from upright there, in degrees. */
	readonly hold: readonly [number, number];
	readonly lean: number;
	/** Where its ball lands by the pin, and how high it flies. */
	readonly land: number;
	readonly peak: number;
};

const SEEDS: readonly Seed[] = [
	{ id: 'chicken', name: 'rubber chicken', frame: 3, early: true, length: 56, tip: 21, neck: 24, hold: [38, 88], lean: -60, land: 252, peak: 40 },
	{ id: 'driver', name: 'driver', frame: 0, early: true, length: 66, tip: 7, neck: 9, hold: [44, 88], lean: -20, land: 258, peak: 96 },
	{ id: 'iron', name: 'iron', frame: 1, early: true, length: 60, tip: 5, neck: 8, hold: [54, 88], lean: 10, land: 254, peak: 70 },
	{ id: 'putter', name: 'putter', frame: 2, early: true, length: 54, tip: 4, neck: 6, hold: [62, 88], lean: 36, land: 250, peak: 0 },
];

const round1 = (value: number) => Math.round(value * 10) / 10;

/** How far he leans toward a club, and his arm from his shoulder to its lifted grip point. */
function reach(px: number, py: number) {
	const lean = round1(Math.max(-LEAN, Math.min(0, (px - 62) * 0.6)));
	const dx = px - (SHOULDER.x + lean);
	const dy = py - LIFT - SHOULDER.y;
	return { lean, arm: round1(Math.hypot(dx, dy)), armTurn: round1((Math.atan2(dy, dx) * 180) / Math.PI) };
}

/** A club's sprite turns about the point he holds; turning it by `turn` points its head along (-sin, cos). */
function place(seed: Seed) {
	const angle = (seed.lean * Math.PI) / 180;
	const [px, py] = seed.hold;
	const up = { x: Math.sin(angle), y: -Math.cos(angle) };
	const head = { x: round1(px + up.x * (seed.length - HOLD)), y: round1(py + up.y * (seed.length - HOLD)) };
	const tip = { x: head.x + up.x * seed.tip, y: head.y + up.y * seed.tip };
	const left = Math.round(Math.min(head.x, tip.x) - 9);
	const top = Math.round(Math.min(head.y, tip.y) - 8);
	return {
		...seed,
		turn: round1(180 + seed.lean),
		head,
		/** At address the club is foreshortened so its head rests by the ball. */
		address: Math.round(((GROUND - 1 - ADDRESS.y) / (seed.length + seed.tip)) * 100) / 100,
		...reach(px, py),
		slot: { left, top, width: Math.round(Math.abs(tip.x - head.x) + 18), height: Math.round(Math.max(head.y, tip.y) + 9 - top) },
	};
}

export const CLUBS = SEEDS.map(place);
export type Club = (typeof CLUBS)[number];
export const clubOf = (id: string) => CLUBS.find((club) => club.id === id);

/** What the caddie is doing: nothing, taking hold of `held`, letting go of `out` and taking hold of `held`, or holding `held` still. */
export type Beat = 'home' | 'grip' | 'swap' | 'hold';
export type Phase = '' | 'wait' | 'pass' | 'hand' | 'swing' | 'land' | 'give' | 'stow';

export type Round = {
	/** The club under the pointer or focus. */
	readonly want: string;
	/** A club the pointer is on, waiting out its 20 ms rest. */
	readonly resting: string;
	readonly beat: Beat;
	readonly held: string;
	readonly out: string;
	/** The club clicked, how far its shot has got, and whether he did not have hold of it at the click. */
	readonly club: string;
	readonly phase: Phase;
	readonly late: boolean;
	readonly shots: number;
};

export const START: Round = { want: '', resting: '', beat: 'home', held: '', out: '', club: '', phase: '', late: false, shots: 0 };

/** He takes hold of the club wanted now, letting go of the one he has. */
function fetch(round: Round, id: string): Round {
	if (!id || round.beat === 'grip' || round.beat === 'swap' || (id === round.held && round.beat === 'hold')) return round;
	if (round.beat === 'hold') return { ...round, beat: 'swap', out: round.held, held: id };
	return { ...round, beat: 'grip', out: '', held: id };
}

/** The pointer or focus is on a club now, or on none; leaving changes nothing he holds. */
export function point(round: Round, id: string): Round {
	if (id === round.resting) return round;
	return { ...round, resting: clubOf(id)?.early ? id : '' };
}

/** 20 ms of rest or a focus (early clubs only), or a press: he takes hold of that club. */
export function rested(round: Round, id: string): Round {
	if (!clubOf(id)?.early || round.phase) return round;
	return fetch({ ...round, want: id }, id);
}

/** He has hold of the club: it is ready, or it goes to the golfer who is waiting for it. */
export function gripped(round: Round): Round {
	if (round.beat !== 'grip' && round.beat !== 'swap') return round;
	const next: Round = { ...round, beat: 'hold', out: '' };
	return next.phase === 'wait' && next.held === next.club ? { ...next, phase: 'pass' } : next;
}

/** The club he should have hold of next, if it is not the one he has: the clicked one, else the one under the pointer. */
export function chaseOf(round: Round): string {
	if (round.beat !== 'hold') return '';
	const id = round.phase === 'wait' ? round.club : round.phase ? '' : round.want;
	return id && id !== round.held ? id : '';
}

/** A moment after he has hold of a club, he moves on to the one wanted since. */
export const chase = (round: Round): Round => fetch(round, chaseOf(round));

/** A click: a club he has hold of goes to the golfer at once; for any other the golfer waits while he takes hold of it. */
export function click(round: Round, id: string): Round {
	if (round.phase || !clubOf(id)) return round;
	const ready = round.beat === 'hold' && round.held === id;
	const next: Round = { ...round, club: id, late: !ready, want: id, shots: round.shots + 1 };
	if (ready) return { ...next, phase: 'pass' };
	return fetch({ ...next, phase: 'wait' }, id);
}

const AFTER: Readonly<Record<Phase, Phase>> = { '': '', wait: 'wait', pass: 'hand', hand: 'swing', swing: 'land', land: 'give', give: 'stow', stow: '' };

/** A part of the shot has finished; once the club is back in its place he keeps hold of it, unless it is the chicken. */
export function shot(round: Round): Round {
	if (!round.phase || round.phase === 'wait') return round;
	if (round.phase !== 'stow') return { ...round, phase: AFTER[round.phase] };
	const early = clubOf(round.club)?.early;
	return { ...round, phase: '', club: '', late: false, beat: early ? 'hold' : 'home', held: early ? round.club : '' };
}

export type Place = 'bag' | 'grip' | 'hold' | 'swap-out' | 'swap-in' | 'pass' | 'hand' | 'swing' | 'follow' | 'give' | 'stow';

export function placeOf(round: Round, id: string): Place {
	if (id === round.club && round.phase && round.phase !== 'wait') return round.phase === 'land' ? 'follow' : round.phase;
	if (round.beat === 'swap' && id === round.out) return 'swap-out';
	if (id !== round.held) return 'bag';
	if (round.beat === 'grip') return 'grip';
	if (round.beat === 'swap') return 'swap-in';
	return round.beat === 'hold' ? 'hold' : 'bag';
}

/** The caddie's pose: at home, reaching into the bag, or holding a club out to the golfer. */
export function caddieOf(round: Round): 'idle' | 'grab' | 'offer' {
	if (round.phase === 'pass' || round.phase === 'hand' || round.phase === 'give') return 'offer';
	if (round.phase === 'stow') return 'grab';
	if (round.phase === 'swing' || round.phase === 'land') return 'idle';
	return round.beat === 'home' ? 'idle' : 'grab';
}

export type Golfer = 'idle' | 'ask' | 'hand' | 'swing' | 'follow' | 'give';

export function golferOf(round: Round): Golfer {
	if (round.phase === 'land') return 'follow';
	if (round.phase === 'wait' || (round.phase === 'pass' && round.late)) return 'ask';
	if (round.phase === 'pass' || round.phase === 'stow') return 'idle';
	return round.phase || 'idle';
}

/** The ball: on the tee, in the air, or by the pin until it is put back. */
export function ballOf(round: Round): 'tee' | 'fly' | 'down' {
	if (round.phase === 'swing') return 'fly';
	return round.phase === 'land' || round.phase === 'give' ? 'down' : 'tee';
}

export function say(round: Round): string {
	const name = clubOf(round.club)?.name;
	if (round.phase === 'wait') return `The caddie did not have hold of the ${name}: the golfer waits while he takes it.`;
	if (round.phase === 'pass') return `The caddie hands over the ${name}.`;
	if (round.phase === 'swing') return round.late ? `The golfer swings the ${name}, later.` : `The golfer swings the ${name} at once.`;
	if (round.phase === 'land') return 'The ball lands by the pin.';
	const held = clubOf(round.held)?.name;
	if (round.beat === 'hold' && !round.phase && held) return `The caddie has hold of the ${held}, ready.`;
	return '';
}
