import { PINK, YELLOW, arc, dab, dot, draw, guy, loop, shade, sheet, svg, write } from './kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';
import { ellipse } from '../../components/figures/ink/desk.ts';

const box = (x: number, y: number, w: number, h: number): P[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const turn = (points: P[], deg: number, [cx, cy]: P = [60, 60]): P[] => {
	const a = (deg * Math.PI) / 180;
	return points.map(([x, y]) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)] as P);
};

function record(): string {
	const s = sheet(201);
	const [cx, cy, r] = [60, 60, 48];
	dab(s, ellipse(cx, cy, r * 0.33, r * 0.33, 18), YELLOW);
	loop(s, ellipse(cx, cy, r, r, 40), 1.7);
	for (const k of [0.82, 0.66, 0.5]) draw(s, arc(cx, cy, r * k, r * k, 200, 330, 14), 0.8);
	draw(s, arc(cx, cy, r * 0.74, r * 0.74, 20, 150, 14), 0.8);
	loop(s, ellipse(cx, cy, r * 0.33, r * 0.33, 20), 1.2);
	dot(s, cx, cy, 2);
	shade(s, arc(cx, cy, r, r, 20, 160, 14).concat(arc(cx, cy, r * 0.36, r * 0.36, 160, 20, 10)), -0.9, 2.6);
	return svg(s);
}

function sword(): string {
	const s = sheet(211);
	const t = (p: P[]) => turn(p, 40);
	dab(s, t(box(38, 78, 44, 8)), YELLOW);
	loop(s, t([[60, 8], [67, 20], [67, 78], [53, 78], [53, 20]]), 1.6);
	draw(s, t([[60, 14], [60, 76]]), 0.9);
	loop(s, t(box(38, 78, 44, 8)), 1.5);
	loop(s, t(box(55, 86, 10, 20)), 1.4);
	for (const y of [91, 96, 101]) draw(s, t([[55, y], [65, y + 2]]), 0.8);
	loop(s, t(ellipse(60, 110, 6, 5, 14)), 1.4);
	shade(s, t([[60, 18], [67, 20], [67, 77], [60, 77]]), 0.2, 2.4);
	return svg(s);
}

function hat(): string {
	const s = sheet(223);
	const star = (x: number, y: number, r: number): P[] =>
		Array.from({ length: 10 }, (_, i) => {
			const a = ((i * 36 - 90) * Math.PI) / 180;
			const k = i % 2 ? r * 0.45 : r;
			return [x + Math.cos(a) * k, y + Math.sin(a) * k] as P;
		});
	dab(s, star(54, 60, 9), YELLOW);
	loop(s, ellipse(60, 96, 50, 11, 36), 1.7);
	draw(s, [[24, 92], [40, 54], [58, 26], [80, 10], [86, 18], [78, 34], [86, 62], [98, 92]], 1.6);
	draw(s, [[30, 82], [60, 88], [93, 81]], 1.1);
	draw(s, [[29, 76], [60, 82], [91, 75]], 1.1);
	shade(s, [[29, 76], [60, 82], [91, 75], [93, 81], [60, 88], [30, 82]], 0.6, 1.8);
	shade(s, [[78, 34], [86, 62], [92, 76], [74, 78], [72, 40]], -0.9, 2.8);
	loop(s, star(54, 60, 9), 1.1);
	loop(s, star(72, 30, 5), 0.9);
	return svg(s);
}

function mask(): string {
	const s = sheet(227);
	const band: P[] = [[10, 52], [34, 40], [60, 46], [86, 40], [110, 52], [100, 70], [76, 78], [60, 68], [44, 78], [20, 70]];
	loop(s, band, 1.7);
	const eyes = [ellipse(38, 58, 11, 7, 16), ellipse(82, 58, 11, 7, 16)];
	for (const e of eyes) loop(s, e, 1.3);
	for (const part of [[[12, 52], [27, 44], [27, 70], [20, 68]], [[49, 46], [71, 46], [71, 62], [60, 64], [49, 62]], [[93, 44], [108, 52], [100, 68], [93, 70]]] as P[][]) shade(s, part, 0.5, 1.8);
	draw(s, [[10, 52], [2, 46], [6, 58]], 1.1);
	draw(s, [[110, 52], [118, 44], [114, 60]], 1.1);
	return svg(s);
}

function potion(): string {
	const s = sheet(229);
	const liquid = arc(60, 76, 30, 30, -10, 190, 20);
	dab(s, liquid, PINK);
	loop(s, arc(60, 76, 32, 32, -62, 242, 30).concat([[52, 46], [52, 30], [68, 30], [68, 46]]), 1.6);
	loop(s, box(49, 18, 22, 12), 1.4);
	shade(s, box(49, 18, 22, 12), -0.9, 2.2);
	draw(s, [[30, 72], [40, 68], [50, 72], [60, 68], [70, 72], [80, 68], [90, 72]], 1);
	loop(s, [[55, 78], [65, 78], [65, 84], [71, 84], [71, 94], [65, 94], [65, 100], [55, 100], [55, 94], [49, 94], [49, 84], [55, 84]], 1.3);
	draw(s, arc(60, 76, 24, 24, 200, 250, 8), 1);
	return svg(s);
}

function pizza(): string {
	const s = sheet(233);
	const slice: P[] = [[22, 28], [98, 28], [60, 110]];
	dab(s, slice, YELLOW);
	loop(s, slice, 1.6);
	draw(s, arc(60, 30, 40, 16, 180, 360, 18), 1.6);
	shade(s, arc(60, 30, 40, 16, 180, 360, 18), -0.9, 2.4);
	for (const [x, y] of [[48, 44], [70, 50], [58, 72]] as P[]) {
		dab(s, ellipse(x, y, 6, 6, 12), PINK);
		loop(s, ellipse(x, y, 6, 6, 14), 1.1);
	}
	draw(s, [[38, 28], [38, 40], [36, 46]], 1);
	draw(s, [[82, 28], [80, 38]], 1);
	return svg(s);
}

function taco(): string {
	const s = sheet(239);
	const t = (p: P[]) => turn(p, -14);
	const shell = arc(60, 50, 50, 46, 0, 180, 26);
	for (const [x, y] of [[34, 42], [62, 36], [86, 42]] as P[]) dab(s, t(ellipse(x, y, 7, 6, 12)), PINK);
	dab(s, t(shell), YELLOW);
	draw(s, t([[12, 52], [16, 38], [26, 44], [30, 30], [42, 40], [50, 28], [60, 40], [72, 28], [80, 40], [92, 30], [98, 42], [106, 36], [108, 52]]), 1.3);
	for (const [x, y] of [[34, 42], [62, 36], [86, 42]] as P[]) loop(s, t(ellipse(x, y, 7, 6, 14)), 1.1);
	loop(s, t(shell), 1.8);
	draw(s, t(arc(60, 50, 44, 40, 25, 155, 18)), 0.9);
	for (const [x, y] of [[40, 70], [56, 80], [76, 72], [66, 62], [90, 62]] as P[]) dot(s, ...(t([[x, y]])[0]!), 1.1);
	return svg(s);
}

function sushi(): string {
	const s = sheet(241);
	const rice: P[] = [[18, 72], [22, 58], [98, 58], [102, 72], [98, 92], [22, 92]];
	const fish: P[] = [[10, 62], [20, 44], [60, 38], [104, 44], [112, 60], [100, 66], [60, 60], [20, 68]];
	dab(s, fish, PINK);
	loop(s, rice, 1.6);
	for (const [x, y] of [[32, 76], [46, 84], [60, 74], [74, 84], [88, 76], [40, 70], [80, 70]] as P[]) draw(s, arc(x, y, 3, 2, 200, 340, 5), 0.8);
	loop(s, fish, 1.6);
	for (const x of [34, 50, 66, 82, 96]) draw(s, [[x - 6, 44], [x + 2, 62]], 1);
	shade(s, [[22, 86], [98, 86], [98, 92], [22, 92]], -0.9, 2);
	draw(s, [[6, 100], [114, 100]], 1.1);
	return svg(s);
}

function chair(): string {
	const s = sheet(251);
	loop(s, [[34, 14], [80, 14], [80, 22], [34, 22]], 1.5);
	draw(s, [[36, 22], [36, 64]], 1.6);
	draw(s, [[78, 22], [78, 64]], 1.6);
	for (const x of [48, 57, 66]) draw(s, [[x, 22], [x, 60]], 1);
	loop(s, [[30, 64], [86, 64], [96, 76], [24, 76]], 1.6);
	shade(s, [[24, 76], [96, 76], [96, 80], [24, 80]], -0.9, 1.6);
	draw(s, [[24, 76], [24, 80], [96, 80], [96, 76]], 1.2);
	draw(s, [[28, 80], [26, 114]], 1.6);
	draw(s, [[92, 80], [94, 114]], 1.6);
	draw(s, [[36, 80], [38, 104]], 1.2);
	draw(s, [[84, 80], [82, 104]], 1.2);
	shade(s, box(34, 14, 46, 8), -0.9, 2);
	return svg(s);
}

function ring(): string {
	const s = sheet(257);
	dab(s, arc(60, 66, 40, 28, 0, 180, 16).concat(arc(60, 68, 27, 17, 180, 0, 14)), YELLOW);
	loop(s, ellipse(60, 66, 40, 28, 36), 1.7);
	loop(s, ellipse(60, 68, 27, 17, 30), 1.4);
	shade(s, arc(60, 66, 40, 28, 10, 170, 16).concat(arc(60, 68, 27, 17, 170, 10, 14)), -0.9, 2.4);
	for (const [x, y] of [[98, 30], [24, 26]] as P[]) {
		draw(s, [[x - 7, y], [x + 7, y]], 1.1);
		draw(s, [[x, y - 7], [x, y + 7]], 1.1);
	}
	return svg(s);
}

function fish(): string {
	const s = sheet(263);
	dab(s, [[84, 60], [112, 38], [108, 60], [112, 82]], PINK);
	loop(s, arc(54, 60, 40, 24, 0, 360, 32), 1.7);
	loop(s, [[92, 60], [114, 38], [108, 60], [114, 82]], 1.5);
	dot(s, 30, 54, 2.4);
	draw(s, arc(40, 60, 8, 16, -60, 60, 8), 1.2);
	draw(s, [[54, 36], [64, 24], [76, 40]], 1.3);
	for (const [x, y] of [[56, 54], [68, 54], [62, 66], [74, 66], [80, 54]] as P[]) draw(s, arc(x, y, 5, 5, -70, 70, 6), 0.8);
	shade(s, arc(54, 60, 40, 24, 20, 160, 14), -0.9, 2.6);
	return svg(s);
}

function sun(): string {
	const s = sheet(269);
	dab(s, ellipse(60, 60, 24, 24, 24), YELLOW);
	loop(s, ellipse(60, 60, 24, 24, 30), 1.7);
	for (let i = 0; i < 12; i++) {
		const a = (i * 30 * Math.PI) / 180;
		const [r0, r1] = i % 2 ? [32, 44] : [32, 52];
		draw(s, [[60 + Math.cos(a) * r0, 60 + Math.sin(a) * r0], [60 + Math.cos(a) * r1, 60 + Math.sin(a) * r1]], 1.4);
	}
	shade(s, arc(60, 60, 24, 24, 20, 160, 14), -0.9, 2.6);
	return svg(s);
}

function flag(): string {
	const s = sheet(271);
	const cloth: P[] = [[34, 14], [60, 8], [84, 18], [108, 12], [104, 34], [108, 52], [84, 58], [60, 48], [34, 54]];
	dab(s, cloth, PINK);
	loop(s, cloth, 1.5);
	draw(s, [[32, 8], [32, 112]], 2);
	dot(s, 32, 6, 3);
	shade(s, [[60, 8], [84, 18], [84, 58], [60, 48]], -0.9, 2.4);
	draw(s, [[14, 112], [24, 108], [40, 112], [52, 110]], 1.1);
	return svg(s);
}

function door(): string {
	const s = sheet(281);
	loop(s, box(22, 6, 76, 110), 1.8);
	loop(s, box(28, 12, 64, 104), 1.3);
	loop(s, box(36, 22, 48, 34), 1.1);
	loop(s, box(36, 64, 48, 42), 1.1);
	loop(s, ellipse(80, 62, 3.5, 3.5, 12), 1.2);
	dab(s, ellipse(80, 62, 4, 4, 10), YELLOW);
	shade(s, box(28, 12, 8, 104), -0.9, 2.2);
	shade(s, box(84, 12, 8, 104), -0.9, 2.2);
	return svg(s);
}

function tv(): string {
	const s = sheet(283);
	draw(s, [[66, 22], [44, 2]], 1.3);
	draw(s, [[74, 22], [98, 4]], 1.3);
	loop(s, ellipse(70, 22, 8, 4, 12), 1.3);
	loop(s, box(8, 24, 124, 76), 1.8);
	loop(s, box(16, 30, 90, 64), 1.4);
	loop(s, ellipse(119, 44, 6, 6, 14), 1.2);
	loop(s, ellipse(119, 62, 6, 6, 14), 1.2);
	dab(s, ellipse(119, 44, 6, 6, 12), YELLOW);
	for (const y of [76, 82, 88]) draw(s, [[112, y], [126, y]], 0.9);
	draw(s, [[24, 100], [18, 110]], 1.5);
	draw(s, [[116, 100], [122, 110]], 1.5);
	shade(s, [[8, 24], [132, 24], [132, 30], [8, 30]], -0.9, 2);
	shade(s, [[106, 30], [112, 30], [112, 94], [106, 94]], -0.9, 2);
	return svg(s, '0 0 140 112');
}

function lens(): string {
	const s = sheet(293);
	dab(s, ellipse(46, 46, 28, 28, 24), YELLOW);
	loop(s, ellipse(46, 46, 30, 30, 36), 2);
	loop(s, ellipse(46, 46, 25, 25, 32), 1.2);
	draw(s, arc(46, 46, 17, 17, 200, 260, 8), 1.2);
	loop(s, [[66, 70], [72, 64], [112, 104], [104, 112]], 1.6);
	shade(s, [[66, 70], [72, 64], [112, 104], [104, 112]], 0.8, 1.8);
	return svg(s);
}

function signboard(): string {
	const s = sheet(307);
	draw(s, [[30, 62], [30, 112]], 1.8);
	draw(s, [[90, 62], [90, 112]], 1.8);
	shade(s, box(30, 62, 4, 50), -0.9, 1.6);
	loop(s, box(6, 6, 108, 56), 1.8);
	loop(s, box(11, 11, 98, 46), 1);
	shade(s, box(6, 56, 108, 6), -0.9, 2);
	draw(s, [[4, 112], [116, 112]], 1.2);
	return svg(s);
}

function noise(): string {
	return (
		'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90">' +
		'<filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/>' +
		'<feColorMatrix type="saturate" values="0"/></filter>' +
		'<rect width="120" height="90" filter="url(#n)"/></svg>'
	);
}

write('state-record', record());
write('state-warrior', sword());
write('state-mage', hat());
write('state-rogue', mask());
write('state-healer', potion());
write('state-pizza', pizza());
write('state-tacos', taco());
write('state-sushi', sushi());
write('lists-chair', chair());
write('lists-ring', ring());
write('lists-fish', fish());
write('lists-sun', sun());
write('lists-flag', flag());
write('styling-nasty', guy({ seed: 71, head: [23, 21], hair: 'wisps', eyes: 'angry', mouth: 'grin', ears: 'bat', top: 'bare' }));
write('async-door', door());
write('async-tv', tv());
write('async-static', noise());
write('async-lens', lens());
write('async-sign', signboard());
