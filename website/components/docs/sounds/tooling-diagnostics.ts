import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/tooling/diagnostics',
	sounds: [
		{ control: '.overlay-toy .edits button', ui: THINGS.selector },
		// The rooftop kid: a chalk stroke and a landing as she dashes, her key winding back; with no outline left, the key alone.
		{ control: '.chalk-alley .roof', fx: 'diagnostics-key-alley-dash', take: 'a', check: { press: '.chalk-alley .roof' } },
		{ control: '.chalk-alley:has(.chalk) .kid', fx: 'diagnostics-key-alley-wind', take: 'a', check: { press: '.chalk-alley .kid' } },
		{ control: '.chalk-alley:not(:has(.chalk)) .kid', fx: 'diagnostics-key-alley-wind', take: 'b' },
		// The villain's board: a card coming off the cork, and pinned back in a column; one press that lifts every card lifts them all at once.
		{ control: '.lair-board > button', silent: true },
		{ control: '.lair-board > button[data-held]', fx: 'diagnostics-warn-lair-lift', take: 'a', when: { attribute: 'data-held' } },
		{ control: '.lair-board > button', fx: 'diagnostics-warn-lair-pin', take: 'a', when: { attribute: 'data-col', replaced: true } },
	],
} satisfies PageSounds;
