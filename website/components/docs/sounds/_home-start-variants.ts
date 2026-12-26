import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export const receiptSounds = [
	{ control: '.order .stamp', ui: THINGS.paperTap, volume: 0.42 },
	{ control: '.order .stub', silent: true },
	{
		control: '.order',
		fx: 'home-receipt-cut',
		take: 'a',
		volume: 0.8,
		when: { attribute: 'data-torn' },
		check: { press: '.order .stub' },
	},
	{
		control: '.order .stub[data-copied="no"]',
		fx: 'home-receipt-feed',
		take: 'a',
		volume: 0.7,
		motionOnly: true,
		when: { attribute: 'data-copied', replaced: true, after: 100 },
		check: { press: '.order .stub' },
	},
] satisfies PageSounds['sounds'];

export default {
	page: '/_home-start-variants',
	sounds: receiptSounds,
} satisfies PageSounds;
