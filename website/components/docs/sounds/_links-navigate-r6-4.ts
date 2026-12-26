import type { PageSounds } from './types.ts';

// The tomb: stone grinding while a lid moves, a thud as it tips off, then a groan or coins; outside, his feet in the sand and the bandage tearing taut, or the sack of gold jangling.
export default {
	page: '/_links-navigate-r6-4',
	sounds: [
		{ control: '.tomb .sarcophagus', silent: true },
		{ control: '.tomb .sarcophagus', fx: 'links-navigate-r6-4-grind', take: 'a', when: { attribute: 'style', replaced: true }, loop: true, hold: { ms: 220, fade: 160 } },
		{ control: '.tomb .sarcophagus[data-found]', fx: 'links-navigate-r6-4-thud', take: 'a', when: { attribute: 'data-found', after: 120, afterReduced: 0 } },
		{ control: ".tomb .sarcophagus[data-found='mummy']", fx: 'links-navigate-r6-4-groan', take: 'a', when: { attribute: 'data-found', after: 450, afterReduced: 300 } },
		{ control: ".tomb .sarcophagus[data-found='gold']", fx: 'links-navigate-r6-4-gold', take: 'a', when: { attribute: 'data-found', after: 350, afterReduced: 300 } },
		{ control: ".tomb[data-way='run'] .explorer", fx: 'links-navigate-r6-4-steps', take: 'a', when: { animation: ['tomb-legs'] }, loop: true },
		{ control: '.tomb .mummy', fx: 'links-navigate-r6-4-snag', take: 'a', when: { animation: ['tomb-chase'], at: 'end' }, motionOnly: true },
		{ control: ".tomb[data-way='gold'] .explorer", fx: 'links-navigate-r6-4-jangle', take: 'a', when: { animation: ['tomb-wobble'] }, loop: true },
	],
} satisfies PageSounds;
