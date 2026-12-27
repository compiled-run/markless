import { describe, expect, test } from 'vitest';
import { auto, press, settle, start, type Game, type Input } from './course.ts';

/** Plays inputs at home, letting each move finish, and lets GitHub run by itself after a push. */
function play(game: Game, inputs: Input[]): Game {
	let next = game;
	for (const input of inputs) {
		next = press(next, input);
		let guard = 0;
		while (next.move !== 'rest' && guard++ < 200) next = auto(settle(next));
	}
	return next;
}

const level0: Input[] = ['right', 'right', 'right', 'hop', 'right', 'right', 'right'];
const level1: Input[] = ['right', 'right', 'hop', 'right', 'right', 'hop', 'right', 'right'];
const level2: Input[] = ['right', 'hop', 'right', 'right', 'hop', 'hop', 'right', 'right'];

describe('the CI course', () => {
	test('walking into a bug fails that job and knocks the commit back to the level start', () => {
		const game = play(start(), ['right', 'right', 'right', 'right']);
		expect(game.home).toBe('200-');
		expect(game.x).toBe(0);
		expect(game.stamp).toBe(0);
	});

	test('jumping on the bug fixes it, and the flag ticks the job at home', () => {
		const game = play(start(), level0);
		expect(game.fixed[0]).toBe('1');
		expect(game.home[0]).toBe('1');
		expect(game.x).toBe(7);
	});

	test('the push runs the same course on GitHub, where browser fails and test with it, and the commit falls back home', () => {
		const game = play(start(), [...level0, ...level1, ...level2]);
		expect(game.home).toBe('1110');
		expect(game.cloud).toBe('11122');
		expect(game.world).toBe('home');
		expect(game.x).toBe(24);
		expect(game.homeLevels).toBe(4);
	});

	test('with browser fixed at home, the next push passes every lane, opens the gate and merges', () => {
		const home = play(start(), [...level0, ...level1, ...level2]);
		const game = play(home, ['right', 'right', 'hop', 'right', 'right', 'right', 'right']);
		expect(game.home).toBe('1111');
		expect(game.cloud).toBe('11111');
		expect(game.done).toBe(true);
	});
});
