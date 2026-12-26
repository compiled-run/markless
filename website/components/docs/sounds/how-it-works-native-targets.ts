import type { PageSounds } from './types.ts';

// The chat on three screens: a finger on glass for every tap, and the test's pen tick as both phones are checked again.
// The pulled-apart phone: its layers fan out like cards and shove back together; the tab itself is silent.
export default {
	page: '/how-it-works/native-targets',
	sounds: [
		{ control: '.same-chat .screen button', fx: 'how-it-works-native-targets-phone-tap', take: 'a' },
		{ control: '.same-chat .chrome .back', fx: 'how-it-works-native-targets-phone-tap', take: 'a' },
		{
			control: ".same-chat:not([data-beat='rest'])",
			fx: 'native2-same-tick',
			take: 'a',
			when: { attribute: 'data-beat', after: 520, afterReduced: 0 },
			check: { press: ".same-chat .device[data-target='ios'] .row" },
		},
		{ control: '.view-layers .start', fx: 'how-it-works-native-targets-phone-tap', take: 'a' },
		{ control: '.view-layers .tab', silent: true },
		{
			control: ".view-layers[data-open='yes']",
			fx: 'how-it-works-native-targets-layers-apart',
			take: 'a',
			when: { attribute: 'data-open' },
			check: { keys: { on: '.view-layers .tab', press: ['End'] } },
		},
		{
			control: ".view-layers[data-open='no']",
			fx: 'how-it-works-native-targets-layers-together',
			take: 'a',
			when: { attribute: 'data-open' },
			check: { keys: { on: '.view-layers .tab', press: ['End', 'Home'] } },
		},
	],
} satisfies PageSounds;
