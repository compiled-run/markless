import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/concepts/lists',
	sounds: [
		{ control: '.feed .like', ui: THINGS.toggleOn, undo: { when: ':checked', sound: THINGS.toggleOff } },
		{ control: '.race .snail', fx: 'snail-cheer', take: 'a', example: 'race' },
		{ control: '.race[data-phase="over"]', fx: 'lists-race-finish', take: 'a', when: { attribute: 'data-phase' }, example: 'race', check: { keys: { on: '.race .snail', press: Array(60).fill('Enter') } } },
		// The shape lands 75% into its 0.55 s fall, which starts a frame after it is put in; reduced motion has no fall and no rattle.
		{
			control: '.sorter .bin .shape',
			fx: 'shape-sorter-drop',
			take: 'a',
			when: { appears: true, after: 430, afterReduced: 0 },
			example: 'sorter',
		},
		{
			control: '.sorter > .shape.held:not([style*="translate"])',
			fx: 'lists-sorter-reject',
			take: 'b',
			when: { attribute: 'style' },
			motionOnly: true,
			example: 'sorter',
			check: { keys: { on: '.sorter button.shape', press: ['3', 'Enter'] } },
		},
		{
			control: '.sorter.tipped > .shape',
			fx: 'shape-sorter-drop',
			take: 'a',
			volume: 0.7,
			when: { animation: ['tumble'], at: 'end' },
			example: 'sorter',
		},
		{ control: '.number-three .man', fx: 'lineup-swap', take: 'd', when: { appears: true }, example: 'lineup' },
		{
			control: '.number-three .man[style*="translate"]:not([style*="z-index"])',
			fx: 'lineup-swap',
			take: 'd',
			when: { attribute: 'style' },
			example: 'lineup',
		},
		{ control: '.number-three .wall .ink', fx: 'lists-lineup-arrow', take: 'a', when: { attribute: 'd' }, example: 'lineup' },
		{
			control: '.number-three:not([data-alarmed=""])',
			fx: 'lists-lineup-gasp',
			take: 'c',
			when: { attribute: 'data-alarmed' },
			example: 'lineup',
		},
	],
} satisfies PageSounds;
