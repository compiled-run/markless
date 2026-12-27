import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/router/deploying/cloudflare',
	sounds: [
		{ control: '.guide-managers .manager', ui: THINGS.selector },
		{
			control: '.guide-steps .side button:not([data-end="yes"])',
			fx: 'start-new-app-create-sheet',
			take: 'a',
			check: { press: '.guide-steps .side button:not([data-end="yes"])' },
		},
		{ control: '.first-deploy .turn button', ui: THINGS.terminalKey },
		{
			control: '.first-deploy[data-sent="yes"]',
			fx: 'guide-pizza-toss',
			take: 'a',
			when: { attribute: 'data-sent' },
			motionOnly: true,
		},
		{
			control: '.first-deploy[data-live="yes"]',
			fx: 'guide-live-kalimba',
			take: 'a',
			when: { attribute: 'data-live', after: 120 },
		},
		{ control: '.order button', ui: THINGS.webButton },
		{
			control: '.order .topping:nth-of-type(2)[data-on="yes"]',
			fx: 'guide-order-topping',
			take: 'a',
			when: { attribute: 'data-on', after: 90, afterReduced: 0 },
		},
		{
			control: '.order .topping:nth-of-type(3)[data-on="yes"]',
			fx: 'guide-order-topping',
			take: 'b',
			when: { attribute: 'data-on', after: 90, afterReduced: 0 },
		},
		{
			control: '.order .topping:nth-of-type(4)[data-on="yes"]',
			fx: 'guide-order-topping',
			take: 'c',
			when: { attribute: 'data-on', after: 90, afterReduced: 0 },
		},
		{
			control: '.order[data-boxed="yes"]',
			fx: 'guide-pizza-box',
			take: 'a',
			when: { attribute: 'data-boxed', after: 120, afterReduced: 0 },
		},
		{
			control: '.order[data-boxed="no"]',
			fx: 'guide-pizza-box',
			take: 'b',
			when: { attribute: 'data-boxed', after: 60, afterReduced: 0 },
		},
		{ control: '.guide-chat button', ui: THINGS.webButton },
		{
			control: '.guide-chat > div:first-child .said',
			fx: 'whoosh-short',
			take: 'f',
			when: { appears: true },
		},
		{ control: '.saved button', ui: THINGS.webButton },
		{
			control: '.saved .photos i[data-under="0"]',
			fx: 'build-shared-twice-photo-slide',
			take: 'a',
			when: { attribute: 'data-under' },
		},
	],
} satisfies PageSounds;
