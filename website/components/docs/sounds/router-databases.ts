import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/router/databases',
	sounds: [
		{ control: '.guide-slices button', ui: THINGS.webButton },
		{
			control: '.guide-slices > div:first-child i[data-eaten="yes"]',
			fx: 'reading-tsui-steps-2-chew',
			take: 'a',
			when: { attribute: 'data-eaten' },
			check: { press: '.guide-slices button' },
		},
		{
			control: '.guide-slices[data-shared="no"] > div:last-child i[data-eaten="yes"]',
			fx: 'reading-tsui-steps-2-chew',
			take: 'a',
			when: { attribute: 'data-eaten' },
		},
	],
} satisfies PageSounds;
