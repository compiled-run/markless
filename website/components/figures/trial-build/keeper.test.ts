import { readFileSync } from 'node:fs';
import { describe as group, expect, it } from 'vitest';
import { clampAim, current, describe, MISTAKES, MOUTH, nextPoint, poseFor, PRESS_POINTS, shoot, START, steer, where } from './keeper-model.ts';
import { drawing, FAR, GLOVE_R, POSES } from './keeper.ts';
import { compactArt } from '../ink/compact-path.ts';
import { spriteArt } from '../ink/sprite.ts';

const art = drawing();
const piece = readFileSync(new URL('./keeper-anatomy.tsui', import.meta.url), 'utf8');
const page = readFileSync(new URL('../../../pages/concepts/state.mdx', import.meta.url), 'utf8');
const shots = (n: number) => Array.from({ length: n }).reduce<typeof START>((v) => shoot(v, ...nextPoint(v)), START);
const GROUND = 246;

/** The posed keeper moved so its ball point sits on the aim, as the CSS does with --tx/--ty minus --px/--py. */
function placed(x: number, y: number) {
	const name = poseFor(x, y, art.aimMap.poses);
	const pose = art.aimMap.poses.find((p) => p.name === name)!;
	const skeleton = POSES.find((p) => p.name === name)!.s;
	const dx = x - pose.ax;
	const dy = y - pose.ay;
	const gloves = skeleton.arms.map(([elbow, hand]) => {
		const l = Math.hypot(hand[0] - elbow[0], hand[1] - elbow[1]);
		return [hand[0] + ((hand[0] - elbow[0]) / l) * 5 + dx, hand[1] + ((hand[1] - elbow[1]) / l) * 5 + dy];
	});
	const points = [skeleton.head, skeleton.neck, skeleton.hip, ...skeleton.arms.flat(), ...skeleton.legs.flat()].map(([px, py]) => [px + dx, py + dy]);
	return { name, dy, gloves, points, feet: skeleton.legs.map(([, foot]) => foot[1] + dy) };
}

group('the goalkeeper', () => {
	it('carries two one-line mistakes, plainest first, one per shot, each with its fix', () => {
		expect(MISTAKES.map((m) => [m.before, m.after])).toEqual([
			['let cart = 0', 'let cart = state(0)'],
			["state(() => 'Ada')", "state('Ada')"],
		]);
		for (const m of MISTAKES) expect(Math.max(m.before.length, m.after.length)).toBeLessThanOrEqual(22);
		expect(current(START)).toBe(0);
		expect([1, 2, 3, 4].map((n) => current(shots(n)))).toEqual([0, 1, 0, 1]);
		expect(MISTAKES.some((m) => m.before.includes('new '))).toBe(false);
	});

	it('shoots at exactly the aimed point, clamped inside the frame, and restarts at once', () => {
		const one = shoot(START, 203, 141);
		expect([one.x, one.y, one.beat]).toEqual([203, 141, 'odd']);
		const wide = shoot(one, 20, 400);
		expect([wide.x, wide.y, wide.beat, wide.shots]).toEqual([MOUTH.x0, MOUTH.y1, 'even', 2]);
		expect(clampAim(9999, -50)).toEqual([MOUTH.x1, MOUTH.y0]);
		expect(PRESS_POINTS.map((_, i) => nextPoint(shots(i)))).toEqual([...PRESS_POINTS]);
	});

	it('moves the aim by arrow keys in small steps, and big ones with Shift', () => {
		expect(steer(280, 160, 'ArrowLeft', false)).toEqual([268, 160]);
		expect(steer(280, 160, 'ArrowUp', true)).toEqual([280, 120]);
		expect(steer(MOUTH.x1, MOUTH.y0, 'ArrowRight', true)).toEqual([MOUTH.x1, MOUTH.y0]);
	});

	it('meets the ball with a glove at every point of a 7 by 5 grid across the mouth, never sinking into the grass or leaving the frame', () => {
		for (let i = 0; i < 7; i++) {
			for (let j = 0; j < 5; j++) {
				const x = MOUTH.x0 + ((MOUTH.x1 - MOUTH.x0) * i) / 6;
				const y = MOUTH.y0 + ((MOUTH.y1 - MOUTH.y0) * j) / 4;
				const k = placed(x, y);
				const reach = Math.min(...k.gloves.map(([gx, gy]) => Math.hypot(gx! - x, gy! - y)));
				expect(reach, `${k.name} at ${x},${y}`).toBeLessThanOrEqual(GLOVE_R + 19 * FAR);
				expect(k.dy, `${k.name} lifts, never sinks, at ${x},${y}`).toBeLessThanOrEqual(1.5);
				expect(k.dy, `${k.name} jumps or floats too far at ${x},${y}`).toBeGreaterThanOrEqual(-36);
				for (const foot of k.feet) expect(foot).toBeLessThanOrEqual(GROUND + 1);
				for (const [px] of k.points) expect(px!).toBeGreaterThan(96);
				for (const [px] of k.points) expect(px!).toBeLessThan(464);
			}
		}
	});

	it('catches with both hands at his body, dives to either side, and names the region it went to', () => {
		expect(poseFor(280, 160, art.aimMap.poses)).toBe('chin');
		expect(poseFor(280, 186, art.aimMap.poses)).toBe('chest');
		expect(poseFor(280, 84, art.aimMap.poses)).toBe('overhead');
		expect(poseFor(130, 215, art.aimMap.poses)).toBe('left0');
		expect(poseFor(430, 90, art.aimMap.poses)).toBe('right4');
		expect([where(120, 85), where(440, 85), where(280, 85), where(120, 215), where(280, 160)]).toEqual(['into the top left corner', 'into the top right corner', 'just under the bar', 'low to the left', 'straight at him']);
		expect(describe(shoot(START, 120, 215))).toBe('Saved, low to the left. let cart = 0 becomes let cart = state(0).');
		expect(describe(START)).toBe('Reset. The ball carries let cart = 0 again.');
	});

	it('flashes only the glove that meets the ball, and draws a different keeper for every pose', () => {
		const dive = art.poses.find((p) => p.name === 'left1')!;
		expect(dive.catchGloves.length).toBeGreaterThan(0);
		expect(dive.catchGloves.length).toBeLessThanOrEqual(dive.gloves.length);
		expect(new Set(art.poses.map((p) => p.bodyInk)).size).toBe(art.poses.length);
	});

	it('keeps the net still, access and reduced motion, and only shared colour tokens', () => {
		expect(piece).not.toMatch(/\.net[^{]*\{[^}]*(transform|animation)/);
		expect(piece).toContain('aria-live="polite"');
		expect(piece).toContain('prefers-reduced-motion: reduce');
		expect(piece).toContain("event.key !== 'Escape'");
		expect(piece).not.toMatch(/#[0-9a-f]{3,6}\b|oklch\(/i);
	});

	it('draws the same scene every time, with enough ink to not look thin', () => {
		expect(art.goal.ink.length).toBeGreaterThan(1500);
		expect(art.poses[0]!.bodyInk.length).toBeGreaterThan(1500);
		expect(JSON.stringify(drawing())).toBe(JSON.stringify(art));
	});

	it('is placed on the State page', () => {
		expect(page).toContain("import KeeperAnatomy from '../../components/figures/trial-build/keeper-anatomy.tsui';");
		expect(page).toContain('<KeeperAnatomy />');
	});
});

group('frozen art', () => {
	it('freezes the drawing into a plain-data module the compiler can read (run with -u after editing)', async () => {
		const sprite = spriteArt(compactArt(art), new Set(['hit', 'mouth']));
		const module = `// Written by keeper.test.ts from keeper.ts. Run the figure tests with -u to refresh.
import type { drawing } from './keeper.ts';

export const art: ReturnType<typeof drawing> = ${JSON.stringify(sprite.art, null, '\t')};
`;
		await expect(module).toMatchFileSnapshot('./keeper.art.ts');
		await expect(sprite.svg).toMatchFileSnapshot('./keeper.ink.svg');
	});
});
