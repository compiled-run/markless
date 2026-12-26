import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/concepts/async',
	sounds: [
		{ control: '.corridor button', ui: THINGS.dpad },
		{ control: '.corridor .knight', fx: 'concepts-async-corridor-steps', take: 'a', when: { animation: ['corridor-walk'] }, loop: true, unless: '.loading', example: 'corridor', check: { press: '.corridor' } },
		{ control: '.corridor .screen', fx: 'concepts-async-corridor-door', take: 'a', when: { appears: true }, example: 'corridor' },
		// Matched once it has left the hall, so by its own contents.
		{ control: '.screen:is(:has(> .room), :has(> .loading))', fx: 'concepts-async-corridor-door', take: 'a', when: { leaves: true }, example: 'corridor' },
		{
			control: '.corridor .loading',
			fx: 'concepts-async-corridor-hourglass',
			take: 'a',
			when: { animation: ['corridor-turn'], at: 'start', after: 600 },
			example: 'corridor',
		},
		{
			control: '.corridor .loading',
			fx: 'concepts-async-corridor-hourglass',
			take: 'a',
			when: { animation: ['corridor-turn'], at: 'iteration', after: 600 },
			example: 'corridor',
		},
		{ control: '.corridor .room[data-room="dragon"]', fx: 'concepts-async-corridor-dragon', take: 'a', when: { appears: true }, example: 'corridor' },
		{ control: '.corridor .screen:has(.room[data-room="dragon"])', fx: 'concepts-async-corridor-dragon', take: 'a', when: { appears: true }, example: 'corridor' },

		{ control: '.curtain[data-phase="curtain"]', fx: 'curtain-rope', take: 'c', when: { attribute: 'data-phase' }, example: 'curtain' },
		{ control: '.curtain[data-after="curtain"][data-phase="rest"]', fx: 'curtain-rope', take: 'b', when: { attribute: 'data-phase' }, example: 'curtain' },

		{ control: '.walkie .talk', ui: THINGS.radioKey },
		{ control: '.walkie .talk', fx: 'walkie-talk', take: 'a', example: 'walkie' },
		{ control: '.walkie .base-says[aria-busy="true"]', fx: 'walkie-send', take: 'a', when: { attribute: 'aria-busy' }, example: 'walkie' },
		{ control: '.walkie .base-says[aria-busy="true"]', fx: 'walkie-wait', take: 'a', when: { attribute: 'aria-busy' }, loop: true, example: 'walkie' },
		{
			control: '.walkie .base-says:not([aria-busy="true"])',
			fx: 'walkie-reply',
			take: 'a',
			when: { attribute: 'aria-busy' },
			// Each variation has a wah per syllable: four, seven and seven; the other lines take the nearest count.
			variationFrom: {
				selector: '.base-says',
				map: {
					'Base here. Over.': 1,
					'Copy. Ask nicely. Over.': 2,
					'Copy. One biscuit. Over.': 3,
					'Copy. Over.': 1,
					'Please stop saying over.': 2,
					'No. Over and out.': 1,
				},
			},
			example: 'walkie',
		},

		{ control: '.planes[data-flying="yes"]', fx: 'whoosh-short', take: 'e', when: { attribute: 'data-flying' }, example: 'planes' },
		{ control: '.planes[data-flying="yes"]', fx: 'whoosh-short', take: 'f', when: { attribute: 'data-flying', after: 250 }, example: 'planes' },
		{ control: '.planes .across[aria-busy="true"]', fx: 'concepts-async-planes-sash', take: 'a', when: { attribute: 'aria-busy' }, example: 'planes', check: { driver: 'whoosh-short' } },
		{ control: '.planes .across:not([data-pinned="0"])', fx: 'concepts-async-planes-pin', take: 'a', when: { attribute: 'data-pinned' }, example: 'planes', check: { driver: 'whoosh-short' } },
		// The looping plane meets the window LOOP_MS (2.5 s) after the throw, with or without motion.
		{ control: '.planes[data-flying="yes"]', fx: 'plane-bonk', take: 'c', when: { attribute: 'data-flying', after: 2500 }, example: 'planes' },
		// The figure writes data-flying="no" as it starts up too, before anything has been pinned.
		{ control: '.planes[data-flying="no"]:has(.across:not([data-pinned="0"]))', fx: 'concepts-async-planes-land', take: 'a', when: { attribute: 'data-flying' }, example: 'planes', check: { driver: 'whoosh-short' } },

		{ control: '.claw .drop', ui: THINGS.popDome },
		{ control: '.claw .slipped button', fx: 'coin', take: 'a', example: 'claw' },
		{ control: '.claw .glass', fx: 'concepts-async-claw-aim', take: 'a', when: { attribute: 'aria-valuenow' }, example: 'claw', check: { keys: { on: '.claw .glass', press: ['ArrowLeft'] } } },
		// The claw is busy from the drop until the toy is won or slips, and only for an instant over a toy already won; the arms shut 43% into the 0.7 s descent.
		// Reduced motion shuts the arms at once and drops nothing, so the descent, slip and prize recordings, which follow the motion, stay silent.
		{ control: '.claw [aria-busy="true"]', fx: 'claw-drop', take: 'i', when: { attribute: 'aria-busy', after: 40 }, motionOnly: true, example: 'claw' },
		{ control: '.claw [aria-busy="true"]', fx: 'claw-grab', take: 'a', when: { attribute: 'aria-busy', after: 300, afterReduced: 0 }, example: 'claw' },
		{ control: '.claw .slipped', fx: 'concepts-async-claw-slip', take: 'a', when: { appears: true }, motionOnly: true, example: 'claw', check: { driver: 'claw-drop' } },
		{ control: '.claw .prize.fresh', fx: 'concepts-async-claw-prize', take: 'a', when: { appears: true }, motionOnly: true, example: 'claw' },

		// Last, so the box's GO press comes long after its rope pull has let the curtain rest. Both recordings follow the stagehand's walk and the 220 ms slide, which reduced motion leaves out.
		{ control: '.curtain[data-phase="change"]', fx: 'concepts-async-curtain-wagon', take: 'a', when: { attribute: 'data-phase' }, motionOnly: true, example: 'curtain', check: { press: '.curtain button.control[data-sound]' } },
		{ control: '.curtain[data-after="change"][data-phase="rest"]', fx: 'concepts-async-curtain-set', take: 'a', when: { attribute: 'data-phase' }, motionOnly: true, example: 'curtain', check: { press: '.curtain button.control[data-sound]' } },
	],
} satisfies PageSounds;
