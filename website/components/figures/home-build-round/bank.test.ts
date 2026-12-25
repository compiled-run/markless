import { expect, it } from 'vitest';
import { advance, aim, arm, finish, fire, lineUp, move, plan, ready, type Shot } from './bank.ts';
import {
	cut,
	fps,
	launch,
	nine,
	opening,
	rack,
	rolling,
	step,
	tapPower,
	trajectory,
	white,
} from './physics.ts';

it('banks the opening shot once into the bottom right pocket', () => {
	const { banks, path, pocket } = trajectory(opening);
	expect(pocket).toBe('bottom right');
	expect(banks).toHaveLength(1);
	expect(path[1]).toEqual(banks[0]);
	expect(Math.hypot(path[2]!.x - 648, path[2]!.y - 259)).toBeLessThan(1);
	const shot = ready();
	expect(plan(shot).arrow).not.toBe('');
	const played = fire(shot, 0, true);
	expect(plan(played).guide).toBe('');
	expect(plan(played).arrow).toBe('');
	expect(plan(played).pocket).toBe(pocket);
});

it('only sounds the draw while the cue is actually gaining power', () => {
	const held = arm(ready(), 0);
	expect(plan(advance(held, 100)).grip).toBe('start');
	expect(plan(advance(held, 350)).grip).toBe('drawing');
	expect(plan(advance(held, 1290)).grip).toBe('full');
	expect(plan(fire(held, 400, false)).grip).toBeUndefined();
	expect(plan(ready()).grip).toBeUndefined();
});

it('leaves a slow ball at the lip and rebounds a graze off the cushion jaw', () => {
	const near = launch(-90, 0, { nine: { x: 500, y: 155 }, white: { x: 348, y: 155 }, turn: 0 });
	while (rolling(near)) step(near);
	expect(near.white.pocket).toBe('');
	expect(near.white.x).toBe(348);
	expect(near.white.y).toBeCloseTo(155 - 210 ** 2 / (2 * 248));

	const graze = launch(-90, 0, { nine: { x: 500, y: 155 }, white: { x: 365, y: 145 }, turn: 0 });
	while (rolling(graze)) step(graze);
	expect(graze.white.pocket).toBe('');
	expect(graze.white.banks).toBeGreaterThan(0);
});

it('keeps an off-centre pot on its line and falls without snapping to the middle', () => {
	for (const sign of [-1, 1]) {
		const x = 348 + sign * 9;
		const table = launch(90 * sign, tapPower, { nine: { x: 500, y: 155 }, white: { x, y: 155 }, turn: 0 });
		while (rolling(table)) {
			step(table);
			expect(table.white.x).toBeCloseTo(x);
			if (table.white.pocket) expect(table.white.y).toBeCloseTo(sign < 0 ? 47 : 259);
		}
		expect(table.white.drop).toBe(1);
		const shot: Shot = { ...ready(90 * sign), phase: 'played', since: 0, table };
		expect(plan(shot).style).toContain('--white-mask:circle(22px at 348px ' + (sign < 0 ? 47 : 259) + 'px)');
	}
});

it('distinguishes a straight miss from a different pocket and aims through a full turn', () => {
	const flat = ready(0);
	const miss = trajectory(flat.angle);
	expect(miss.pocket).toBe('');
	expect(miss.path[1]).toEqual(nine);
	expect(miss.lead[1]!.y).toBeCloseTo(white.y);
	expect(miss.lead[1]!.x).toBeGreaterThan(white.x);
	const steep = aim(flat, cut(-66));
	expect(steep.phase).toBe('ready');
	expect(trajectory(steep.angle).pocket).toBe('top middle');
	expect(aim(flat, -180).angle).toBe(-180);
	expect(aim(flat, 180).angle).toBe(-180);
	expect(aim(flat, 360).angle).toBe(0);
	expect(trajectory(180).lead[1]!.x).toBeLessThan(white.x);
	expect(trajectory(-90).lead[1]!.y).toBeLessThan(white.y);
	expect(trajectory(90).lead[1]!.y).toBeGreaterThan(white.y);
});

it('tracks a captured cue through a turn, and only fires on its own pointer release', () => {
	const cue: Shot = {
		layout: rack,
		phase: 'cue',
		angle: opening,
		initial: opening,
		pointer: 7,
		power: tapPower,
		since: 100,
		pull: 0,
		unit: 2,
		start: { x: 150, y: 280 },
		left: 10,
		top: 20,
	};
	const event = {
		pointerId: 7,
		type: 'pointerup',
		timeStamp: 600,
		clientX: 262,
		clientY: 122,
	} as PointerEvent;
	const held = move(cue, event);
	expect(held.angle).not.toBe(opening);
	expect(finish(held, event, false)).toMatchObject({ phase: 'rolling', angle: held.angle });
	expect(finish(held, { ...event, type: 'pointercancel' }, false)).toEqual(ready());
	expect(finish(held, { ...event, pointerId: 8 }, false)).toBe(held);
});

it('always has a direction arrow at rest and after a miss, even for short banks and thin cuts', () => {
	for (const power of [0, tapPower, 1]) {
		for (let angle = -180; angle < 180; angle++) {
			const shot = { ...ready(angle), power };
			expect(plan(shot).arrow).not.toBe('');
			const next = plan(fire(shot, 0, true));
			if (!next.finished) expect(next.arrow).not.toBe('');
		}
	}
});

it('a soft shot stops short, a tap sinks the nine and a hard stroke arrives earlier', () => {
	const hold = { phase: 'armed', since: 0, power: 0, angle: opening, layout: rack } as const;
	const soft = advance(fire(hold, 205, false), 5000);
	const tapped = fire(hold, 75, false);
	const hard = fire(hold, 1420, false);
	expect(soft).toMatchObject({
		phase: 'played',
		table: { nine: { pocket: '', banks: 0, vx: 0, vy: 0 } },
	});
	expect(advance(tapped, 925).phase).toBe('rolling');
	expect(advance(tapped, 2000)).toMatchObject({
		phase: 'played',
		table: { nine: { pocket: 'bottom right' } },
	});
	expect(advance(hard, 2270)).toMatchObject({
		phase: 'rolling',
		power: 1,
		table: { nine: { pocket: 'bottom right' } },
	});
	expect(advance(hard, 2350)).toMatchObject({
		phase: 'played',
		power: 1,
		table: { nine: { pocket: 'bottom right', drop: 1 } },
	});
});

it('slows down on felt, loses speed on rebounds and transfers only normal velocity on a cut', () => {
	const table = launch(cut(-25), tapPower);
	const speed = (ball: typeof table.nine) => Math.hypot(ball.vx, ball.vy);
	let lossOnRail = 0;
	while (rolling(table) && table.frame < 4 * fps) {
		const before = speed(table.nine);
		const banks = table.nine.banks;
		const contacts = table.contacts;
		step(table);
		if (before > 0 && table.contacts === contacts) {
			expect(speed(table.nine)).toBeLessThan(before);
			if (banks !== table.nine.banks) lossOnRail += before - speed(table.nine);
		}
	}
	expect(table.contacts).toBe(1);
	expect(lossOnRail).toBeGreaterThan(20);
	expect(table.white.travel).toBeGreaterThan(Math.hypot(nine.x - white.x, nine.y - white.y));
	expect(rolling(table)).toBe(false);
});

it('preserves a miss for the next shot and reracks after a pocket', () => {
	const miss = fire(ready(180), 0, true);
	if (miss.phase !== 'played') throw new Error('Shot did not settle');
	const following = aim(miss, 90);
	expect(following.layout.white.x).toBe(miss.table.white.x);
	expect(following.layout.white.x).not.toBe(white.x);
	expect(lineUp(fire(ready(), 0, true))).toEqual(ready());
});

it('predicts the same endpoints at different frame rates and with reduced motion', () => {
	for (const angle of [-76, -59, opening, -22, 0, 12]) {
		const start = fire(ready(angle), 0, false);
		const end = advance(advance(start, 630), 6000);
		expect(end).toEqual(fire(ready(angle), 0, true));
		if (end.phase !== 'played') throw new Error('Shot did not settle');
		const { x, y } = end.table.nine;
		expect(trajectory(angle).path.at(-1)).toEqual({ x, y });
	}
});
