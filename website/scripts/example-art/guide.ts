// The host guides: the wide browser window, a sign-in button, and the pink arrows that point at what to press or add.
// Run from website/: node --experimental-strip-types scripts/example-art/guide.ts
import { stroke } from '../../components/figures/ink/ink.ts';
import { sheet } from './pages-run-kit.ts';
import type { P } from './pages-run-kit.ts';
import { drawn, guidePen } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

// The reader's app at its link, before and after a change, wide and on a phone; and the button in it.
for (const [name, wide, high, seed] of [['guide-window', 188, 88, 43001], ['guide-window-again', 188, 88, 43301], ['guide-window-phone', 98, 122, 43601], ['guide-window-again-phone', 98, 122, 43901]] as const) {
	const s = sheet(seed);
	save(name, drawn(s, wide, high, guidePen(s).browser(wide, high)));
}
{
	const s = sheet(44201);
	save('guide-button', drawn(s, 36, 13, guidePen(s).field(1.2, 1.2, 32, 9)));
}
{
	const s = sheet(44301);
	save('guide-button-wide', drawn(s, 43, 13, guidePen(s).field(1.2, 1.2, 39, 9)));
}

// A pencil loop round a piece of code: 9.6 a letter, on a line of 20.8.
for (const [i, [name, letters]] of ([['nitro', 5], ['wrangler', 8]] as const).entries()) {
	const s = sheet(48401 + i * 60);
	const [wide, high] = [letters * 9.6 + 9, 34];
	const round = (grow: number, from: number, to: number): P[] =>
		Array.from({ length: 49 }, (_, k): P => {
			const turn = from + ((to - from) * k) / 48;
			const flat = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62;
			return [wide / 2 + flat(Math.cos(turn)) * (wide / 2 - 1.6 + grow), high / 2 + flat(Math.sin(turn)) * (high / 2 - 3.4 + grow) + (k / 48 - 0.5) * 2.2];
		});
	s.ink += stroke(round(0, -2.5, 4.3), { w: 1.7, seed: s.seed++, over: 0, wobble: 0.4 });
	s.ink += stroke(round(0.9, -1.2, 2.9), { w: 0.8, seed: s.seed++, over: 0, wobble: 0.7 });
	save(`guide-loop-${name}`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide} ${high}"><path fill="#ee8a2a" d="${s.ink}"/></svg>`);
}
