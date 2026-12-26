import { THINGS } from './things.ts';
import { receiptSounds } from './_home-start-variants.ts';
import { cactusExpress } from './_home-flight-variants.ts';
import type { PageSounds } from './types.ts';

const cup = '.anatomy .scene[data-empty]:not([data-beat="rest"])';
const shot = '.anatomy .scene[data-empty="no"]:not([data-beat="rest"])';
const clean = '.anatomy .scene[data-phase="clean"]';

export const nameSounds = [
	// The eraser scrubs four spots, 200 ms each, starting at these times.
	{ control: clean, fx: 'home-name-rub', take: 'a', when: { attribute: 'data-phase', after: 650, afterReduced: 0 } },
	{ control: clean, fx: 'home-name-rub', take: 'a', motionOnly: true, when: { attribute: 'data-phase', after: 1100 } },
	{ control: clean, fx: 'home-name-rub', take: 'a', motionOnly: true, when: { attribute: 'data-phase', after: 1500 } },
	{ control: clean, fx: 'home-name-rub', take: 'a', motionOnly: true, when: { attribute: 'data-phase', after: 1900 } },
	{ control: '.anatomy .scene[data-phase="marks"]', fx: 'home-name-stick', take: 'a', when: { attribute: 'data-phase', replaced: true } },
	{ control: `${clean} .peel`, fx: 'home-name-peel', take: 'a', when: { animation: ['peel'], at: 'start' } },
] satisfies PageSounds['sounds'];

export const poolSounds = [
	{ control: '[data-build-figure="pool"] .shot', silent: true },
	{ control: '[data-build-figure="pool"] .reset', ui: THINGS.paperTap },
	{
		control: '[data-build-figure="pool"][data-held="drawing"]',
		fx: 'home-pool-draw',
		take: 'a',
		volume: 0.62,
		loop: true,
		fadeOut: 32,
		when: { attribute: 'data-held' },
	},
	{
		control: '[data-build-figure="pool"][data-phase="rolling"]',
		fx: 'home-pool-strike',
		take: 'a',
		volume: 0.58,
		when: { attribute: 'data-phase', after: 78 },
	},
	{
		control: '[data-build-figure="pool"]:not([data-dropped="0"])',
		fx: 'home-pool-pocket',
		example: 'pool',
		take: 'a',
		when: { attribute: 'data-dropped' },
	},
	{
		control: '[data-build-figure="pool"]:not([data-contact="0"])',
		fx: 'home-pool-contact',
		take: 'a',
		when: { attribute: 'data-contact' },
	},
	{
		control: '[data-build-figure="pool"]:not([data-bank="0"])',
		fx: 'idea2-arrive-knock',
		take: 'a',
		volume: 0.35,
		when: { attribute: 'data-bank' },
	},
] satisfies PageSounds['sounds'];

export const eggSounds = [
	{ control: '.skillet', silent: true },
	{ control: '.skillet[aria-pressed="true"]', fx: 'links-inplace2-egg-crack', take: 'a', when: { attribute: 'aria-pressed', after: 90, afterReduced: 0 } },
	{ control: '.skillet[aria-pressed="false"]', fx: 'pages-slice-1-plate', take: 'a', when: { attribute: 'aria-pressed', after: 350, afterReduced: 0 }, volume: .6 },
] satisfies PageSounds['sounds'];

export default {
	page: '/',
	sounds: [
		{ control: cup, fx: 'home-intro-tap', take: 'a', when: { attribute: 'data-beat' }, example: 'cup', check: { press: '.anatomy .stage[aria-label="Add a shot"]' } },
		{ control: shot, fx: 'home-intro-tick', take: 'a', when: { attribute: 'data-beat', after: 80, afterReduced: 0 }, example: 'cup', check: { press: '.anatomy .stage[aria-label="Add a shot"]' } },
		{ control: `${shot}:has(.crossed[data-mark="new"])`, fx: 'home-intro-strike', take: 'a', motionOnly: true, when: { attribute: 'data-beat', after: 620 }, example: 'cup', check: { press: '.anatomy .stage[aria-label="Add a shot"]' } },
		{ control: shot, fx: 'home-intro-wash', take: 'a', motionOnly: true, when: { attribute: 'data-beat', after: 1000 }, example: 'cup', check: { press: '.anatomy .stage[aria-label="Add a shot"]' } },

		...cactusExpress('coffee'),

		...eggSounds,
		{ control: '.step[data-step-source][data-done=""]', fx: 'start-try-tick', take: 'a', when: { attribute: 'data-done' } },

		...poolSounds,
		...nameSounds,
		...receiptSounds,
	],
} satisfies PageSounds;
