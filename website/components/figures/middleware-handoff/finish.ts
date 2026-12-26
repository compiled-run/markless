import { arc, box, curve, ellipse, pen, type P } from './pen.ts';

function runner(hare: boolean) {
	const p = pen(hare ? 312 : 912);
	const limb = (points: P[]) => p.form(curve(points), 'figure-sheet', 3.1);
	limb([
		[146, 179],
		[126, 218],
		[79, 204],
		[73, 218],
		[134, 240],
		[166, 197],
	]);
	limb([
		[158, 202],
		[214, 226],
		[242, 256],
		[257, 250],
		[227, 208],
		[177, 183],
	]);
	p.form(
		curve([
			[241, 248],
			[254, 242],
			[267, 249],
			[291, 246],
			[303, 254],
			[292, 264],
			[250, 267],
			[241, 248],
		]),
	);
	p.line(
		[
			[252, 261],
			[297, 257],
		],
		2,
	);
	p.form(
		curve([
			[85, 207],
			[77, 219],
			[54, 226],
			[45, 221],
			[52, 213],
			[65, 207],
			[69, 192],
			[85, 207],
		]),
	);
	p.line(
		[
			[49, 217],
			[60, 207],
			[70, 193],
		],
		2,
	);
	limb([
		[210, 146],
		[246, 161],
		[268, 135],
		[283, 143],
		[254, 183],
		[208, 172],
	]);
	p.form(ellipse(276, 141, 14, 12));
	if (!hare) {
		const shell = ellipse(140, 157, 59, 55);
		p.form(shell, 'paper', 3);
		p.shade(shell, 4, 0.8);
		p.edge([
			[93, 147],
			[121, 130],
			[143, 149],
			[132, 180],
			[104, 181],
		]);
		p.line([
			[121, 130],
			[123, 107],
		]);
		p.line([
			[104, 181],
			[95, 190],
		]);
	} else {
		p.form(ellipse(117, 183, 21, 18));
	}
	const vest = curve([
		[128, 189],
		[170, 124],
		[196, 119],
		[220, 138],
		[212, 203],
		[164, 212],
		[128, 189],
	]);
	p.form(vest, 'paper', 3);
	p.shade(vest, 3.5);
	p.form(box(155, 151, 213, 195, 6));
	limb([
		[157, 135],
		[102, 139],
		[77, 170],
		[90, 181],
		[112, 156],
		[150, 158],
	]);
	p.form(ellipse(85, 175, 14, 12));
	if (hare) {
		for (const tilt of [-14, 12]) {
			const ear = curve([
				[199, 96],
				[112, 73 - tilt],
				[88, 48 - tilt / 2],
				[152, 54 - tilt / 2],
				[212, 84],
				[199, 96],
			]);
			p.form(ear);
			p.shade(ear, 4, 0.47);
		}
	}
	const head = curve([
		[178, 109],
		[181, 75],
		[210, 58],
		[237, 69],
		[250, 90],
		[269, 99],
		[265, 119],
		[234, 133],
		[195, 131],
		[178, 109],
	]);
	p.form(head, hare ? 'figure-sheet' : 'paper', 3);
	if (hare) p.fill(ellipse(266, 102, 8, 5));
	else for (const x of [191, 201, 196]) p.fill(ellipse(x, x === 196 ? 110 : 99, 2, 3));
	p.fill(ellipse(231, 92, 4.5, 7));
	p.line(
		curve([
			[220, 78],
			[228, 79],
			[238, 84],
		]),
		3,
	);
	p.line(
		curve([
			[232, 110],
			[245, 118],
			[261, 113],
		]),
		3.2,
	);
	p.form(
		curve([
			[176, 76],
			[197, 60],
			[219, 58],
			[232, 64],
			[224, 73],
			[198, 74],
			[178, 88],
			[176, 76],
		]),
		'paper',
		2,
	);
	p.line(
		[
			[143, 70],
			[179, 82],
		],
		4,
	);
	p.line(
		curve([
			[146, 85],
			[158, 90],
			[179, 82],
		]),
		3,
	);
	return p.layers;
}

export function finish() {
	const film = pen(231);
	film.shade(box(22, 30, 364, 322, 9));
	film.form(box(11, 16, 351, 311, 8), 'figure-sheet', 3.6);
	for (const y of [17, 280]) {
		film.paint(box(13, y, 349, y + 29, 5), 'pink');
		for (let i = 0; i < 12; i++)
			film.form(box(21 + i * 27.5, y + 7, 36 + i * 27.5, y + 21, 3), 'paper', 1.8);
	}
	film.line([
		[14, 46],
		[347, 46],
	]);
	film.line([
		[13, 280],
		[351, 280],
	]);
	for (let row = 0; row < 13; row++) {
		const x = 313 + (row % 2) * 17;
		film.fill(box(x, 46 + 18 * row, x + 17, 64 + 18 * row));
	}
	for (const [x, y, w] of [
		[22, 95, 97],
		[42, 105, 92],
		[20, 130, 53],
		[25, 190, 34],
		[33, 240, 94],
		[54, 247, 37],
	] as const) {
		film.line(
			[
				[x, y],
				[x + w, y - 2],
			],
			2.1,
		);
	}
	film.shade(ellipse(181, 269, 119, 8), 3.1);
	const prize = pen(260);
	prize.paint(box(449, 52, 589, 94, 6), 'yellow');
	prize.shade(ellipse(519, 304, 126, 13), 3.8);
	for (const side of [-1, 1]) {
		const handle = curve([
			[521 + side * 81, 138],
			[521 + side * 136, 136],
			[521 + side * 128, 180],
			[521 + side * 56, 224],
		]);
		prize.line(handle, 15);
		prize.line(handle, 8, 'paper');
	}
	prize.form(
		curve([
			[503, 228],
			[536, 228],
			[537, 268],
			[573, 287],
			[466, 287],
			[501, 267],
			[503, 228],
		]),
	);
	prize.shade([
		[521, 240],
		[536, 240],
		[537, 267],
		[564, 282],
		[527, 280],
	]);
	prize.form(box(447, 280, 593, 303, 7), 'paper', 3);
	prize.line(
		[
			[455, 294],
			[586, 294],
		],
		1.8,
	);
	const bowl = [...arc(521, 125, 96, 123, 0, Math.PI, 38)];
	prize.form(bowl, 'figure-sheet', 3.8);
	prize.shade([...arc(521, 125, 95, 122, 0.08, 1.64), [551, 226], [578, 196], [596, 132]], 3.3);
	prize.form(box(416, 114, 626, 135, 7), 'paper', 2.9);
	prize.line([
		[435, 123],
		[607, 123],
	]);
	prize.line(
		curve([
			[440, 152],
			[446, 177],
			[456, 192],
		]),
		2.7,
	);
	prize.paint(box(453, 158, 587, 204, 10), 'yellow');
	prize.line(
		[
			[490, 213],
			[551, 212],
		],
		2.6,
	);
	return { film: film.layers, prize: prize.layers, hare: runner(true), turtle: runner(false) };
}
