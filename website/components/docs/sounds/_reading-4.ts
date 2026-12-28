import type { PageSounds } from './types.ts';

export default {
	page: '/_reading-4',
	sounds: [
		{ control: '.visitors[aria-pressed="false"]', fx: 'formm-ufo-beam', take: 'a' },
		{ control: '.visitors[aria-pressed="false"]', fx: 'formm-ufo-cow', take: 'a', when: { press: true, after: 300, afterReduced: 0 } },
		{ control: '.visitors[aria-pressed="true"]', fx: 'formm-ufo-thud', take: 'a' },
		{ control: '.visitors-steps[style="--step:0"]', fx: 'formm-ufo-beam', take: 'a' },
		{ control: '.visitors-steps[style="--step:1"]', fx: 'formm-ufo-cow', take: 'a' },
		{ control: '.visitors-steps[style="--step:2"]', fx: 'formm-ufo-beam', take: 'a' },
		{ control: '.visitors-steps[style="--step:3"]', fx: 'formm-ufo-thud', take: 'a' },
	],
} satisfies PageSounds;
