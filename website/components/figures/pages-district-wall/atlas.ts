import { ellipse, jitter, roundRect } from '../ink/desk.ts';
import { hatch, line, outline, pathOf, stroke, type P } from '../ink/ink.ts';
import { COAST, REGIONS } from '../pages-district-shared/country.ts';

const shape = (points: P[]) => pathOf(points, true);
const scale = (points: P[]) => points.map(([x, y]): P => [x * 3, y * 3]);

function water() {
	let waves = '';
	for (const [x, y, length] of [
		[14, 123, 48],
		[27, 130, 21],
		[13, 207, 28],
		[4, 280, 39],
		[521, 157, 51],
		[549, 165, 33],
		[526, 319, 59],
		[541, 326, 20],
		[486, 412, 67],
		[143, 426, 38],
		[396, 439, 33],
	] as const) {
		const crest = Array.from({ length }, (_, k): P => [x + k, y + 2 * Math.sin(k * 0.36)]);
		waves += stroke(crest, { seed: y, w: 1.4, wobble: 0.32 });
	}
	const dial = ellipse(550, 96, 20, 20);
	let rose = outline(dial, { seed: 9, w: 1.3 });
	let needle = '';
	for (const [dx, dy] of [
		[0, -30],
		[26, 0],
		[0, 30],
		[-26, 0],
	] as const) {
		const tip: P = [550 + dx, 96 + dy];
		const side: P = [550 - dy / 5, 96 + dx / 5];
		needle += shape([[550, 96], tip, side]);
		rose += stroke([side, tip, [550 + dy / 5, 96 - dx / 5]], {
			seed: 32 + dx,
			w: 1.7,
			over: 0.5,
			wobble: 0.25,
		});
	}
	return { waves, rose, needle };
}

function hills() {
	let peaks = '';
	let snow = '';
	let ridges = '';
	let shade = '';
	for (const [x, y, h] of [
		[93, 84, 8],
		[102, 81, 12],
		[112, 84, 9],
		[35, 109, 6],
		[41, 110, 4],
	] as const) {
		const peak = scale([
			[x - h, y],
			[x - h * 0.57, y - h * 0.35],
			[x, y - h],
			[x + h * 0.5, y - h * 0.43],
			[x + h, y],
		]);
		const cap = scale([
			[x - h * 0.41, y - h * 0.53],
			[x, y - h],
			[x + h * 0.45, y - h * 0.5],
			[x + h * 0.12, y - h * 0.63],
			[x - h * 0.05, y - h * 0.46],
			[x - h * 0.19, y - h * 0.63],
		]);
		peaks += shape(peak);
		snow += shape(cap);
		ridges += line(peak, { seed: x, w: 1.9, wobble: 0.4, over: 0.5 });
		shade += hatch(
			scale([
				[x, y - h],
				[x + h, y],
				[x + 1, y - 1],
			]),
			-0.93,
			2.3,
			y,
		);
	}
	return { peaks, snow, ridges, shade };
}

function woods() {
	let trees = '';
	let ink = '';
	for (const [x, y, h] of [
		[32, 53, 6],
		[37, 55, 8],
		[42, 56, 5],
		[75, 36, 6],
		[79, 37, 4],
		[64, 77, 6],
		[68, 78, 5],
		[115, 42, 6],
		[119, 42, 4],
		[160, 80, 5],
		[165, 80, 7],
		[170, 81, 5],
		[112, 126, 7],
		[117, 127, 5],
		[81, 103, 6],
		[86, 103, 4],
	] as const) {
		const pine = scale([
			[x - h * 0.42, y],
			[x - h * 0.18, y - h * 0.45],
			[x - h * 0.3, y - h * 0.4],
			[x, y - h],
			[x + h * 0.32, y - h * 0.37],
			[x + h * 0.2, y - h * 0.42],
			[x + h * 0.4, y],
		]);
		trees += shape(pine);
		ink += outline(pine, { seed: x, w: 1.15, wobble: 0.23, over: 0.3 });
		ink += stroke(
			scale([
				[x, y - h * 0.54],
				[x, y + 1.5],
			]),
			{ seed: y, w: 1.5, wobble: 0.1 },
		);
	}
	return { trees, ink };
}

function stamp() {
	const paper: P[] = [];
	for (const [x, y, dx, dy] of [
		[2, 2, 1, 0],
		[102, 2, 0, 1],
		[102, 102, -1, 0],
		[2, 102, 0, -1],
	] as const) {
		for (let d = 0; d < 100; d += 10) {
			for (const [along, inset] of [
				[0, 0],
				[2, 0],
				[3, 2],
				[5, 3],
				[7, 2],
				[8, 0],
			] as const) {
				paper.push([x + dx * (d + along) - dy * inset, y + dy * (d + along) + dx * inset]);
			}
		}
	}
	const field = roundRect(10, 10, 94, 72, 2);
	return {
		paper: shape(paper),
		picture: shape(field),
		edge:
			outline(paper, { seed: 74, w: 1.25, heavy: 0.65, wobble: 0.18, over: 0.2 }) +
			outline(field, { seed: 79, w: 1.05, wobble: 0.2 }),
		redact: [29, 42, 55].map((y) =>
			stroke(
				[
					[19, y],
					[51, y - 1],
					[85, y],
				],
				{ seed: y, w: 9 },
			),
		),
	};
}

export function atlas() {
	const coast = scale(COAST);
	const patch = scale(REGIONS.find(({ number }) => !number)!.points);
	const borders = REGIONS.map(({ points }, i) =>
		outline(scale(points), { seed: i + 102, w: 1.6, over: 0.38, wobble: 0.31 }),
	).join('');
	const spot = jitter(ellipse(25, 25, 21.8, 21.8), 50, 0.95);
	const slip = jitter(roundRect(3, 4, 89, 48, 3), 13, 1.4);
	const frame = roundRect(1, 1, 559, 158, 14);
	return {
		coast: shape(coast),
		shore: outline(coast, { seed: 12, w: 2.8, heavy: 1.5, over: 0.6, wobble: 0.58 }),
		borders,
		water: water(),
		hills: hills(),
		woods: woods(),
		patch: hatch(patch, -0.85, 3.1, 53) + hatch(patch, 0.85, 3.5, 66),
		slip: shape(slip),
		slipInk: outline(slip, { seed: 84, w: 2, heavy: 1.1, wobble: 0.45 }),
		scribble: [0, 56]
			.map((dx) => hatch(roundRect(9 + dx, 10, 27 + dx, 42, 2), -1.1, 3, 6 + dx))
			.join(''),
		spot: shape(spot),
		ring: outline(spot, { seed: 21, w: 2.1, heavy: 0.55, wobble: 0.4 }),
		screen: shape(frame),
		edge: outline(frame, { seed: 41, w: 2.2, heavy: 1, wobble: 0.55, over: 0.4 }),
		rule: line(
			[
				[1, 3],
				[182, 3.2],
				[420, 2.6],
				[559, 3.2],
			],
			{ seed: 36, w: 1.65, wobble: 0.35 },
		),
		dots: [6, 19, 32]
			.map((x) => outline(ellipse(x, 6, 4, 4), { seed: x, w: 1.55, wobble: 0.28, over: 0.4 }))
			.join(''),
		stamp: stamp(),
	};
}
