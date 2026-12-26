import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/contributing/specs-and-rules',
	sounds: [
		{ control: '.specs-steps .pip', ui: THINGS.stepper },
		{ control: '.specs-steps .open-spec', ui: THINGS.mouseClick },
		{ control: '.specs-steps :is(.edit-src, .write)', ui: THINGS.webButton },
	],
} satisfies PageSounds;
