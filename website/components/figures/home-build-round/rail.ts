import { box, curve, detail, ellipse } from './counter.ts';

export function rail() {
	return [
		detail('ticket', 74, (p) => {
			p.shadow([
				[47, 95],
				[602, 76],
				[686, 286],
				[623, 325],
				[86, 314],
			]);
			const edge = curve(
				[
					[36, 56],
					[67, 49],
					[220, 49],
					[451, 49],
					[590, 49],
					[637, 55],
					[643, 134],
					[624, 152],
					[625, 176],
					[646, 191],
					[644, 283],
					[599, 290],
					[421, 290],
					[216, 290],
					[72, 290],
					[36, 282],
					[35, 197],
					[55, 181],
					[55, 150],
					[35, 136],
					[36, 56],
				],
				7,
			);
			p.form(edge, 'kraft');
			p.shade(
				[
					[40, 275],
					[642, 275],
					[639, 284],
					[601, 289],
					[57, 289],
				],
				3.1,
				-0.89,
				'soft',
			);
			p.panel(70, 67, 526, 203, 7, 'figure-sheet');
			p.panel(70, 67, 526, 42, 7, 'clay');
			p.line(
				[
					[76, 102],
					[589, 102],
				],
				1.4,
				'cream',
			);
			for (let i = 0; i < 19; i++)
				p.line(
					[
						[548, 55 + i * 12],
						[548, 62 + i * 12],
					],
					1.2,
				);
			for (let i = 0; i < 35; i++)
				p.line(
					[
						[560, 119 + i * 4],
						[587, 119 + i * 4],
					],
					1 + (i % 3) * 0.8,
				);
			for (let i = 0; i < 40; i++) {
				const x = 106 + i * 10.4;
				p.line(
					[
						[x, 197],
						[x + 1, 217],
					],
					2,
				);
			}
			for (const y of [201, 213])
				p.line(
					[
						[100, y],
						[515, y],
					],
					2,
				);
			for (const x of [145, 312, 476]) {
				p.oval(x, 208, 9, 9, 'paper');
				p.fill(ellipse(x, 208, 4, 4), 'ink');
			}
			p.line(
				[
					[234, 241],
					[257, 241],
				],
				1.6,
			);
			p.line(
				[
					[371, 241],
					[404, 241],
				],
				1.6,
			);
		}),
		detail('train', 41, (p) => {
			p.shadow(ellipse(151, 197, 66, 6), 3);
			p.panel(91, 137, 46, 43, 2, 'clay');
			p.panel(98, 143, 15, 18, 1);
			p.panel(117, 143, 15, 18, 1);
			p.panel(86, 133, 57, 6, 2, 'ink');
			p.panel(137, 150, 56, 30, 5, 'kraft');
			p.shade(box(140, 165, 191, 179), 3.1, -0.95, 'soft');
			p.panel(172, 133, 11, 17, 1, 'ink');
			p.panel(169, 129, 17, 5, 1, 'kraft');
			p.panel(87, 179, 113, 7, 2, 'copper');
			p.form(
				[
					[193, 182],
					[208, 198],
					[186, 198],
				],
				'kraft',
			);
			for (const x of [112, 146, 177]) {
				p.oval(x, 186, 13, 13, 'paper');
				for (let i = 0; i < 4; i++) {
					const a = (i * Math.PI) / 4;
					const u = Math.cos(a) * 12,
						v = Math.sin(a) * 12;
					p.line(
						[
							[x - u, 186 - v],
							[x + u, 186 + v],
						],
						1.15,
					);
				}
				p.screw(x, 186, 4);
			}
			p.line(
				[
					[111, 188],
					[146, 189],
					[181, 187],
				],
				2.9,
			);
			p.line(
				[
					[178, 128],
					[165, 121],
					[144, 123],
					[125, 116],
				],
				2.3,
				'smoke',
			);
		}),
		detail('arrival', 62, (p) => p.paint(ellipse(474, 241, 49, 16), 'yellow')),
	];
}
