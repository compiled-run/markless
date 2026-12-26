import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/_api-form-play-1',
	sounds: [
		{ control: '.chomp-check button', fx: 'middleware-robot-5-brush', take: 'a', volume: 0.55 },
		{ control: '.chomp-check .refused', fx: 'payload-ships-chomp', take: 'a', when: { appears: true } },
		{ control: '.chomp-check[data-clean] p', fx: 'start-reading-tsui-rsvp-sparkle', take: 'a', when: { appears: true, after: 140, afterReduced: 0 } },
		{ control: '.chomp-check a', ui: THINGS.webButton },
	],
} satisfies PageSounds;
