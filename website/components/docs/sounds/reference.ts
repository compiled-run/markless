import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/reference',
	sounds: [
		{ control: '.packages-roster .turn', silent: true },
		{ control: '.packages-roster .card[data-turned="true"]', fx: 'card-draw', take: 'b', when: { attribute: 'data-turned' }, check: { press: '.packages-roster .turn' } },
		{ control: '.packages-roster .card[data-turned="false"]', fx: 'card-draw', take: 'd', when: { attribute: 'data-turned', replaced: true }, check: { press: '.packages-roster .turn', occurrences: 0 } },
		{ control: '.packages-roster .chip', ui: THINGS.selector },
		{ control: '.packages-roster .copy', ui: THINGS.webButton },
		{ control: '.packages-roster .everyone', ui: THINGS.webButton },
	],
} satisfies PageSounds;
