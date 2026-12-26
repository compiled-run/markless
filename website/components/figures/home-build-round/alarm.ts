import { arc, curve, detail, ellipse, type P } from './counter.ts';

export function alarm() {
	return [
		detail('case', 34, (p) => {
			p.shadow(ellipse(384, 376, 201, 45));
			p.shadow(ellipse(342, 369, 153, 28), 3);
			for (const d of [-1, 1]) {
				const side = (pts: P[]) => pts.map(([x, y]): P => [330 + x * d, y]);
				p.form(
					side([
						[62, 315],
						[76, 315],
						[111, 373],
						[91, 375],
					]),
					'kraft',
				);
				p.oval(330 + d * 102, 373, 15, 5, 'copper');
				p.line(
					side([
						[58, 109],
						[104, 45],
					]),
					10,
				);
				p.line(
					side([
						[58, 109],
						[104, 45],
					]),
					6,
					'kraft',
				);
			}
			p.line(
				curve([
					[279, 107],
					[286, 48],
					[317, 30],
					[347, 30],
					[378, 55],
					[382, 109],
				]),
				10,
			);
			p.line(
				curve([
					[279, 107],
					[286, 48],
					[317, 30],
					[347, 30],
					[378, 55],
					[382, 109],
				]),
				6,
				'paper',
			);
			p.oval(342, 218, 147, 145, 'clay');
			p.shade(arc(342, 218, 147, 145, -0.85, 2.22), 3.2, -0.84, 'on-accent');
			p.oval(326, 218, 147, 145, 'kraft');
			p.oval(326, 218, 134, 133, 'paper');
			p.oval(326, 218, 126, 125, 'figure-sheet', 1.7);
			for (let i = 0; i < 60; i++) {
				const t = (i * Math.PI) / 30;
				const point = (r: number): P => [326 + r * Math.sin(t), 218 - r * Math.cos(t)];
				p.line([point(i % 5 ? 115 : 108), point(121)], i % 5 ? 1.25 : 2.8);
			}
			p.shade(arc(326, 218, 145, 143, 0.6, 1.38), 3.5, -0.92, 'soft');
			p.line(
				[
					[326, 218],
					[292, 277],
				],
				3,
				'copper',
			);
			p.form(
				[
					[283, 293],
					[282, 270],
					[300, 280],
				],
				'clay',
				1.75,
			);
			p.paint(ellipse(278, 302, 19, 15), 'yellow');
		}),
		detail('bells', 69, (p) => {
			for (const d of [-1, 1]) {
				const side = (pts: P[]) => curve(pts.map(([x, y]): P => [330 + x * d, y]));
				p.oval(330 + 118 * d, 37, 9, 9, 'kraft');
				p.form(
					side([
						[53, 50],
						[94, 32],
						[135, 44],
						[158, 73],
						[152, 112],
						[100, 82],
						[53, 50],
					]),
					'clay',
				);
				p.shade(
					side([
						[74, 42],
						[92, 55],
						[144, 98],
						[149, 113],
						[62, 55],
					]),
					3.1,
					d * 0.74,
					'on-accent',
				);
				p.line(
					side([
						[74, 45],
						[102, 42],
						[128, 54],
					]),
					3,
					'cream',
				);
				p.form(
					side([
						[52, 48],
						[95, 71],
						[156, 109],
						[148, 118],
						[90, 83],
						[47, 56],
						[52, 48],
					]),
					'kraft',
				);
			}
		}),
		detail('minute', 20, (p) =>
			p.form(
				[
					[322, 234],
					[320, 164],
					[326, 120],
					[332, 164],
					[330, 234],
				],
				'ink',
			),
		),
		detail('hour', 44, (p) =>
			p.form(
				[
					[320, 203],
					[318, 265],
					[326, 294],
					[333, 265],
					[332, 203],
				],
				'copper',
			),
		),
		detail('pin', 36, (p) => p.screw(326, 218, 10)),
		detail('ring', 92, (p) => {
			for (const d of [-1, 1])
				for (let i = 0; i < 3; i++) {
					p.line(
						[
							[330 + (166 + i * 15) * d, 40],
							[330 + (182 + i * 19) * d, 65],
							[330 + (188 + i * 19) * d, 102],
						],
						2.5,
					);
				}
		}),
	];
}
