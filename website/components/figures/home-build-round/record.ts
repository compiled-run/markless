import { arc, box, curve, detail, ellipse } from './counter.ts';

export function record() {
	return [
		detail('case', 53, (p) => {
			p.shadow(ellipse(365, 309, 239, 47));
			p.shadow(ellipse(334, 289, 184, 39), 2.7);
			p.form(
				[
					[182, 222],
					[211, 103],
					[438, 103],
					[481, 222],
					[481, 294],
					[460, 310],
					[201, 310],
					[181, 295],
				],
				'kraft',
			);
			p.shade(
				[
					[446, 124],
					[480, 222],
					[480, 290],
					[455, 305],
					[456, 232],
				],
				3,
				0.81,
				'soft',
			);
			p.panel(185, 223, 280, 84, 7, 'clay');
			p.shade(box(191, 281, 462, 302), 3.4, -0.59, 'on-accent');
			p.line(
				[
					[197, 230],
					[202, 235],
					[442, 235],
					[450, 229],
				],
				1.6,
				'cream',
			);
			p.panel(258, 245, 137, 39, 4, 'figure-sheet');
			for (const x of [204, 448]) for (const y of [246, 286]) p.screw(x, y);
			for (const x of [220, 237, 414, 431]) {
				p.panel(x, 245, 7, 34, 3, 'kraft');
				p.line(
					[
						[x + 3, 248],
						[x + 3, 277],
					],
					2.4,
				);
			}
			p.panel(180, 198, 303, 33, 9, 'paper');
			p.oval(481, 258, 17, 17, 'paper');
			p.oval(481, 258, 10, 10, 'kraft');
		}),
		detail('score', 93, (p) => {
			const strip = curve([
				[94, 74],
				[132, 82],
				[370, 82],
				[567, 73],
				[598, 210],
				[501, 222],
				[103, 222],
				[94, 74],
			]);
			p.form(strip, 'figure-sheet');
			for (let j = 0; j < 7; j++) {
				const y = 91 + j * 20;
				p.line(
					[
						[101, y],
						[259, y + 1],
						[476, y],
						[577, y - 4],
					],
					0.91,
					'soft',
				);
			}
			for (let i = 0; i < 17; i++) {
				const x = 119 + i * 27;
				const y = 102 + [2, 3, 4, 1, 0, 2, 1, 4, 2, 5, 1, 4, 1, 0, 3, 2, 0][i] * 20;
				p.fill(ellipse(x, y, 6, 6), 'ink');
				if (i % 3 === 1) p.fill(ellipse(x, y + 40, 6, 6), 'ink');
			}
			p.shade(
				[
					[113, 207],
					[533, 214],
					[530, 220],
					[106, 220],
				],
				3,
				0.81,
				'soft',
			);
		}),
		detail('comb', 74, (p) => {
			p.form(
				[
					[252, 213],
					[271, 65],
					[372, 65],
					[399, 213],
				],
				'kraft',
			);
			p.panel(254, 70, 38, 145, 6, 'paper');
			p.panel(356, 70, 38, 145, 6, 'paper');
			for (let i = 0; i < 15; i++) {
				const y = 82 + i * 8.5;
				const x = 312 + i * 2.6;
				p.form(
					[
						[286, y],
						[x, y],
						[x, y + 5],
						[286, y + 6],
					],
					'figure-sheet',
					1.35,
				);
				p.line(
					[
						[292, y + 4],
						[x, y + 4],
					],
					1.2,
					'soft',
				);
			}
			for (const x of [273, 375]) {
				p.shade(box(x + 3, 80, x + 15, 205), 3.5, -0.85, 'soft');
				for (const y of [89, 194]) p.screw(x, y, 7);
			}
			p.panel(249, 206, 151, 21, 5, 'paper');
			p.shade(box(255, 218, 394, 225), 3, -0.95, 'soft');
			p.line(
				[
					[255, 213],
					[394, 213],
				],
				1.6,
			);
		}),
		detail('crank', 37, (p) => {
			p.line(
				[
					[482, 258],
					[517, 269],
					[556, 278],
				],
				15,
			);
			p.line(
				[
					[482, 258],
					[517, 269],
					[556, 278],
				],
				10,
				'paper',
			);
			p.screw(558, 279, 10);
			p.oval(560, 275, 17, 10, 'kraft');
			p.form(
				curve([
					[544, 274],
					[539, 243],
					[550, 232],
					[570, 233],
					[580, 249],
					[576, 274],
					[562, 281],
					[544, 274],
				]),
				'clay',
			);
			p.shade(arc(561, 253, 18, 25, -0.4, 2), 3, -0.82, 'on-accent');
			p.oval(559, 242, 19, 11, 'kraft');
			p.screw(559, 242, 4);
		}),
		detail('song', 5, (p) => {
			for (const [x, y] of [
				[286, 57],
				[336, 38],
				[384, 52],
			] as const) {
				p.paint(ellipse(x, y, 14, 9), 'yellow');
				p.fill(ellipse(x, y, 9, 6), 'on-accent');
				p.line(
					[
						[x + 8, y],
						[x + 9, y - 26],
						[x + 17, y - 19],
					],
					3,
				);
			}
		}),
	];
}
