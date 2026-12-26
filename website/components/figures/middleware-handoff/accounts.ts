import { arc, box, curve, ellipse, pen, type P } from './pen.ts';

function portrait(index: number) {
	const p = pen(220 + index * 81);
	const disk = ellipse(52, 51, 44, 44);
	p.shade(ellipse(54, 55, 46, 46));
	p.paint(disk, 'pink');
	p.edge(disk, 3);
	const face = ellipse(52, 53, 29, 32);
	if (index === 0) {
		const curls = Array.from({ length: 88 }, (_, i): P => {
			const a = (i * Math.PI) / 44;
			const r = 35 + 3.7 * Math.sin(11 * a);
			return [49 + r * Math.cos(a), 44 + r * Math.sin(a)];
		});
		p.form(curls);
		p.shade(curls, 2.8);
		p.shade(curls, 4, 0.62);
		p.form(face);
		p.form(
			curve([
				[24, 49],
				[23, 30],
				[46, 16],
				[78, 30],
				[81, 45],
				[66, 39],
				[61, 30],
				[42, 45],
				[24, 49],
			]),
		);
		for (const x of [42, 69]) {
			p.edge(ellipse(x, 55, 12, 11), 3);
			p.fill(ellipse(x + 2, 55, 2.8, 4.5));
		}
		p.line(
			[
				[53, 54],
				[58, 54],
			],
			3,
		);
		p.line(
			curve([
				[47, 70],
				[55, 74],
				[64, 69],
			]),
			3,
		);
		p.fill(ellipse(22, 67, 3, 5), 'on-accent');
	} else if (index === 1) {
		p.form(face);
		p.shade([...arc(52, 53, 29, 32, 0.28, 2.88), [29, 64], [51, 71], [76, 63]], 3);
		p.form(
			curve([
				[20, 37],
				[30, 17],
				[55, 10],
				[80, 24],
				[82, 41],
				[48, 36],
				[20, 37],
			]),
		);
		p.form(box(17, 33, 86, 46, 6), 'figure-sheet', 2);
		for (let x = 25; x < 84; x += 6)
			p.line(
				[
					[x, 36],
					[x - 2, 43],
				],
				1.5,
			);
		for (const x of [36, 60]) p.fill(ellipse(x, 55, 3.3, 5));
		p.line(
			curve([
				[48, 53],
				[43, 63],
				[50, 64],
			]),
		);
		p.line(
			curve([
				[40, 70],
				[51, 72],
				[61, 67],
			]),
			3.4,
		);
	} else {
		p.form(ellipse(52, 60, 29, 24));
		p.form([
			[21, 44],
			[32, 15],
			[51, 21],
			[71, 16],
			[83, 44],
		]);
		p.shade(
			[
				[21, 44],
				[26, 32],
				[79, 32],
				[83, 44],
			],
			2.7,
		);
		p.form(ellipse(52, 45, 42, 5));
		for (const x of [37, 66]) {
			p.fill(ellipse(x, 59, 12, 10));
			p.line(
				[
					[x - 7, 61],
					[x - 1, 53],
				],
				2.8,
				'figure-sheet',
			);
		}
		p.line(
			[
				[49, 58],
				[55, 58],
			],
			4,
		);
		p.line([
			[44, 73],
			[58, 73],
		]);
	}
	return p.layers;
}

export function accounts() {
	const p = pen(713);
	p.shade(box(260, 99, 670, 347, 15), 4);
	p.form(box(249, 86, 658, 333, 14), 'figure-sheet', 3.4);
	p.line(
		[
			[249, 125],
			[656, 125],
		],
		2,
	);
	for (let i = 0; i < 3; i++) p.form(ellipse(269 + i * 16, 106, 4, 4), 'paper', 1.5);
	p.fill(ellipse(528, 100, 5.2, 5.8));
	p.fill(
		curve([
			[518, 116],
			[521, 109],
			[528, 107],
			[535, 109],
			[538, 116],
			[518, 116],
		]),
	);
	p.edge(box(284, 266, 620, 312, 21), 1.8);
	p.line(
		[
			[305, 280],
			[305, 298],
		],
		2.6,
	);
	p.line(
		[
			[578, 300],
			[586, 287],
			[578, 276],
			[604, 287],
			[578, 300],
		],
		2.4,
	);
	p.line([
		[586, 287],
		[602, 287],
	]);
	const bloom = Array.from({ length: 144 }, (_, i): P => {
		const a = (i * Math.PI) / 72;
		const r = 40 + 10 * Math.cos(9 * a);
		return [350 + r * Math.cos(a), 196 + r * Math.sin(a)];
	});
	p.fill(bloom, 'cream');
	p.shade(bloom, 4, -0.8, 'on-accent');
	p.edge(bloom, 2.4, 'on-accent');
	p.form(ellipse(350, 196, 27, 27));
	for (const x of [343, 359]) p.fill(ellipse(x, 190, 2.9, 5.5));
	p.line(
		curve([
			[338, 200],
			[350, 210],
			[364, 199],
		]),
		3,
	);
	for (const [x, y, r] of [
		[296, 161, 9],
		[402, 156, 13],
		[292, 214, 6],
	] as const) {
		p.fill([
			[x, y - r],
			[x + r * 0.24, y - 2],
			[x + r * 0.8, y],
			[x + r * 0.24, y + 2],
			[x, y + r],
			[x - 2, y + 2],
			[x - r * 0.8, y],
			[x - 2, y - 2],
		]);
	}
	const check = pen(89);
	check.line(
		[
			[80, 77],
			[89, 89],
			[106, 62],
		],
		9,
		'figure-sheet',
	);
	check.line(
		[
			[80, 77],
			[89, 89],
			[106, 62],
		],
		5,
	);
	return {
		screen: p.layers,
		check: check.layers,
		visitors: ['Ada', 'Kit', 'Guest'].map((label, index) => {
			const y = 63 + 113 * index;
			const arrow = pen(416 + index);
			const tip = 118 + index * 62;
			arrow.line(
				curve([
					[index === 2 ? 203 : 168, y],
					[216, y],
					[226, tip],
					[244, tip],
				]),
				2.6,
			);
			arrow.line(
				[
					[232, tip - 9],
					[244, tip],
					[232, tip + 10],
				],
				3,
			);
			return { label, index, parts: portrait(index), arrow: arrow.layers[0]?.path ?? '' };
		}),
	};
}
