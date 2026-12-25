import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/start/reading-tsrx',
	sounds: [
		{ control: '.stage[data-part] .hit.clear', ui: THINGS.webButton },
		{ control: '.stage[data-part] .hit.reload', ui: THINGS.paperTap },
		{ control: '.stencil .scene:not([data-move="rest"])', fx: 'start-reading-tsrx-stencil-sheet', take: 'b', when: { attribute: 'data-move' }, check: { keys: { on: 'figure.stencil .control.next', press: ['Enter'] } } },
		{ control: '.wizvite button', ui: 'tonal-on', undo: { when: '.yes', sound: 'tonal-off' } },
		{ control: '.wizvite button.yes', fx: 'start-reading-tsrx-rsvp-sparkle', take: 'a', when: { attribute: 'class' }, example: 'rsvp', check: { press: '.wizvite button' } },
		{ control: '.doorway button', fx: 'bell', take: 'a', example: 'doorway' },
		{ control: '.doorway .door img:not([src*="grandalf"])', fx: 'start-reading-tsrx-doorway-arrive', take: 'a', when: { attribute: 'src', replaced: true }, example: 'doorway', check: { press: '.doorway button' } },
		{ control: '.doorway .door img[src*="grandalf"]', fx: 'start-reading-tsrx-doorway-grandalf', take: 'a', when: { attribute: 'src', replaced: true }, example: 'doorway' },
		{ control: '.step[data-code-step][data-done=""]', fx: 'start-try-tick', take: 'a', when: { attribute: 'data-done' } },
		{
			control: '.code-block[data-code-edited][data-code="error"]',
			fx: 'error',
			take: 'f',
			when: { attribute: 'data-code' },
			example: 'doorway',
		},
	],
} satisfies PageSounds;
