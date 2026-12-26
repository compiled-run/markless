import { arc, black, box, ellipse, milk, part, type Brush } from './brush.ts';

function ball(p: Brush, x: number, y: number, tone: string) {
	p.paint(ellipse(x + 7, y + 9, 24, 20), 'pool-shadow');
	p.shade(ellipse(x + 7, y + 9, 25, 22), 2.6, -0.68, 'graphite');
	p.oval(x, y, 24, 24, tone, 2.1);
	p.shade(arc(x, y, 23, 23, -0.28, 2.15), 3.2, -0.84, 'graphite');
	p.shade(arc(x, y, 23, 23, 0.03, 1.7), 3.6, 0.5, 'graphite');
	p.line(arc(x, y, 17, 17, 3.46, 4.45), 4, 'pool-shine');
	p.dot(x - 4, y - 16, 2.3, 2.3, 'pool-shine');
}

export function pool() {
	return [
		part('table', 17, (p) => {
			const cast = box(42, 229, 696, 344, 38);
			p.paint(cast, 'figure-shade');
			p.shade(cast, 3.4, -0.7);
			p.shade(box(56, 262, 682, 329, 32), 3.9, 0.42);
			p.shape(box(18, 26, 678, 315, 28), 'pool-wood', 2.2);
			p.shade(box(22, 271, 675, 314, 23), 2.4, -0.8, 'graphite');
			p.shade(box(46, 299, 654, 314, 7), 4, 1.4, 'graphite');
			p.line(
				[
					[38, 304],
					[343, 305],
					[659, 304],
				],
				1.3,
			);
			p.shape(box(18, 13, 679, 297, 30), 'pool-rail', 2.5);
			p.edge(box(21, 16, 675, 294, 28), 1.1, 'graphite');
			p.shape(box(39, 33, 658, 276, 12), 'pool-sleeve', 1.8);
			p.shape(box(55, 48, 642, 260, 5), 'pool-felt', 1.9);
			for (const [a, b] of [
				[32, 79],
				[645, 673],
			] as const) {
				for (const t of [23, 285]) {
					p.line(
						[
							[a, t - 2],
							[b - 3, t],
						],
						1.1,
						'graphite',
					);
				}
			}
			for (const y of [47, 259]) {
				for (const x of [49, 348, 648]) {
					p.oval(x, y, 27, 27, 'pool-wood', 1.8);
					p.oval(x, y, 22, 22, black, 2.6);
					p.line(arc(x, y, 19, 19, 0.12, 2.7), 1.6, milk);
					p.line(arc(x, y, 17, 17, 0.32, 1.64), 0.9, milk);
				}
				for (let i = 1; i < 8; i++) {
					if (i === 4) continue;
					const x = 49 + i * 75,
						t = y === 47 ? 24 : 286;
					p.shape(
						[
							[x, t - 5],
							[x + 7, t],
							[x, t + 5],
							[x - 7, t],
						],
						milk,
						1.25,
					);
				}
				for (const a of [79, 379]) {
					const t = y === 47 ? 34 : 261;
					p.shade(box(a, t, a + 239, t + 13, 2), 3.3, -0.83, 'graphite');
					for (const k of [0, 1, 2])
						p.line(
							[
								[a + k * 65, t - 7],
								[a + 21 + k * 65, t - 6],
								[a + 54 + k * 65, t - 8],
							],
							0.8,
							'graphite',
						);
				}
			}
			p.shade(box(40, 76, 54, 230, 3), 3.1, -0.78, 'graphite');
			p.shade(box(643, 76, 657, 230, 3), 2.7, -0.67, 'graphite');
			for (const x of [79, 382]) {
				p.shade(
					[
						[x, 50],
						[x + 220, 50],
						[x + 53, 56],
						[x, 59],
					],
					4.1,
					-0.72,
					'graphite',
				);
			}
			p.shade(
				[
					[56, 75],
					[66, 81],
					[56, 198],
				],
				3.4,
				-0.7,
				'graphite',
			);
			for (const x of [129, 568]) {
				p.edge(ellipse(x, 154, 4, 4), 1, 'graphite');
				p.line(
					[
						[x - 8, 154],
						[x + 8, 154],
					],
					0.95,
					'graphite',
				);
			}
		}),
		part('nine', 23, (p) => {
			ball(p, 317, 146, 'pool-gold');
		}),
		part('number', 24, (p) => {
			p.oval(317, 146, 14, 14, 'pool-shine', 1.1);
			p.oval(317, 143, 5, 4.6, milk, 3.3);
			p.line(
				[
					[322, 143],
					[320, 150],
					[314, 155],
				],
				3.6,
			);
		}),
		part('white', 31, (p) => ball(p, 245, 204, 'pool-shine')),
		part('cue', 36, (p) => {
			p.shade(
				[
					[89, 336],
					[213, 231],
					[223, 244],
					[106, 358],
				],
				3,
				-0.65,
			);
			p.shape(
				[
					[80, 326],
					[208, 226],
					[216, 236],
					[97, 347],
				],
				'pool-rail',
				2,
			);
			p.line(
				[
					[103, 319],
					[153, 281],
					[207, 233],
				],
				1.2,
				'graphite',
			);
			p.shade(
				[
					[107, 336],
					[215, 230],
					[214, 237],
					[97, 347],
				],
				3.2,
				-0.2,
				'graphite',
			);
			p.shape(
				[
					[80, 326],
					[148, 273],
					[162, 288],
					[97, 347],
				],
				'pool-sleeve',
				2.2,
			);
			p.shade(
				[
					[92, 341],
					[158, 283],
					[162, 288],
					[97, 347],
				],
				2.2,
				0.7,
				'graphite',
			);
			p.line(
				[
					[88, 326],
					[148, 282],
				],
				2.5,
				milk,
			);
			for (let i = 0; i < 3; i++) {
				const x = i * 6;
				p.line(
					[
						[139 - x, 281 + x * 0.82],
						[151 - x, 296 + x * 0.82],
					],
					1.8,
				);
			}
			p.shape(
				[
					[200, 231],
					[208, 225],
					[216, 236],
					[210, 241],
				],
				black,
			);
			p.shape(
				[
					[208, 225],
					[214, 220],
					[222, 230],
					[216, 236],
				],
				'pool-wood',
				2,
			);
		}),
	];
}
