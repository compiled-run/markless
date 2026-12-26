import type { PageSounds } from './types.ts';

export default {
	page: '/_elements-gone2-3',
	sounds: [
		// The stick's fibres give under the press while it is whole; a press once it lies broken is silent.
		{ control: '.wish-packet button.snap', fx: 'build-elements-wish-packet-bend', take: 'a', unless: '.wish-packet .wished', check: { press: '.wish-packet button.snap' } },
		// The halves replace the whole stick on the frame it breaks; a press on the halves adds nothing, so it stays silent.
		{ control: '.wish-packet .wished', fx: 'build-elements-wish-packet-snap', take: 'a', when: { appears: true }, check: { press: '.wish-packet button.snap' } },
		{
			control: '.wish-packet .wished',
			fx: 'build-elements-wish-packet-star',
			take: 'a',
			when: { appears: true, after: 80, afterReduced: 0 },
			check: { press: '.wish-packet button.snap' },
		},
	],
} satisfies PageSounds;
