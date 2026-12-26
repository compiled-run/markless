import type { PageSounds } from './types.ts';

export default {
	page: '/_reading-5',
	sounds: [
		{ control: '.train[aria-pressed="false"]', fx: 'router-pages-district-rail-clack', take: 'a' },
		{ control: '.train[aria-pressed="true"]', fx: 'router-pages-district-rail-404', take: 'a' },
		{ control: '.train-steps:not([style="--step:3"])', fx: 'router-pages-district-rail-clack', take: 'a' },
		{ control: '.train-steps[style="--step:3"]', fx: 'router-pages-district-rail-404', take: 'a' },
	],
} satisfies PageSounds;
