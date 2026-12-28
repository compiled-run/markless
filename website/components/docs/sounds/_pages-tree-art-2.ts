import type { PageSounds } from './types.ts';

// The man on the branch, ink on the paper: the hand saw rasping at the slash, the wood snapping as the piece tips off, the piece thudding into the grass (a light knock for the tip; a heavy one with the man on it, and his "ow" as he is bumped off), the watering can pouring, new leaves rustling as each part grows back, a push off the ground as he jumps up and a knock as he lands back on his part.
const yard = '.tree-yard-2';

export default {
	page: '/_pages-tree-art-2',
	sounds: [
		{ control: `${yard} .cut`, silent: true },
		{ control: `${yard} .can`, silent: true },
		{ control: `${yard} .saw`, fx: 'pages-slice-6-saw', take: 'a', when: { animation: ['tree2-stroke'], at: 'start', after: 40 }, motionOnly: true },
		{ control: `${yard} .limb:not([data-saw='0'])`, fx: 'build-shared-fox-branch', take: 'a', when: { animation: ['tree2-beat'], at: 'end' } },
		{ control: `${yard} .part:nth-of-type(2) ~ .chunk`, fx: 'datam-tree-land', take: 'a', volume: 0.75, when: { animation: ['tree2-fall'], at: 'start', after: 830 }, motionOnly: true },
		{ control: `${yard} .part:only-of-type + .chunk`, fx: 'pages-slice-6-land', take: 'a', when: { animation: ['tree2-fall'], at: 'start', after: 830 }, motionOnly: true },
		{ control: `${yard} .part:only-of-type + .chunk`, fx: 'pages-chop-1-ouch', take: 'a', when: { animation: ['tree2-ride'], at: 'start', after: 840 }, motionOnly: true },
		{ control: `${yard} .can`, fx: 'shared-god-jar-pour', take: 'a', when: { animation: ['tree2-pour'], at: 'start', after: 300 }, motionOnly: true },
		{ control: `${yard} .part`, fx: 'start-new-app-sprout-grow', take: 'a', when: { animation: ['tree2-grow'], at: 'start' }, motionOnly: true },
		{ control: `${yard} .part`, fx: 'contributing-improve-the-docs-run-jump', take: 'a', when: { animation: ['tree2-climb'], at: 'start' }, motionOnly: true },
		{ control: `${yard} .part`, fx: 'datam-tree-land', take: 'a', volume: 0.6, when: { animation: ['tree2-climb'], at: 'end' }, motionOnly: true },
	],
} satisfies PageSounds;
