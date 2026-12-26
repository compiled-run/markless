// Open the vents, for the Elements "point a label at its field" take: the sea seen side-on, a submarine on the surface with its forward and after main ballast tanks drawn in, the water that floods each tank, and the diving panel with two brass plates and two vent switches (lever up and a green bar when shut, lever down and a red circle when open).
import { YELLOW, arc, dab, dot, draw, loop, shade, sheet, write } from './kit.ts';
import type { Sheet } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { clipTo, pool } from '../../components/figures/ink/ink.ts';
import { centreOf, ellipse, roundRect } from '../../components/figures/ink/desk.ts';
import { BLUE, GREEN, RED, box, finish, onAccent, wave } from './computed-chain-kit.ts';

// The sea is 240 x 150 with the surface at y 70 and the bed at y 142. The boat is drawn in a 200 x 70 box placed at (20, 30): its hull runs x 12 to 186 between y 37 and 59, so its deck sits 3 above the surface.
const SURFACE = 70;
const BED = 142;
const TOP = 37;
const KEEL = 59;
const MID = 48;
const STEEL = '#b9c0c6';

function sea(): string {
	const s = sheet(9101);
	draw(s, wave(0, 240, SURFACE, 1.4, 22), 1.6);
	// Ripples under the surface, thinning with depth.
	for (const [x0, x1, y] of [[10, 52, 84], [70, 120, 80], [150, 206, 86], [26, 70, 104], [118, 150, 100], [190, 232, 110], [60, 96, 124], [160, 196, 128]] as const) draw(s, wave(x0, x1, y, 0.8, 14), 0.6);
	// The sea bed: sand, two rocks and some weed.
	draw(s, [[0, BED], [60, BED - 1.5], [130, BED + 0.5], [240, BED - 1]], 1.4);
	shade(s, box(0, BED + 1, 240, 150), -0.4, 3);
	for (const [x, r] of [[34, 7], [196, 9]] as const) {
		const rock = [...arc(x, BED, r, r * 0.7, 180, 360, 12)];
		loop(s, rock, 1.1);
		shade(s, rock, -0.9, 1.8);
	}
	for (const x of [70, 76, 150, 214]) draw(s, [[x, BED], [x - 2, BED - 8], [x + 1, BED - 14], [x - 1, BED - 20]], 0.8);
	// Sky: two clouds and a gull.
	for (const [x, y, w] of [[40, 18, 16], [176, 12, 12]] as const) draw(s, [...arc(x, y, w, 5, 180, 360, 12), ...arc(x + w * 0.9, y + 1, w * 0.55, 4, 270, 450, 8)], 0.9);
	draw(s, [[120, 22], [124, 19], [127, 22], [130, 19], [134, 22]], 0.9);
	return finish(s, '0 0 240 150', []);
}

// The hull outline: a round bow on the left, a straight middle and the stern tapering to the screw.
function hull(): P[] {
	const bow = arc(30, MID, 18, 11, 90, 270, 18);
	return [...bow, [150, TOP], [186, MID - 2.5], [186, MID + 2.5], [150, KEEL]];
}

const FORE: P[] = clipTo(hull(), box(10, 30, 48, 66));
const AFT: P[] = clipTo(hull(), box(148, 30, 178, 66));

function boat(): string {
	const s = sheet(9201);
	const body = hull();
	const sail: P[] = [[72, TOP], [76, 18], [96, 18], [102, TOP]];
	const planes: P[][] = [[[64, 26], [76, 24], [76, 28], [64, 28]], [[96, 24], [108, 26], [108, 28], [96, 28]]];
	const rudder: P[] = [[176, MID - 4], [186, 34], [192, 34], [190, MID - 2]];
	const fin: P[] = [[176, MID + 4], [186, 62], [192, 62], [190, MID + 2]];
	const screw = ellipse(191, MID, 2.4, 7, 14);
	let marks = '';
	dab(s, body, STEEL);
	dab(s, sail, STEEL);
	marks += onAccent(s, () => {
		loop(s, body, 1.7);
		loop(s, sail, 1.5);
		for (const plane of planes) loop(s, plane, 1.1);
		loop(s, rudder, 1.2);
		loop(s, fin, 1.2);
		loop(s, screw, 1.1);
		// The deck casing, the hatch, and the masts on the sail: periscope and snorkel.
		draw(s, [[20, TOP + 1.6], [150, TOP + 1.6]], 0.6);
		draw(s, [[120, TOP], [120, TOP - 2], [128, TOP - 2], [128, TOP]], 0.9);
		draw(s, [[84, 18], [84, 5], [88, 5], [88, 8]], 1.2);
		draw(s, [[92, 18], [92, 10]], 1);
		draw(s, [[73, 22], [99, 22]], 0.6);
		// The two bulkheads and the hatched water line under the hull.
		draw(s, [[48, TOP + 1], [48, KEEL - 1]], 1);
		draw(s, [[148, TOP + 1], [148, KEEL - 1]], 1);
		shade(s, [[30, KEEL - 4], [150, KEEL - 4], [150, KEEL], [30, KEEL]], -0.9, 1.6);
		// Each tank's vent on top and its flood holes underneath: air leaves by the vent, the sea comes in below.
		for (const x of [30, 162]) {
			draw(s, [[x - 3, TOP - 0.4], [x - 3, TOP - 2.6], [x + 3, TOP - 2.6], [x + 3, TOP - 0.4]], 0.9);
			for (const dx of [-6, 0, 6]) loop(s, roundRect(x + dx - 1.6, KEEL - 2.8, x + dx + 1.6, KEEL - 1.2, 0.6), 0.6);
		}
		// Portholes along the pressure hull, between the tanks.
		for (const x of [60, 112, 136]) loop(s, ellipse(x, MID - 1, 2.2, 2.2, 10), 0.8);
	});
	return finish(s, '0 0 200 70', [], marks);
}

// A tank's water, for one tank, drawn in the band y 36 to 60 of the boat.
function water(tank: P[]): string {
	const s = sheet(9301 + tank.length);
	// Kept inside the hull's ink, so the outline and bulkhead stay on top.
	dab(s, pool(tank, centreOf(tank), 0.84), BLUE);
	const marks = onAccent(s, () => {
		const [x0, x1] = [Math.min(...tank.map(([x]) => x)), Math.max(...tank.map(([x]) => x))];
		draw(s, wave(x0 + 3, x1 - 3, TOP + 4, 0.6, 6), 0.6);
	});
	return finish(s, '0 36 200 24', [], marks);
}

// The diving panel, 240 x 56: a steel plate with rivets; on each half a brass plate (x 10 to 70, y 8 to 44, then 120 more) and a switch at x 76, y 6.
function panel(): string {
	const s = sheet(9401);
	const plate = roundRect(3, 1, 237, 55, 4);
	const brass = [box(10, 8, 70, 44), box(130, 8, 190, 44)];
	for (const b of brass) dab(s, b, YELLOW);
	loop(s, plate, 1.7);
	shade(s, box(5, 49, 235, 53), -0.9, 2.2);
	for (const [x, y] of [[8, 6], [232, 6], [8, 50], [232, 50], [120, 6], [120, 50]] as const) loop(s, ellipse(x, y, 1.6, 1.6, 8), 0.7);
	draw(s, [[120, 12], [120, 44]], 0.7);
	const marks = onAccent(s, () => {
		for (const b of brass) {
			loop(s, b, 1.1);
			for (const [x, y] of [[b[0][0] + 3, 11], [b[1][0] - 3, 11], [b[0][0] + 3, 41], [b[1][0] - 3, 41]] as const) dot(s, x, y, 0.7);
		}
	});
	return finish(s, '0 0 240 56', [plate], marks);
}

// A vent switch, 36 x 40 per frame: the round mount and its lever, and the indicator light beside it. Frame 0 is shut (lever up, green bar), frame 1 is open (lever down, red circle).
function lever(s: Sheet, ox: number, open: boolean): string {
	const at = (pts: P[]): P[] => pts.map(([x, y]) => [x + ox, y]);
	const mount = at(ellipse(14, 20, 10, 10, 24));
	const bezel = at(ellipse(30.5, 20, 4.8, 4.8, 16));
	const tip = open ? 35 : 5;
	const bat = at(roundRect(12, Math.min(20, tip), 16, Math.max(20, tip), 2));
	const knob = at(ellipse(14, tip, 3.6, 3.6, 12));
	const light = open ? at(ellipse(30.5, 20, 2.8, 2.8, 12)) : at(roundRect(27.4, 18.8, 33.6, 21.2, 1));
	dab(s, mount, STEEL);
	dab(s, light, open ? RED : GREEN);
	dab(s, knob, '#e9e4d8');
	return onAccent(s, () => {
		loop(s, mount, 1.3);
		loop(s, at(ellipse(14, 20, 5, 5, 14)), 0.7);
		loop(s, bat, 1.2);
		loop(s, knob, 1.1);
		loop(s, bezel, 1);
		loop(s, light, 0.8);
	});
}

function switches(): string {
	const s = sheet(9501);
	const marks = lever(s, 0, false) + lever(s, 36, true);
	return finish(s, '0 0 72 40', [], marks);
}

write('elements-label-sea', sea());
write('elements-label-boat', boat());
write('elements-label-fore', water(FORE));
write('elements-label-aft', water(AFT));
write('elements-label-panel', panel());
write('elements-label-lever', switches());
