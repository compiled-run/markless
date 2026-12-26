import type { PageSounds } from './types.ts';

// The boombox: the tune loops on the routed frame's own stage, which outlives every page, so carrying the boombox to the next page never restarts it; it starts where the counter reads.
export const BOOMBOX: PageSounds['sounds'] = [
		{
			control: '.code-routed',
			fx: 'spages4-boombox-tune',
			take: 'a',
			when: { touch: '.spages4 .play', after: 60 },
			while: '.spages4[data-playing="true"]',
			loop: true,
			startAt: '.spages4 .counter',
			fadeOut: 60,
			check: { keys: { on: '.spages4 .play', press: ['Enter'] } },
		},
		{ control: '.spages4 .play[aria-pressed="false"]', fx: 'spages4-boombox-play', take: 'a', check: { press: '.spages4 .play' } },
		{ control: '.spages4 .stop', fx: 'spages4-boombox-stop', take: 'a', check: { press: '.spages4 .stop' } },
		{ control: '.spages4 :is(.signpost,.handle:enabled)', fx: 'spages4-boombox-lift', take: 'a', check: { press: '.spages4 .signpost' } },
		{
			control: ':has(>.spages4:not([data-place="street"]))',
			fx: 'spages4-boombox-set-down',
			take: 'a',
			when: { appears: true, after: 430, afterReduced: 0 },
		},
		{
			control: '.spages4[data-place="party"][data-playing="true"][style*="--pose:3"]',
			fx: 'shared-god-cheer',
			take: 'a',
			when: { attribute: 'style' },
		},
];

export default {
	page: '/_shared-pages4-1',
	sounds: BOOMBOX,
} satisfies PageSounds;
