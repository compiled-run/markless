import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/_pages-files4-variants',
	sounds: [
		{ control: ':is(.kicks, .levels, .year-desk, .shipyard) button:not(.door, .name)', ui: THINGS.webButton },
		{ control: '.year-desk .name', ui: THINGS.mouseClick },
		{ control: '.kicks .shoe', fx: 'build-shared-pocket-land', take: 'a', when: { appears: true, after: 180, afterReduced: 0 } },
		{ control: '.levels .door', fx: 'concepts-conditionals-room-door-open', take: 'a' },
		{ control: '.levels .new .hero', fx: 'build-shared-jump-land', take: 'b', when: { appears: true, after: 230, afterReduced: 0 } },
		{ control: '.year-desk .card', fx: 'card-draw', take: 'a', when: { appears: true, after: 250, afterReduced: 0 } },
		{ control: '.shipyard .hull', fx: 'router-pages-files4-ship-settle', take: 'a', when: { animation: ['shipyard-lower'], at: 'end' } },
	],
} satisfies PageSounds;
