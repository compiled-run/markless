import type { PageSounds } from './types.ts';

// The caddie drawn cleaner: the same sounds and timings as the picked caddie (draw, swish, each club's strike, the ball dropping by the pin).
const course = '.links-caddie-clean-1 .course';
const press = (id: string) => ({ press: `.links-caddie-clean-1 .club[data-id="${id}"]` });
const STRIKE = 576;
const LANDS = STRIKE + 990;

export default {
	page: '/_links-caddie-clean-1',
	sounds: [
		{ control: '.links-caddie-clean-1 .club', silent: true },
		{ control: `${course}[data-phase='wait']:is([data-beat='grip'], [data-beat='swap'])`, fx: 'links-early-r6-6-draw', take: 'a', when: { attribute: 'data-phase' }, check: press('iron') },
		{ control: `${course}[data-phase='swing']`, fx: 'links-early-r6-6-swing', take: 'a', when: { attribute: 'data-phase', after: 440 }, motionOnly: true, check: press('driver') },
		...['driver', 'iron', 'putter', 'chicken'].map((id) => ({
			control: `${course}[data-phase='swing'][data-shot='${id}']`,
			fx: `links-early-r6-6-${id}`,
			take: 'a',
			when: { attribute: 'data-phase', after: STRIKE, afterReduced: 0 },
			check: press(id),
		})),
		{ control: `${course}[data-phase='swing']:not([data-shot='putter'])`, fx: 'links-early-r6-6-land', take: 'a', when: { attribute: 'data-phase', after: LANDS, afterReduced: 1680 } },
	],
} satisfies PageSounds;
