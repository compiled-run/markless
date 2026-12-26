import type { PageSounds } from './types.ts';

export default {
	page: '/_reading-3',
	sounds: [
		{ control: '.band[aria-pressed="false"]', fx: 'concepts-events-well-croak', take: 'a' },
		{ control: '.band[aria-pressed="false"]', fx: 'shared-towers-pond-croak', take: 'a', when: { press: true, after: 210, afterReduced: 0 } },
		{ control: '.band[aria-pressed="true"]', fx: 'shared-r4b-town-snore', take: 'a', volume: 0.6 },
		{ control: '.band-steps[style="--step:0"]', fx: 'concepts-events-well-croak', take: 'a' },
		{ control: '.band-steps[style="--step:1"]', fx: 'concepts-events-well-croak', take: 'b' },
		{ control: '.band-steps[style="--step:2"]', fx: 'shared-towers-pond-croak', take: 'a' },
		{ control: '.band-steps[style="--step:3"]', fx: 'shared-r4b-town-snore', take: 'a', volume: 0.6 },
	],
} satisfies PageSounds;
