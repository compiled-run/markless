import type { PageSounds } from './types.ts';

export default {
	page: '/_elements-gone2-1',
	sounds: [
		{ control: '.wish-hands .grip', silent: true },
		// The halves are put in on the very frame the stick comes apart; with no stick there is nothing to put in, so bending again is silent.
		{ control: '.wish-hands .halves', fx: 'build-elements-wish-hands-snap', take: 'a', when: { appears: true }, check: { keys: { on: '.wish-hands .grip', press: ['Enter'] } } },
		{ control: '.wish-hands[data-wished="yes"]', fx: 'build-elements-wish-hands-frog', take: 'a', when: { attribute: 'data-wished' }, check: { keys: { on: '.wish-hands .grip', press: ['Enter'] } } },
	],
} satisfies PageSounds;
