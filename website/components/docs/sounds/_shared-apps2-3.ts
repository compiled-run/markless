import type { PageSounds } from './types.ts';

// The shutter clacks as it is pressed, and not once the phone is full; a print lands on the album page as it settles; a thrown print knocks into the bin as it vanishes there; the phone clicks shut and open as on the pepper pair.
export const SNAP_PHONE: PageSounds['sounds'] = [
		{ control: '.cam .cam-shutter:disabled', silent: true },
		{ control: '.cam .cam-shutter:not(:disabled)', fx: 'shared-snap-shutter', take: 'a' },
		{ control: '.alb .alb-print', silent: true },
		{
			control: '.alb .alb-print',
			fx: 'shared-snap-land',
			take: 'a',
			when: { appears: true, after: 310, afterReduced: 0 },
			check: { press: '.cam .cam-shutter' },
		},
		{
			control: ".alb-print[data-thrown='true']",
			fx: 'shared-snap-bin',
			take: 'a',
			when: { leaves: true },
			check: { keys: { on: '.alb .alb-print', press: ['Delete'] } },
		},
		{ control: '.two-apps-fold .fold-slider input', silent: true },
		{
			control: ".two-apps-fold[data-fold='shut']",
			fx: 'shared-fold-shut',
			take: 'a',
			when: { attribute: 'data-fold' },
			check: { keys: { on: '.two-apps-fold .fold-slider input', press: ['Home', 'End'] } },
		},
		{
			control: ".two-apps-fold[data-fold='open']",
			fx: 'shared-fold-open',
			take: 'a',
			when: { attribute: 'data-fold' },
			check: { keys: { on: '.two-apps-fold .fold-slider input', press: ['Home', 'End'] } },
		},
];

export default {
	page: '/_shared-apps2-3',
	sounds: SNAP_PHONE,
} satisfies PageSounds;
