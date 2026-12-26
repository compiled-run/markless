import { arc, box, curve, ellipse, pen, type P } from './pen.ts';

type Pen = ReturnType<typeof pen>;

function penguin(p: Pen, x: number, y: number, size: number, tilt: number) {
	const place = (points: P[]) =>
		points.map(([a, b]): P => [
			x + size * (a * Math.cos(tilt) - b * Math.sin(tilt)),
			y + size * (a * Math.sin(tilt) + b * Math.cos(tilt)),
		]);
	const black = 'on-accent';
	const wave = tilt > 0.5;
	const belly = place(ellipse(3, 2, 35, 49));
	for (const dx of [-14, 14]) {
		const foot = place(ellipse(dx + 6, 49, 15, 5));
		p.fill(foot, 'highlight');
		p.edge(foot, 2, black);
	}
	p.fill(belly, black);
	p.shade(place(arc(1, 1, 31, 46, 1.8, 4.9)), 3, -0.95, 'cream');
	p.edge(belly, 2.5);
	p.fill(place(ellipse(12, 12, 24, 34)), 'cream');
	p.fill(place(ellipse(13, -20, 21, 21)), 'cream');
	const beak = place([
		[28, -23],
		[47, -17],
		[29, -12],
	]);
	p.fill(beak, 'highlight');
	p.edge(beak, 2, black);
	p.fill(place(ellipse(18, -25, 3.4, 5)), black);
	p.fill(place(ellipse(9, -14, 6, 3.5)), 'pink');
	const wing = place(
		curve(
			wave
				? [
						[-14, 2],
						[-40, 4],
						[-62, 25],
						[-39, 29],
						[-7, 16],
						[-14, 2],
					]
				: [
						[-15, 0],
						[-35, 13],
						[-40, 34],
						[-22, 28],
						[-10, 17],
						[-15, 0],
					],
		),
	);
	p.fill(wing, black);
	p.edge(wing, 1.6);
	p.line(
		place([
			[-19, 9],
			[-29, 15],
			[-34, 24],
		]),
		1.7,
		'cream',
	);
	const scarf = place(
		curve([
			[-20, -10],
			[-49, -7],
			[-65, -15],
			[-78, -11],
			[-71, -4],
			[-73, 1],
			[-55, 0],
			[-40, 6],
			[-19, 2],
			[-20, -10],
		]),
	);
	p.fill(scarf, 'pink');
	p.edge(scarf, 2, black);
	const band = place(box(-32, -9, 37, 2, 5));
	p.fill(band, 'pink');
	p.edge(band, 2, black);
	for (const dx of [-60, -50, -21, -10, 2, 14, 26])
		p.line(
			place([
				[dx, -7],
				[dx - 2, 0],
			]),
			1.8,
			'cream',
		);
}

function waves(p: Pen, left: number, right: number, y: number) {
	const points = Array.from({ length: 65 }, (_, i): P => [
		left + ((right - left) * i) / 64,
		y + 5 * Math.abs(Math.sin((i * Math.PI) / 8)),
	]);
	p.fill([...points, [right, 294], [left, 294]], 'tide');
	p.line(points, 2);
	for (let x = left + 9; x < right - 25; x += 34) {
		p.line(
			[
				[x, y + 14],
				[x + 18, y + 13],
			],
			1.7,
			'on-accent',
		);
		if (y < 266)
			p.line(
				[
					[x + 8, y + 26],
					[x + 18, y + 25],
				],
				1.5,
				'on-accent',
			);
	}
}

function preview() {
	const p = pen(4502);
	for (const [l, r] of [
		[8, 194],
		[205, 375],
	] as const) {
		p.form(box(l, 78, r, 296, 2), 'figure-sheet', 3.8);
		waves(p, l + 2, r - 2, 258);
	}
	const cliff: P[] = [
		[10, 218],
		[44, 209],
		[117, 216],
		[150, 226],
		[128, 244],
		[118, 294],
		[10, 294],
	];
	p.fill(cliff, 'figure-sheet');
	p.shade(
		[
			[10, 247],
			[121, 242],
			[116, 293],
			[10, 294],
		],
		4,
	);
	p.line(
		[
			[10, 219],
			[47, 209],
			[117, 216],
			[151, 227],
			[128, 244],
			[117, 296],
		],
		3,
	);
	p.line(
		[
			[11, 244],
			[35, 237],
			[37, 242],
			[83, 235],
			[128, 244],
		],
		2,
	);
	p.line(
		[
			[98, 239],
			[81, 254],
			[86, 264],
			[60, 285],
		],
		1.6,
	);
	penguin(p, 95, 172, 1, 0.21);
	for (const [x, y, w] of [
		[32, 111, 15],
		[64, 99, 10],
		[326, 116, 18],
	] as const) {
		p.line(
			curve([
				[x - w, y - 5],
				[x - 3, y - 3],
				[x, y + 2],
				[x + 3, y - 4],
				[x + w, y - 8],
			]),
			1.9,
		);
	}
	for (const [x, y] of [
		[143, 139],
		[153, 151],
		[156, 164],
	] as const)
		p.line(
			[
				[x, y],
				[x + 16, y - 7],
			],
			2.2,
		);
	for (let i = 0; i < 6; i++) {
		const x = 217 + i * 4;
		const y = 170 + i * 9;
		p.line(
			[
				[x, y],
				[x + 30 - (i % 2) * 9, y + 14],
			],
			1.9,
		);
	}
	penguin(p, 292, 174, 0.98, 1.28);
	for (const [x, y] of [
		[347, 230],
		[338, 239],
		[360, 243],
	] as const)
		p.fill(ellipse(x, y, 2, 3));
	return p.layers;
}

function lastPanel() {
	const p = pen(929);
	p.form(box(386, 78, 672, 296, 2), 'figure-sheet', 3.8);
	const tail = curve([
		[595, 218],
		[613, 197],
		[618, 177],
		[597, 164],
		[591, 135],
		[615, 143],
		[627, 162],
		[642, 147],
		[664, 145],
		[655, 168],
		[636, 180],
		[622, 219],
		[601, 245],
		[595, 218],
	]);
	p.form(tail, 'whale', 2.8);
	const whale = curve([
		[412, 242],
		[417, 197],
		[446, 172],
		[482, 166],
		[549, 186],
		[592, 208],
		[628, 202],
		[601, 249],
		[545, 277],
		[461, 276],
		[412, 242],
	]);
	p.form(whale, 'whale', 3);
	const chin = curve([
		[413, 235],
		[449, 247],
		[508, 239],
		[537, 226],
		[584, 240],
		[596, 248],
		[542, 279],
		[453, 276],
		[413, 245],
		[413, 235],
	]);
	p.fill(chin, 'cream');
	p.line(
		curve([
			[412, 235],
			[451, 247],
			[509, 239],
			[533, 225],
		]),
		3.6,
		'on-accent',
	);
	for (let i = 0; i < 7; i++) {
		const x = 428 + i * 15;
		const y = 249 - Math.pow((x - 460) / 19, 2);
		p.line(
			curve([
				[x, y],
				[x + 4, y + 10],
				[x + 13, y + 21],
			]),
			1.6,
			'on-accent',
		);
	}
	p.fill(ellipse(473, 211, 6.8, 9), 'on-accent');
	p.fill(ellipse(475, 208, 2.6, 3), 'cream');
	p.fill(ellipse(493, 222, 11, 5), 'pink');
	p.line(
		curve([
			[459, 198],
			[466, 193],
			[475, 193],
		]),
		2.7,
		'on-accent',
	);
	p.line(
		curve([
			[525, 220],
			[534, 223],
			[539, 231],
		]),
		2.5,
		'on-accent',
	);
	p.form(
		curve([
			[552, 209],
			[584, 218],
			[606, 242],
			[573, 241],
			[546, 226],
		]),
		'whale',
		2.3,
	);
	p.shade(
		[
			[552, 221],
			[592, 230],
			[600, 241],
			[573, 237],
		],
		3,
		-0.75,
		'on-accent',
	);
	penguin(p, 512, 131, 0.8, -0.14);
	for (const [x, y] of [
		[552, 106],
		[560, 121],
		[561, 136],
	] as const)
		p.line(
			[
				[x, y],
				[x + 18, y - 10],
			],
			2.7,
		);
	for (const [x, y] of [
		[404, 232],
		[418, 250],
		[636, 235],
		[651, 246],
		[613, 252],
	] as const) {
		p.form(ellipse(x, y, 4, 8), 'tide', 1.5);
	}
	waves(p, 388, 670, 261);
	return p.layers;
}

function cover() {
	const p = pen(122);
	p.form(box(386, 78, 672, 296, 2), 'figure-sheet', 3.8);
	p.shade(box(392, 84, 666, 290), 6, -0.95);
	p.shade(box(392, 84, 666, 290), 11, 0.95);
	const lock = curve([
		[501, 197],
		[501, 158],
		[508, 141],
		[528, 134],
		[548, 141],
		[556, 158],
		[556, 197],
	]);
	p.line(lock, 20);
	p.line(lock, 12, 'figure-sheet');
	p.form(box(481, 173, 576, 241, 8), 'lock', 3.6);
	p.fill(ellipse(529, 201, 9, 10), 'on-accent');
	p.fill(
		[
			[526, 205],
			[531, 205],
			[536, 224],
			[522, 224],
		],
		'on-accent',
	);
	return p.layers;
}

export function strip() {
	const p = pen(421);
	p.form(box(291, 10, 389, 61, 26), 'figure-control', 3);
	const thumb = pen(524);
	thumb.form(ellipse(317, 35.5, 21, 21), 'figure-sheet', 2.6);
	for (const dx of [-6, 0, 6])
		thumb.line(
			[
				[317 + dx, 29],
				[317 + dx, 42],
			],
			1.8,
		);
	return {
		track: p.layers,
		thumb: thumb.layers,
		preview: preview(),
		ending: lastPanel(),
		cover: cover(),
	};
}
