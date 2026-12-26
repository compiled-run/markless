import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/contributing/dev-setup',
	sounds: [
		{ control: '.first-hour .pip', ui: THINGS.stepper },
		{ control: '.first-hour .slip-fix', ui: THINGS.mouseClick },
	],
} satisfies PageSounds;
