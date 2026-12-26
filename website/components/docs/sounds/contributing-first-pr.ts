import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/contributing/first-pr',
	sounds: [
		{ control: '.pr-steps .pip', ui: THINGS.stepper },
		{ control: '.pr-steps .merge-button', ui: THINGS.bigClick },
		{ control: '.pr-steps .act', ui: THINGS.webButton },
	],
} satisfies PageSounds;
