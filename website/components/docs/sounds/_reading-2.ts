import type { PageSounds } from './types.ts';

export default {
	page: '/_reading-2',
	sounds: [
		{ control: '.scoops[aria-pressed="false"]', fx: 'tooling-diagnostics-parlour-scoop', take: 'a' },
		{ control: '.scoops[aria-pressed="true"]', fx: 'payload-ships-chomp', take: 'a' },
		{ control: '.scoops-steps:not([style="--step:3"])', fx: 'tooling-diagnostics-parlour-plop', take: 'a' },
		{ control: '.scoops-steps[style="--step:3"]', fx: 'payload-ships-chomp', take: 'a' },
	],
} satisfies PageSounds;
