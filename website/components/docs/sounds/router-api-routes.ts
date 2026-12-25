import { THINGS } from './things.ts';
import dentist from './_api-form-play-1.ts';
import type { PageSounds } from './types.ts';

// The robot check: picture squares toggle like a web control, Verify is a web button, each square turning over is a card flip, and the party duck quacks once its picture is whole.
export default {
	page: '/router/api-routes',
	sounds: [
		{ control: '.duckcheck .grid button', ui: THINGS.toggleOn, undo: { when: "[aria-pressed='true']", sound: THINGS.toggleOff } },
		{ control: '.duckcheck .verify', ui: THINGS.webButton },
		{ control: '.duckcheck .grid button', fx: 'api-endpoint-r6-2-flip', take: 'a', volume: 0.6, when: { animation: ['duckcheck-over', 'duckcheck-back', 'duckcheck-turn'], at: 'start' }, motionOnly: true },
		{ control: ".duckcheck[data-phase='human'] .quack", fx: 'api-endpoint-r6-2-quack', take: 'a', when: { animation: ['duckcheck-pop', 'duckcheck-quack'], at: 'start' } },
		...dentist.sounds,
	],
} satisfies PageSounds;
