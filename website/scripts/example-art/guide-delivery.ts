// "Where is my pizza?": the streets of a made-up town, and the two pins on them. Copied from no real map, so it needs no credit.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-delivery.ts. It prints where the corners of the way are, for guide-delivery.tsui.
import { clipTo, hatch, pathOf, resample, stroke } from '../../components/figures/ink/ink.ts';
import { ellipse, finish, roundRect, sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { curve, guidePen, ink, shade, solid } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const [WIDE, HIGH] = [416, 264];

/** A point on a district's own grid: `u` along its streets, `v` across them. */
const district =
	([x, y]: P, turn: number) =>
	(u: number, v: number): P => [
		x + Math.cos(turn) * u - Math.sin(turn) * v,
		y + Math.sin(turn) * u + Math.cos(turn) * v,
	];
const [OLD, NEW] = [district([56, 132], 0.36), district([246, 128], -0.2)];
// Two districts at different angles, with a bending avenue where they meet.
const avenueAt = (y: number): number => 102 + 0.2 * y + 9 * Math.sin(y / 62);
const avenue = Array.from({ length: 36 }, (_, i): P => [avenueAt(i * 9 - 20), i * 9 - 20]);
const span = (from: number, to: number): number[] =>
	Array.from({ length: Math.round((to - from) / 6) + 1 }, (_, i) => from + i * 6);
const west = (line: P[]): P[] => line.filter(([x, y]) => x < avenueAt(y));
const east = (line: P[]): P[] => line.filter(([x, y]) => x > avenueAt(y));
const crossing = (line: P[]): P =>
	line.reduce((near, point) =>
		Math.abs(point[0] - avenueAt(point[1])) < Math.abs(near[0] - avenueAt(near[1]))
			? point
			: near,
	);
const streets: { wide?: boolean; line: P[] }[] = [
	{ wide: true, line: avenue },
	...[-142, -98, -50, -8, 38, 82, 128].map((v) => ({
		line: west(span(-160, 160).map((u) => OLD(u, v))),
	})),
	...(
		[
			[-66, -200, 200],
			[-14, -200, 38],
			[34, -98, 200],
		] as const
	).map(([u, from, to]) => ({ line: west(span(from, to).map((v) => OLD(u, v))) })),
	...[-150, -106, -60, -12, 82, 128].map((v) => ({
		wide: v === -60,
		line: east(span(-220, 240).map((u) => NEW(u, v))),
	})),
	{ line: east(span(-220, -8).map((u) => NEW(u, 34))) },
	{ line: span(122, 240).map((u) => NEW(u, 34)) },
	...(
		[
			[-70, -200, 200],
			[-8, -106, 200],
			[58, -200, -12],
			[122, -200, 200],
			[172, -60, 82],
		] as const
	).map(([u, from, to]) => ({ line: east(span(from, to).map((v) => NEW(u, v))) })),
];
const PARK = [NEW(-8, -12), NEW(122, -12), NEW(122, 82), NEW(-8, 82)];
const GREENS = [
	PARK,
	[OLD(34, -98), OLD(120, -98), OLD(120, -50), OLD(34, -50)],
	[NEW(122, -150), NEW(172, -150), NEW(172, -106), NEW(122, -106)],
].map((shape, i) => (i === 1 ? west(resample([...shape, shape[0]!], 5)) : shape));
const RIVER: P[] = [
	[256, 276],
	[282, 254],
	[318, 243],
	[350, 238],
	[384, 222],
	[404, 200],
	[428, 188],
	[428, 276],
];
// From the oven, over to the avenue, up it, and along the park's far side to the door.
const [oldTurn, newTurn] = [
	crossing(span(-160, 160).map((u) => OLD(u, 38))),
	crossing(span(-220, 240).map((u) => NEW(u, -60))),
];
const WAY: P[] = [
	OLD(-2, 38),
	oldTurn,
	...avenue.filter(([, y]) => y < oldTurn[1] - 6 && y > newTurn[1] + 6).reverse(),
	newTurn,
	NEW(122, -60),
	NEW(122, 10),
];

{
	const s = sheet(50001);
	const { ring } = guidePen(s);
	const frame = roundRect(5, 5, WIDE - 7, HIGH - 7, 8);
	const inside = roundRect(6, 6, WIDE - 8, HIGH - 8, 8);
	const sides = (line: P[], away: number): P[] =>
		line.map(([x, y], i) => {
			const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!];
			const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			return [x - ((b[1] - a[1]) / long) * away, y + ((b[0] - a[0]) / long) * away];
		});
	const roads = streets
		.filter(({ line }) => line.length > 1)
		.map(({ wide, line }) => ({ line: resample(line, 9), half: wide ? 6.4 : 4 }));
	// Only the stretches in the picture, with a little over each side.
	const seen = roads.flatMap(({ line, half }) => {
		const shown = line.map(([x, y]) => x > -12 && x < WIDE + 12 && y > -12 && y < HIGH + 12);
		const kept = line.filter((_, i) => shown[i - 1] || shown[i] || shown[i + 1]);
		return kept.length > 1 ? [{ line: kept, half }] : [];
	});

	const land =
		`<path fill="#ead9b8" d="${pathOf(inside, true)}"/>` +
		`<path fill="none" stroke="#a8875a" stroke-width=".8" stroke-linecap="round" opacity=".5" d="${hatch(inside, -0.75, 5.2, s.seed++, { cluster: 6, skip: 0.16, trim: 0.5, bow: 0.5 })}"/>`;
	const greens = GREENS.map((shape) => clipTo(shape, inside))
		.filter((shape) => shape.length > 2)
		.map(
			(shape) =>
				`<path fill="#8ec98a" d="${pathOf(shape, true)}"/><path fill="none" stroke="#4f8f55" stroke-width=".9" stroke-linecap="round" opacity=".6" d="${hatch(shape, -0.75, 4, s.seed++, { cluster: 6, skip: 0.1, trim: 0.5, bow: 0.5 })}"/>`,
		)
		.join('');
	const edges = seen
		.map(({ line, half }) =>
			[half, -half]
				.map((away) =>
					stroke(sides(line, away), {
						w: away > 0 ? 1.5 : 1,
						seed: s.seed++,
						over: 0,
						wobble: 0.5,
					}),
				)
				.join(''),
		)
		.join('');
	const paper = seen
		.map(({ line, half }) => `<path stroke-width="${half * 2 - 0.6}" d="${pathOf(line)}"/>`)
		.join('');
	// The park's paths meet at its fountain, with trees between them.
	const centre = NEW(57, 35);
	const reach = (turn: number, far: number): P => [
		centre[0] + Math.cos(turn) * far,
		centre[1] + Math.sin(turn) * far,
	];
	const walks = (
		[
			[-1.77, 44],
			[1.37, 20],
			[-0.2, 62],
			[2.94, 62],
		] as const
	)
		.map(([turn, far]) => `<path d="${pathOf([centre, reach(turn, far)])}"/>`)
		.join('');
	const trees = (
		[
			[-0.75, 34],
			[-1.2, 26],
			[-0.55, 52],
			[0.35, 26],
			[0.2, 46],

			[3.5, 28],
			[3.75, 48],
			[4.15, 34],

			[2.6, 50],
		] as P[]
	)
		.map(([turn, far]) => {
			const [x, y] = reach(turn, far);
			return solid(s, ellipse(x, y, 4.4, 4.1, 12), '#5fa865', 0.8);
		})
		.join('');
	const fountain = solid(s, ellipse(centre[0], centre[1], 5.6, 5.4, 18), '#8fc4ee', 0.9);
	const water = `<path fill="#8fc4ee" d="${pathOf(RIVER, true)}"/><path fill="none" stroke="#4b86c6" stroke-width="1" stroke-linecap="round" opacity=".6" d="${hatch(RIVER, -0.35, 6, s.seed++, { cluster: 4, skip: 0.25, trim: 0.6, bow: 1.2 })}"/><path fill="#2d2a24" d="${stroke(resample(RIVER.slice(0, 7), 8), { w: 2, seed: s.seed++, over: 0, wobble: 0.6 })}"/>`;
	const way = stroke(
		WAY.flatMap((corner, i) => (i ? resample([WAY[i - 1]!, corner], 12).slice(1) : [corner])),
		{ w: 5.4, seed: s.seed++, over: 0, wobble: 0.5 },
	);
	const start = solid(s, ellipse(WAY[0]![0], WAY[0]![1], 5, 5, 16), '#fbf3df', 1.6);
	s.hatch += hatch(
		[
			[20, HIGH - 5],
			[WIDE - 6, HIGH - 5],
			[WIDE - 6, 20],
			[WIDE - 1, 24],
			[WIDE - 1, HIGH - 1],
			[24, HIGH - 1],
		],
		-0.8,
		2.6,
		s.seed++,
		{ cluster: 5, skip: 0.12, trim: 0.25 },
	);
	const map =
		`<clipPath id="in"><path d="${pathOf(inside, true)}"/></clipPath><g clip-path="url(#in)">${land}${greens}<path fill="#2d2a24" d="${edges}"/>` +
		`<g class="road">${paper}</g>${greens && `<g class="road" stroke-width="3">${walks}</g>`}${trees}${fountain}${water}` +
		`<path fill="#ee8a2a" d="${way}"/>${start}</g>`;
	ring(frame, 2.4);
	save(
		'guide-delivery-map',
		finish(s, `0 0 ${WIDE} ${HIGH}`, [frame], map).replace(
			'</style>',
			'</style><style>.road{fill:none;stroke:#fbf3df;stroke-linecap:round;stroke-linejoin:round}</style>',
		),
	);
	console.log(
		WAY.map(
			([x, y]) =>
				`{ x: ${((x / WIDE) * 100).toFixed(1)}, y: ${((y / HIGH) * 100).toFixed(1)} }`,
		).join('\n'),
	);
}

// A map pin 40 x 52 with its point at 20,49, and what it stands for on its face.
for (const [name, colour, seed] of [
	['pizza', '#e0533f', 50401],
	['home', '#6ea2f5', 50501],
] as const) {
	const s = sheet(seed);
	const round = Array.from({ length: 25 }, (_, i): P => {
		const turn = ((150 + (240 * i) / 24) * Math.PI) / 180;
		return [20 + Math.cos(turn) * 16.4, 19 + Math.sin(turn) * 16.4];
	});
	const face = solid(s, ellipse(20, 19, 11.4, 11.2, 24), '#fff8e6', 0.9);
	const mark =
		name === 'pizza'
			? solid(
					s,
					[
						[12.6, 14.6],
						[16, 12.6],
						[20, 12],
						[24, 12.6],
						[27.4, 14.6],
						[20, 28],
					],
					'#ffd45e',
					1.1,
					() =>
						curve(
							s,
							[
								[13.4, 16.6],
								[20, 14.6],
								[26.6, 16.6],
							],
							0.8,
						),
				) +
				(
					[
						[18, 18.6],
						[22.6, 18.4],
						[20.2, 23],
					] as P[]
				)
					.map(([x, y]) => solid(s, ellipse(x, y, 1.5, 1.5, 10), '#e0533f', 0.5))
					.join('')
			: solid(
					s,
					[
						[14.6, 18.6],
						[25.4, 18.6],
						[25.4, 26],
						[14.6, 26],
					],
					'#fbf3df',
					1,
				) +
				solid(
					s,
					[
						[12.4, 19],
						[20, 11.6],
						[27.6, 19],
					],
					'#6ea2f5',
					1.1,
				) +
				solid(
					s,
					[
						[18.4, 26],
						[18.4, 21.6],
						[21.6, 21.6],
						[21.6, 26],
					],
					'#e0a04a',
					0.7,
				);
	shade(s, [
		[20, 49],
		[27, 44.6],
		[36, 43.6],
		[33, 47],
		[24, 50.6],
	]);
	ink(
		s,
		[
			[20, 49.4],
			[22, 49],
		],
		0.6,
	);
	save(
		`guide-delivery-${name}`,
		finish(s, '0 0 40 52', [], solid(s, [...round, [20, 49]], colour, 1.5) + face + mark),
	);
}
