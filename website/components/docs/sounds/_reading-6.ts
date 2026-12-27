import type { PageSounds } from './types.ts';

export default {
	page: '/_reading-6',
	sounds: [
		{ control: '.photo[aria-pressed="false"]', fx: 'shared-snap-shutter', take: 'a' },
		{ control: '.photo[aria-pressed="false"]', fx: 'build-shared-ghost-boo', take: 'a', when: { press: true, after: 335, afterReduced: 0 } },
		{ control: '.photo[aria-pressed="true"]', fx: 'build-shared-twice-photo-slide', take: 'a' },
		{ control: '.photo-steps:is([style="--step:0"],[style="--step:1"])', fx: 'linksm-time-tick', take: 'a' },
		{ control: '.photo-steps[style="--step:2"]', fx: 'build-shared-ghost-boo', take: 'a' },
		{ control: '.photo-steps[style="--step:3"]', fx: 'build-shared-twice-photo-slide', take: 'a' },
	],
} satisfies PageSounds;
