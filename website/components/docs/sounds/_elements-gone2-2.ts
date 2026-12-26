import type { PageSounds } from './types.ts';

export default {
	page: '/_elements-gone2-2',
	sounds: [
		{ control: '.wish-counter .press', silent: true },
		// The press animates the stick only while it is there, so a press on an empty packet makes no crinkle.
		{ control: '.wish-counter .stick', fx: 'build-elements-wish-counter-crinkle', take: 'a', when: { animate: true }, check: { press: '.wish-counter .press' } },
		{ control: '.wish-counter .halves', fx: 'build-elements-wish-counter-snap', take: 'a', when: { appears: true }, check: { press: '.wish-counter .press' } },
		{ control: '.wish-counter[data-wished="yes"]', fx: 'build-elements-wish-counter-cat', take: 'a', when: { attribute: 'data-wished' }, check: { press: '.wish-counter .press' } },
	],
} satisfies PageSounds;
