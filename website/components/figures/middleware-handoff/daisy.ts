import { arc, box, curve, ellipse, pen, type P } from './pen.ts';

function face(index: number) {
	const p = pen(254 + index);
	const ink = 'on-accent';
	for (const x of [554, 593]) {
		if (index === 0 || (index === 1 && x === 593))
			p.line(arc(x, 116, 7, 8, Math.PI, Math.PI * 2), 4, ink);
		else {
			p.fill(ellipse(x - 3, 112, 5, 9), ink);
			p.fill(ellipse(x - 4, 109, 1.8, 2), 'cream');
		}
		p.fill(ellipse(x + (x < 570 ? -8 : 8), 129, 8, 4), 'pink');
	}
	if (index === 2)
		p.line(
			curve([
				[561, 134],
				[574, 142],
				[587, 134],
			]),
			3.8,
			ink,
		);
	else {
		p.fill(
			curve([
				[556, 130],
				[574, 133],
				[592, 130],
				[586, 143],
				[571, 149],
				[561, 142],
				[556, 130],
			]),
			ink,
		);
		p.fill(
			curve([
				[565, 142],
				[574, 138],
				[582, 143],
				[574, 146],
				[565, 142],
			]),
			'pink',
		);
	}
	return { index, layers: p.layers };
}

export function daisy() {
	const back = pen(321);
	back.shade(box(44, 50, 217, 265, 4), 4);
	back.form(
		[
			[46, 27],
			[218, 50],
			[190, 265],
			[18, 240],
		],
		'paper',
	);
	back.shade(
		[
			[40, 56],
			[213, 52],
			[209, 114],
			[193, 241],
			[157, 251],
			[23, 239],
		],
		4,
	);
	back.form(
		[
			[28, 49],
			[198, 27],
			[227, 236],
			[52, 260],
		],
		'figure-sheet',
	);
	back.shade([
		[202, 65],
		[222, 233],
		[149, 242],
		[149, 73],
	]);
	const card = pen(109);
	card.form(box(33, 40, 207, 250, 3), 'figure-sheet', 3.1);
	card.form(box(45, 53, 195, 201, 2), 'note-cast', 1.4);
	for (const x of [60, 180]) {
		const s = x < 120 ? -1 : 1;
		card.line(
			[
				[x - 5 * s, 217],
				[x + 3 * s, 225],
				[x - 5 * s, 232],
			],
			3.6,
		);
	}
	const p = pen(616);
	p.shade(ellipse(589, 270, 76, 8), 4);
	p.line(
		curve([
			[573, 134],
			[569, 178],
			[585, 236],
		]),
		13,
	);
	p.line(
		curve([
			[573, 134],
			[569, 178],
			[585, 236],
		]),
		8,
		'green-soft',
	);
	for (const s of [1, -1]) {
		const x = 576;
		const y = 224;
		const leaf = curve([
			[x, y],
			[x + 15 * s, y - 31],
			[x + 66 * s, y - 45],
			[x + 56 * s, y - 12],
			[x + 28 * s, y + 1],
			[x, y],
		]);
		p.form(leaf, 'green-soft', 2.8);
		p.line(
			curve([
				[x + s * 4, y - 1],
				[x + s * 21, y - 16],
				[x + s * 59, y - 39],
			]),
			2,
			'on-accent',
		);
		for (let i = 0; i < 3; i++)
			p.line(
				[
					[x + s * (15 + i * 9), y - 12 - i * 5],
					[x + s * (15 + i * 9), y - 23 - i * 5],
				],
				1.5,
				'on-accent',
			);
	}
	const pot: P[] = [
		[535, 224],
		[620, 224],
		[610, 269],
		[547, 269],
	];
	p.form(pot, 'figure-kraft', 3.2);
	p.shade(
		[
			[538, 236],
			[613, 236],
			[609, 269],
			[579, 269],
			[600, 243],
			[540, 243],
		],
		3.5,
		-1,
		'on-accent',
	);
	p.form(box(527, 220, 628, 234, 4), 'figure-kraft');
	p.shade(box(600, 222, 625, 232), 3, -0.96, 'on-accent');
	p.line(
		[
			[552, 245],
			[555, 257],
		],
		2.6,
		'cream',
	);
	const petals = Array.from({ length: 176 }, (_, i): P => {
		const a = (i * Math.PI) / 88;
		const r = 73 + 14 * Math.cos(a * 11 + 0.5);
		return [575 + Math.cos(a) * r, 118 + Math.sin(a) * r];
	});
	p.form(petals, 'figure-sheet', 3.4);
	for (let i = 0; i < 11; i++) {
		const a = (i * 2 * Math.PI - 0.5) / 11;
		for (const n of [-1, 0, 1]) {
			const b = a + n * 0.08;
			const r = 66 - 4 * n * n;
			p.line(
				[
					[575 + Math.cos(b) * 46, 118 + Math.sin(b) * 46],
					[575 + Math.cos(b) * r, 118 + Math.sin(b) * r],
				],
				1.7,
			);
		}
	}
	p.form(ellipse(575, 118, 49, 49), 'apricot', 3.2);
	p.shade(arc(575, 118, 47, 47, 0.55, 2.02), 3.8, -0.8, 'on-accent');
	const talk = pen(142);
	const bubble = curve([
		[241, 116],
		[265, 74],
		[357, 57],
		[447, 75],
		[477, 114],
		[467, 142],
		[490, 164],
		[450, 157],
		[367, 177],
		[275, 164],
		[241, 116],
	]);
	talk.shade(
		bubble.map(([x, y]): P => [x + 3, y + 8]),
		4,
	);
	talk.form(bubble, 'figure-sheet', 3.2);
	for (const [x, y, d] of [
		[312, 211, 13],
		[341, 222, 6],
		[453, 42, 10],
		[646, 32, 12],
	] as const) {
		talk.fill([
			[x, y - d],
			[x + 2, y - 2],
			[x + d * 0.75, y],
			[x + 2, y + 2],
			[x, y + d],
			[x - 2, y + 2],
			[x - d * 0.75, y],
			[x - 2, y - 2],
		]);
	}
	return {
		stack: back.layers,
		card: card.layers,
		plant: p.layers,
		faces: [0, 1, 2].map(face),
		bubble: talk.layers,
	};
}
