import type { PageSounds } from './types.ts';

// The dojo gate as a routed playground: the picked dojo's sleeve snap for each thrown hand, the rival's palm stopping the visitor sent back to /gate, a step onto a hall's floor, and one taiko hit once the headband has landed after a win.
const dojo = '.gate-dojo';

export default {
	page: '/_middleware-gate-playground',
	sounds: [
		{ control: `${dojo} :is(.hall, .card)`, silent: true },
		{ control: `${dojo}[data-phase='throw']`, fx: 'middleware-gate-r6-3-throw', take: 'a', when: { attribute: 'data-phase' }, check: { press: `${dojo} .card[data-hand="rock"]`, occurrences: 2 } },
		{ control: `${dojo}[data-phase='answer']`, fx: 'middleware-gate-r6-3-throw', take: 'a', when: { attribute: 'data-phase' } },
		{ control: `${dojo}[data-phase='turned']`, fx: 'middleware-gate-r6-3-block', take: 'a', when: { attribute: 'data-phase' }, check: { press: `${dojo} .hall[data-id="tea"]` } },
		{ control: `${dojo} .curtain`, fx: 'middleware-gate-r6-3-step', take: 'a', when: { animation: ['dojo-sway'], at: 'start' } },
		{ control: `${dojo}[data-phase='verdict'][data-result='win']`, fx: 'middleware-gate-r6-3-drum', take: 'a', when: { attribute: 'data-phase', after: 640, afterReduced: 0 } },
	],
} satisfies PageSounds;
