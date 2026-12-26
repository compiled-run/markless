import type { PageSounds } from './types.ts';

export default {
	page: '/_reading-variants',
	sounds: [
		{ control: '.catch[aria-pressed="false"]', fx: 'reel-cast', take: 'a' },
		{ control: '.catch[aria-pressed="false"]', fx: 'concepts-state-fishing-bite', take: 'a', when: { press: true, after: 335, afterReduced: 0 } },
		{ control: '.catch[aria-pressed="true"]', fx: 'reel-cast', take: 'c' },
		{ control: '.catch-steps:is([style="--step:0"],[style="--step:1"])', fx: 'reel-cast', take: 'a' },
		{ control: '.catch-steps[style="--step:2"]', fx: 'concepts-state-fishing-bite', take: 'a' },
		{ control: '.catch-steps[style="--step:3"]', fx: 'reel-cast', take: 'b' },
	],
} satisfies PageSounds;
