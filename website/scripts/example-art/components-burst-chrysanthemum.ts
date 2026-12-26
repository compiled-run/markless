// Trial burst, chrysanthemum: long and short rays in turn, each long one trailing sparks that sink a little.
import { burstSheet, polar } from './components-burst-kit.ts';
import type { P } from '../../components/figures/ink/ink.ts';

burstSheet('components-chrysanthemum', 13001, (pen, ox) => {
	const c: P = [ox + 80, 74];
	pen.glow(c, 66, 7);
	const count = 32;
	for (let i = 0; i < count; i++) {
		const long = i % 2 === 0;
		const a = (i / count) * Math.PI * 2;
		const reach = long ? 52 + pen.rnd() * 4 : 30 + pen.rnd() * 4;
		const ray = Array.from({ length: 8 }, (_, k): P => {
			const t = k / 7;
			const [x, y] = polar(c, a, 10 + (reach - 10) * t);
			return [x, y + (long ? t * t * 3 : 0)];
		});
		pen.ray(ray, long ? 1.7 : 1.2);
		const [x, y] = ray[7]!;
		pen.spark(x, y, long ? 1.9 : 1.4);
		if (!long) continue;
		for (let s = 1; s <= 3; s++) {
			const [sx, sy] = polar([x, y], a, s * 3.2);
			pen.spark(sx + (pen.rnd() - 0.5), sy + s * s * 0.9, 1.15 - s * 0.22);
		}
	}
	pen.core(c, 6);
});
