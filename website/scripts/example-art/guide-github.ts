// Connecting a repository in Cloudflare's dashboard: the app's Settings, then the form (scripts/guides/cloudflare-builds.txt). 98 x 78 each; github.ts has the words.
// Run from website/: node --experimental-strip-types scripts/example-art/guide-github.ts
import { stroke } from '../../components/figures/ink/ink.ts';
import { sheet } from './pages-run-kit.ts';
import type { P, Sheet } from './pages-run-kit.ts';
import { drawn, guidePen } from './guide-pen.ts';
import { save } from './pages-round3-save.ts';

const [WIDE, HIGH] = [98, 78];

function loop(s: Sheet, x: number, y: number, w: number, h: number): string {
	const round = (grow: number, from: number, to: number): P[] =>
		Array.from({ length: 49 }, (_, k): P => {
			const turn = from + ((to - from) * k) / 48;
			const flat = (v: number) => Math.sign(v) * Math.abs(v) ** 0.6;
			return [x + w / 2 + flat(Math.cos(turn)) * (w / 2 + grow), y + h / 2 + flat(Math.sin(turn)) * (h / 2 + grow) + (k / 48 - 0.5) * 0.8];
		});
	return ([[0, -2.5, 4.3, 0.65], [0.45, -1.2, 2.9, 0.32]] as const).map(([grow, from, to, w]) => `<path fill="#ee8a2a" d="${stroke(round(grow, from, to), { w, seed: s.seed++, over: 0, wobble: 0.2 })}"/>`).join('');
}

{
	const s = sheet(52001);
	const { ink, field, browser } = guidePen(s);
	const frame = browser(WIDE, HIGH);
	ink([[2, 35], [WIDE - 3.6, 35.2]], 0.35);
	ink([[37, 34.6], [54, 34.7]], 1.1);
	field(6, 53, 84, 15);
	save('guide-github-settings', drawn(s, WIDE, HIGH, frame, loop(s, 34.6, 26.2, 21.6, 7.4) + loop(s, 66.4, 56.2, 21.4, 8.2)));
}
{
	const s = sheet(52301);
	const { field, browser } = guidePen(s);
	const frame = browser(WIDE, HIGH);
	for (const y of [22, 41, 60]) field(6, y, 84, 8.6, y === 41);
	save('guide-github-connect', drawn(s, WIDE, HIGH, frame, loop(s, 4, 39.4, 88, 12.4)));
}
