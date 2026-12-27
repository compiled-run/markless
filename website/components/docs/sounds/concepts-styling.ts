import type { PageSounds } from './types.ts';

const lightsOut = { keys: { on: '.cantina .dimmer', press: ['Home'] } };

export default {
	page: '/concepts/styling',
	sounds: [
		{
			control: '.quick-change .shadow',
			fx: 'curtain-quick-change',
			take: 'a',
			when: { animation: ['quick-change-shadow', 'quick-change-scramble'] },
			example: 'quick-change',
		},
		// His shadow hops at 33% and ducks at 66% of the 0.6 s change.
		{
			control: '.quick-change.shut',
			fx: 'styling-quick-change-rustle',
			take: 'a',
			when: { attribute: 'class', after: 220 },
			example: 'quick-change',
			check: { driver: 'curtain-quick-change', occurrences: 1 },
		},
		{
			control: '.quick-change .shadow',
			fx: 'curtain-quick-change',
			take: 'a',
			when: { animation: ['quick-change-shadow', 'quick-change-scramble'], at: 'end' },
			example: 'quick-change',
		},
		{ control: '.cantina', fx: 'styling-cantina-dimmer', take: 'a', volume: 0.5, when: { attribute: 'style' }, check: lightsOut },
		// The flash starts after a 0.5 s beat in the dark; reduced motion has no beat and no flash.
		{
			control: '.cantina[data-shot="true"]',
			fx: 'styling-cantina-shot',
			take: 'a',
			when: { attribute: 'data-shot', after: 520, afterReduced: 0 },
			check: lightsOut,
		},
		{ control: '.snow-globe .globe', fx: 'snow-globe-shake', take: 'e', when: { attribute: 'data-slosh' }, motionOnly: true, example: 'snow-globe' },
	],
} satisfies PageSounds;
