import type { PageSounds } from './types.ts';
import barber from './_links-differs-r6-3.ts';
import caddie from './_links-caddie-clean-1.ts';
import tomb from './_links-navigate-r6-4.ts';

// Times are from the beat flip: the good key reaches the lock at 550 ms and turns until 770, the door opens at 900; the typo key first bumps the lock at 440.
export default {
	page: '/router/links',
	sounds: [
		...barber.sounds,
		...caddie.sounds,
		...tomb.sounds,
		{ control: '.scene[data-tried="good"]', fx: 'router-links-key-turn', take: 'a', when: { attribute: 'data-beat', after: 520, afterReduced: 0 }, check: { keys: { on: '.key.good', press: ['Enter'] } } },
		{ control: '.door[data-door="open"]', fx: 'router-links-door-open', take: 'a', when: { attribute: 'data-door', after: 900, afterReduced: 250 }, check: { keys: { on: '.key.good', press: ['Enter'] } } },
		{ control: '.door[data-door="shut"]', fx: 'router-links-door-shut', take: 'a', when: { attribute: 'data-door' }, check: { keys: { on: '.key.good', press: ['Enter', 'Enter'] } } },
		{ control: '.scene[data-tried="typo"]', fx: 'router-links-key-balk', take: 'a', motionOnly: true, when: { attribute: 'data-beat', after: 430 }, check: { keys: { on: '.key.typo', press: ['Enter'] } } },
	],
} satisfies PageSounds;
