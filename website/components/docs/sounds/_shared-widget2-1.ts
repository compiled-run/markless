import type { PageSounds } from './types.ts';

// The stubbed-toes calendar: a toe thudding into furniture on each press of a day.
export const STUBBED_TOES: PageSounds['sounds'] = [
		{ control: '.swidget2 .day button', fx: 'swidget2-toes-stub', take: ['a', 'b'], check: { press: '.swidget2 .day button' } },
];

export default {
	page: '/_shared-widget2-1',
	sounds: STUBBED_TOES,
} satisfies PageSounds;
