import { arc, box, curve, ellipse, pen, type P } from './pen.ts';
import { seeded } from '../ink/ink.ts';

export function coast() {
	const p = pen(541);
	const random = seeded(517);
	const sheet: P[] = [
		[19, 19],
		[653, 19],
		[653, 248],
		[573, 325],
		[19, 325],
	];
	p.shade([
		[30, 332],
		[31, 29],
		[665, 29],
		[664, 262],
		[584, 338],
		[30, 338],
	]);
	p.form(sheet, 'figure-sheet', 3.2);
	p.line(
		[
			[31, 12],
			[29, 332],
		],
		1.1,
		'pencil',
	);
	p.line(
		[
			[11, 311],
			[574, 314],
		],
		1,
		'pencil',
	);
	p.line(
		[
			[337, 31],
			[336, 309],
		],
		1.7,
	);
	p.edge(box(38, 37, 319, 303, 2), 1.7);
	p.line(
		[
			[40, 213],
			[318, 213],
		],
		1.5,
	);
	p.edge(ellipse(255, 110, 34, 34), 2.1);
	for (let i = 0; i < 23; i++) {
		const a = (i * Math.PI * 2) / 23;
		const r = 44 + random() * 18;
		p.line(
			[
				[255 + 39 * Math.cos(a), 110 + 39 * Math.sin(a)],
				[255 + r * Math.cos(a), 110 + r * Math.sin(a)],
			],
			1.3,
		);
	}
	const cliff: P[] = [
		[39, 74],
		[73, 85],
		[101, 131],
		[126, 137],
		[167, 178],
		[199, 181],
		[216, 205],
		[210, 216],
		[39, 222],
	];
	p.form(cliff, 'paper', 2);
	p.shade(cliff, 4.3, -1.27);
	const cypress = (x: number, y: number, h: number) => {
		const leaves = curve([
			[x, y],
			[x - 7, y - 21],
			[x - 4, y - h * 0.7],
			[x, y - h],
			[x + 5, y - h * 0.6],
			[x + 7, y - 17],
			[x, y],
		]);
		p.form(leaves, 'paper', 1.8);
		p.shade(leaves, 2.5);
		p.line(
			[
				[x, y + 14],
				[x, y - h * 0.69],
			],
			1.5,
		);
	};
	cypress(67, 143, 82);
	cypress(86, 138, 61);
	cypress(150, 177, 55);
	cypress(166, 177, 45);
	const house = (x: number, y: number, w: number, h: number) => {
		p.form(box(x, y, x + w, y + h), 'figure-sheet', 1.8);
		p.form(
			[
				[x - 4, y + 1],
				[x + w * 0.43, y - w * 0.35],
				[x + w + 3, y + 1],
			],
			'paper',
			1.7,
		);
		p.shade(
			[
				[x - 4, y + 1],
				[x + w * 0.43, y - w * 0.35],
				[x + w + 3, y + 1],
			],
			2.7,
		);
		for (let sx = x + 6; sx < x + w - 4; sx += 11)
			for (let sy = y + 9; sy < y + h - 3; sy += 15)
				p.line(
					[
						[sx, sy],
						[sx, sy + 6],
					],
					4,
				);
	};
	house(53, 142, 41, 45);
	house(94, 114, 32, 68);
	house(129, 161, 23, 38);
	house(149, 179, 49, 32);
	house(74, 166, 49, 45);
	house(45, 184, 36, 40);
	house(113, 196, 28, 28);
	house(137, 213, 36, 23);
	const shore: P[] = [
		[40, 214],
		[78, 207],
		[96, 216],
		[134, 212],
		[162, 231],
		[190, 235],
		[210, 254],
		[160, 248],
		[134, 254],
		[111, 247],
		[63, 245],
		[40, 250],
	];
	p.form(shore, 'paper');
	p.shade(shore, 3.2, -0.8);
	p.shade(shore, 5.5, 0.8);
	for (let i = 0; i < 75; i++) {
		const y = 218 + random() * 78;
		const min = y < 255 ? 218 : 46;
		const x = min + random() * (286 - min);
		p.line(
			[
				[x, y],
				[x + random() * 22 + 3, y + random() * 2 - 1],
			],
			1 + random() * 0.8,
		);
	}
	p.form(
		[
			[216, 257],
			[292, 254],
			[281, 268],
			[234, 268],
		],
		'paper',
	);
	p.form(
		[
			[255, 166],
			[252, 248],
			[212, 249],
		],
		'figure-sheet',
	);
	p.form(
		[
			[264, 183],
			[264, 247],
			[293, 244],
		],
		'figure-sheet',
	);
	p.shade(
		[
			[255, 166],
			[252, 248],
			[234, 248],
		],
		3.4,
	);
	p.line(
		[
			[258, 157],
			[258, 255],
		],
		2.2,
	);
	for (const [x, y] of [
		[162, 78],
		[198, 94],
		[161, 102],
	] as const) {
		p.line(
			curve([
				[x - 12, y - 4],
				[x - 5, y - 3],
				[x, y + 2],
				[x + 5, y - 3],
				[x + 12, y - 6],
			]),
			2,
		);
	}
	const stamp: P[] = [];
	for (let side = 0; side < 4; side++) {
		for (let i = 0; i < 10; i++) {
			for (const [x, y] of arc(563.5 + i * 7, 39, 3.5, 2.5, Math.PI, 0, 5)) {
				const a = (side * Math.PI) / 2;
				stamp.push([
					595 + (x - 595) * Math.cos(a) - (y - 74) * Math.sin(a),
					74 + (x - 595) * Math.sin(a) + (y - 74) * Math.cos(a),
				]);
			}
		}
	}
	p.form(stamp, 'paper', 1.8);
	p.edge(box(568, 47, 622, 101), 1.4);
	p.paint(box(574, 54, 616, 94, 6), 'yellow');
	for (let i = 0; i < 3; i++)
		p.line(
			curve([
				[496, 73 + i * 8],
				[524, 69 + i * 8],
				[551, 75 + i * 8],
				[571, 71 + i * 8],
			]),
			1.5,
		);
	p.line(
		[
			[362, 118],
			[631, 119],
		],
		1.6,
	);
	p.line(
		[
			[375, 219],
			[607, 217],
		],
		1.9,
	);
	p.line(
		[
			[377, 252],
			[532, 253],
		],
		1.4,
	);
	p.line(
		[
			[376, 285],
			[486, 285],
		],
		1.6,
	);
	const fold = pen(991);
	fold.shade(
		[
			[569, 323],
			[547, 239],
			[651, 247],
		],
		3.1,
	);
	fold.form(
		curve([
			[572, 324],
			[575, 247],
			[612, 243],
			[653, 247],
		]),
		'pink',
		3.3,
	);
	fold.line(
		[
			[611, 270],
			[589, 269],
			[589, 290],
		],
		3,
		'on-accent',
	);
	fold.line(
		[
			[590, 269],
			[607, 286],
		],
		3,
		'on-accent',
	);
	return { paper: p.layers, corner: fold.layers };
}
