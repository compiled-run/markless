import type { PageSounds } from './types.ts';

// The sneaker: a can's paint hisses out as it lands on the shoe; pressing the paint already on the shoe sprays nothing.
// The puppy barks, chews, plops and unrolls on the frame each misdeed shows; each new sticker dings as it lands.
export default {
	page: '/how-it-works',
	sounds: [
		{ control: '.kicklab .can', silent: true },
		{
			control: ".kicklab .sole:not([data-dye='white'])",
			fx: 'how-it-works-sneaker-spray',
			take: 'a',
			when: { attribute: 'data-dye' },
			check: { press: '.kicklab .can' },
		},
		{ control: '.hallpup .hall button', silent: true },
		{ control: ".hallpup .hall[data-trip='door']", fx: 'how-it-works-puppy-bark', take: 'a', when: { attribute: 'data-trip', after: 700 }, check: { press: '.hallpup .door' } },
		{ control: ".hallpup .hall[data-trip='slipper']", fx: 'how-it-works-puppy-chew', take: 'a', when: { attribute: 'data-trip', after: 620 } },
		{ control: ".hallpup .hall[data-trip='couch']", fx: 'how-it-works-puppy-plop', take: 'a', when: { attribute: 'data-trip', after: 620 } },
		{ control: ".hallpup .hall[data-trip='roll']", fx: 'how-it-works-puppy-unroll', take: 'a', when: { attribute: 'data-trip', after: 1350 } },
		{ control: '.hallpup .stickers li', fx: 'how-it-works-puppy-sticker', take: 'a', when: { appears: true } },
	],
} satisfies PageSounds;
