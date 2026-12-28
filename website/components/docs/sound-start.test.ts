import { afterEach, expect, test, vi } from 'vitest';
import { playSound, SOUNDS, type SoundPress } from './sound.ts';
import { hasStarted, play } from './soundboard/player.ts';

vi.mock('./soundboard/player.ts');

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

test('presses waiting for the player and the audio device keep their order without delaying later clicks', async () => {
	const clip = (phase: 'press' | 'release', heard: number): SoundPress => ({ sound: SOUNDS.light, phase, heard, played: true });
	const first = clip('press', 100);
	const release = clip('release', 175);
	const page = { __soundPlay: [first, release] as SoundPress[] | ((press: SoundPress) => void), requestIdleCallback: vi.fn() };
	vi.stubGlobal('window', page);
	vi.stubGlobal('location', { pathname: '/' });
	vi.stubGlobal('requestIdleCallback', page.requestIdleCallback);
	let clock = 0;
	const starts: Promise<number>[] = [];
	vi.mocked(hasStarted).mockImplementation((at) => clock > at);
	vi.mocked(play).mockImplementation((_url, _seconds, _volume, _rate, after) => {
		const start = Promise.resolve(after).then((at) => Math.max(clock, at ?? 0));
		starts.push(start);
		return start;
	});

	playSound(first);
	if (typeof page.__soundPlay !== 'function') throw new Error('The player did not start');
	page.__soundPlay(clip('press', 300));
	playSound(release);
	page.__soundPlay(clip('release', 375));
	expect(await Promise.all(starts)).toEqual([0, 0.075, 0.2, 0.275]);

	clock = 1;
	page.__soundPlay(clip('press', 1500));
	expect(await starts[4]).toBe(1);
});
