import { arc, box, curve, detail, ellipse } from './counter.ts';

export function coffee() {
	return [
		detail('counter', 51, (p) => {
			p.shadow(ellipse(286, 330, 246, 43));
			p.shadow(ellipse(284, 326, 204, 32), 2.8);
			p.panel(97, 67, 359, 260, 15, 'kraft');
			p.panel(116, 84, 323, 233, 13, 'paper');
			p.shade(box(117, 88, 438, 176, 12), 4.1, -0.89, 'soft');
			p.shade(
				[
					[413, 92],
					[438, 92],
					[437, 315],
					[409, 314],
				],
				3.6,
				0.64,
				'soft',
			);
			p.form(
				[
					[72, 303],
					[103, 276],
					[454, 276],
					[493, 303],
					[489, 343],
					[75, 342],
				],
				'kraft',
			);
			p.panel(71, 305, 421, 35, 9, 'paper');
			p.form(
				[
					[71, 306],
					[109, 266],
					[449, 266],
					[492, 306],
					[484, 327],
					[83, 327],
				],
				'figure-sheet',
			);
			for (let i = 0; i < 39; i++) {
				const x = 120 + i * 8.5;
				p.line(
					[
						[x, 275],
						[x + (i - 19) * 1.42, 317],
					],
					2.1,
				);
			}
			p.shade(box(82, 329, 481, 340), 3.4, -0.92, 'soft');
			p.panel(80, 32, 392, 91, 17, 'kraft');
			p.panel(77, 39, 394, 91, 16, 'paper');
			p.shade(box(80, 111, 466, 128, 6), 3.6, -0.92, 'soft');
			for (const x of [100, 448]) for (const y of [58, 108]) p.screw(x, y, 4);
			p.oval(146, 82, 32, 32, 'kraft');
			p.oval(146, 82, 26, 26);
			for (let i = 0; i < 13; i++) {
				const a = 2.45 + i * 0.37;
				p.line(
					[
						[146 + Math.cos(a) * 18, 82 + Math.sin(a) * 18],
						[146 + Math.cos(a) * 23, 82 + Math.sin(a) * 23],
					],
					1.5,
				);
			}
			p.line(
				[
					[146, 84],
					[162, 72],
				],
				2.7,
			);
			p.screw(146, 82, 3);
			p.panel(203, 57, 151, 43, 9, 'figure-sheet');
			p.screw(214, 79, 3);
			p.screw(344, 79, 3);
			for (const y of [117, 128, 149]) {
				p.form(
					curve([
						[212, y],
						[348, y],
						[351, y + 13],
						[321, y + 21],
						[240, y + 21],
						[209, y + 13],
						[212, y],
					]),
					'paper',
				);
				p.shade(box(214, y + 6, 347, y + 16), 3.2, -0.7, 'soft');
				p.line(
					[
						[223, y + 6],
						[285, y + 10],
						[342, y + 5],
					],
					1.2,
				);
			}
			for (const d of [-1, 1]) {
				const x = 280 + d * 85;
				p.line(
					[
						[280, 162],
						[280 + d * 5, 177],
						[x - d * 8, 192],
						[x, 205],
					],
					19,
				);
				p.line(
					[
						[280, 162],
						[280 + d * 5, 177],
						[x - d * 8, 192],
						[x, 205],
					],
					13,
					'paper',
				);
				p.line(
					[
						[280, 164],
						[280 + d * 5, 179],
						[x - d * 8, 195],
						[x, 205],
					],
					2.2,
					'soft',
				);
				p.oval(x, 205, 9, 4, 'ink');
				p.shadow(ellipse(x + 4, 294, 72, 17), 3.2);
				p.oval(x, 291, 75, 21, 'paper');
				p.oval(x, 291, 62, 15, 'figure-sheet', 1.2);
				p.oval(x + d * 60, 256, 18, 19);
				p.oval(x + d * 60, 256, 11, 12, 'kraft', 1.6);
				p.form(
					curve([
						[x - 55, 235],
						[x - 49, 267],
						[x - 28, 292],
						[x + 29, 292],
						[x + 50, 268],
						[x + 55, 235],
						[x - 55, 235],
					]),
				);
				p.shade(
					curve([
						[x + 40, 242],
						[x + 53, 241],
						[x + 41, 278],
						[x + 20, 293],
						[x + 4, 294],
						[x + 30, 275],
					]),
					3.4,
					-1.1,
					'soft',
				);
				p.line(
					[
						[x - 40, 273],
						[x, 284],
						[x + 39, 275],
					],
					1.8,
					'copper',
				);
				p.oval(x, 234, 56, 16, 'paper');
				p.oval(x, 235, 48, 11, 'figure-sheet', 1.45);
			}
		}),
		detail('handle', 34, (p) => {
			p.form(
				[
					[411, 72],
					[523, 47],
					[528, 63],
					[419, 90],
				],
				'paper',
			);
			p.shade(
				[
					[414, 84],
					[523, 55],
					[528, 63],
					[419, 90],
				],
				3,
				-0.75,
				'soft',
			);
			p.form(
				curve([
					[510, 46],
					[543, 30],
					[615, 15],
					[641, 20],
					[650, 44],
					[631, 60],
					[540, 69],
					[516, 66],
					[510, 46],
				]),
				'clay',
				2.3,
			);
			p.shade(
				curve([
					[522, 58],
					[601, 52],
					[648, 36],
					[630, 59],
					[535, 68],
				]),
				3.2,
				-0.91,
				'on-accent',
			);
			p.line(
				[
					[535, 42],
					[593, 25],
					[623, 24],
				],
				3,
				'cream',
			);
			p.line(
				[
					[541, 34],
					[544, 54],
					[549, 67],
				],
				2,
				'on-accent',
			);
			p.oval(415, 80, 20, 20, 'kraft');
			p.screw(415, 80, 10);
		}),
		detail('streams', 95, (p) => {
			for (const x of [195, 365]) {
				p.line(
					[
						[x, 205],
						[x - 1, 216],
						[x + 1, 235],
					],
					5,
					'copper',
				);
				p.line(
					[
						[x - 2, 207],
						[x - 2, 234],
					],
					1.4,
				);
			}
		}),
		detail('crema', 120, (p) => {
			for (const x of [195, 365]) {
				p.paint(ellipse(x, 236, 46, 9), 'yellow');
				p.oval(x, 236, 43, 9, 'copper', 1.7);
				p.line(arc(x, 235, 37, 6, 0.1, 5.4), 2.5, 'cream');
				p.line(arc(x, 235, 18, 4, 2, 7), 2, 'yellow');
				p.steam(x + 26, 225);
			}
		}),
	];
}
