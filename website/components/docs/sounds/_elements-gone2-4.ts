import type { PageSounds } from './types.ts';

export default {
	page: '/_elements-gone2-4',
	sounds: [
		// The stick's fibres give under the press while it is whole; a press once it lies broken is silent.
		{ control: '.wish-desk button.snap', fx: 'build-elements-wish-desk-bend', take: 'a', unless: '.wish-desk .wished', check: { press: '.wish-desk button.snap' } },
		// The halves replace the whole stick on the frame it breaks; reaching for them again adds nothing, so it stays silent.
		{ control: '.wish-desk .wished', fx: 'build-elements-wish-desk-snap', take: 'a', when: { appears: true }, check: { press: '.wish-desk button.snap' } },
		// The phone lights and starts to shake 260 ms after the break.
		{
			control: '.wish-desk .wished',
			fx: 'build-elements-wish-desk-buzz',
			take: 'a',
			when: { appears: true, after: 260, afterReduced: 0 },
			check: { press: '.wish-desk button.snap' },
		},
	],
} satisfies PageSounds;
