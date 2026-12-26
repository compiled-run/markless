import type { PageSounds } from './types.ts';
import dojo from './_middleware-gate-playground.ts';
import { THINGS } from './things.ts';

export default {
	page: '/router/middleware',
	sounds: [
		...dojo.sounds,
		{ control: '.strip button', ui: THINGS.switchFlip, keys: ['ArrowLeft', 'ArrowRight'] },
	],
} satisfies PageSounds;
