import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

// The monk's four elements: each sounds on every step its slider takes, as the water surges, the stone thumps up, the fire flares and the wind gusts.
export default {
	page: '/how-it-works/compiler',
	sounds: [
		{ control: '.explorer .edit', ui: THINGS.lockOpen, undo: { when: '[aria-pressed="true"]', sound: THINGS.lockShut } },
		{ control: '.bending [name="water"]', fx: 'how-it-works-compiler-bend-water', take: 'a', steps: true, volume: 0.7 },
		{ control: '.bending [name="earth"]', fx: 'how-it-works-compiler-bend-earth', take: 'a', steps: true },
		{ control: '.bending [name="fire"]', fx: 'how-it-works-compiler-bend-fire', take: 'a', steps: true, volume: 0.8 },
		{ control: '.bending [name="air"]', fx: 'how-it-works-compiler-bend-air', take: 'a', steps: true, volume: 0.8 },
	],
} satisfies PageSounds;
