// Where the clean caddie drawing stands each club in the bag: the model's clubs, fanned so every grip stays inside the bag and the four heads stay apart.
import { CLUBS as MODEL, HOLD, LIFT, SHOULDER } from '../links-early-r6-caddie/caddie.ts';

// He leans only a little, so his hat stays clear of the putter in the bag.
const LEAN = 3;

/** Where the caddie holds each club in the bag, and how far it leans from upright there, in degrees. */
export const STANDS: Readonly<Record<string, { readonly hold: readonly [number, number]; readonly lean: number }>> = {
	chicken: { hold: [30, 93], lean: -48 },
	driver: { hold: [40, 88], lean: -26 },
	iron: { hold: [50, 87], lean: 1 },
	putter: { hold: [58, 92], lean: 37 },
};

const round1 = (value: number) => Math.round(value * 10) / 10;

function reach(px: number, py: number) {
	const lean = round1(Math.max(-LEAN, Math.min(0, (px - 62) * 0.15)));
	const dx = px - (SHOULDER.x + lean);
	const dy = py - LIFT - SHOULDER.y;
	return { lean, arm: round1(Math.hypot(dx, dy)), armTurn: round1((Math.atan2(dy, dx) * 180) / Math.PI) };
}

export const CLUBS = MODEL.map((model) => {
	const stand = STANDS[model.id] ?? { hold: model.hold, lean: model.lean };
	const angle = (stand.lean * Math.PI) / 180;
	const [px, py] = stand.hold;
	const up = { x: Math.sin(angle), y: -Math.cos(angle) };
	const head = { x: round1(px + up.x * (model.length - HOLD)), y: round1(py + up.y * (model.length - HOLD)) };
	const tip = { x: head.x + up.x * model.tip, y: head.y + up.y * model.tip };
	const left = Math.round(Math.min(head.x, tip.x) - 9);
	const top = Math.round(Math.min(head.y, tip.y) - 8);
	return {
		...model,
		hold: stand.hold,
		turn: round1(180 + stand.lean),
		head,
		/** The grip's end, inside the bag. */
		butt: { x: round1(px - up.x * HOLD), y: round1(py - up.y * HOLD) },
		...reach(px, py),
		slot: { left, top, width: Math.round(Math.abs(tip.x - head.x) + 18), height: Math.round(Math.max(head.y, tip.y) + 9 - top) },
	};
});

export type Club = (typeof CLUBS)[number];
export const clubOf = (id: string) => CLUBS.find((club) => club.id === id);
