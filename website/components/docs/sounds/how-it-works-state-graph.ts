import type { PageSounds } from './types.ts';

// The whole figure is one button; a like, a turn and a new song each restart the graph's pulse, named for the state that changed.
const figure = { keys: { on: 'figure.anatomy .stage', press: ['3', 'ArrowDown', 'l', 'v'] } };
const hold = { press: '.magic-mirror .card' };
const stage = { press: '.stack-up button.booster' };

export default {
	page: '/how-it-works/state-graph',
	sounds: [
		{ control: '.scene[data-wave] .piece[data-on]', fx: 'how-it-works-state-graph-piece-place', take: 'a', when: { attribute: 'data-on', after: 240, afterReduced: 0 }, check: figure },
		{ control: '.scene[data-wave^="playing"]', fx: 'how-it-works-state-graph-song', take: 'a', when: { attribute: 'data-wave' }, check: figure },
		{ control: '.scene[data-wave^="liked"]', fx: 'how-it-works-state-graph-like', take: 'a', when: { attribute: 'data-wave' }, check: figure },
		{ control: '.scene[data-wave^="volume"]', fx: 'how-it-works-state-graph-knob', take: 'a', when: { attribute: 'data-wave' }, check: figure },
		// The magic mirror: the card is set on the ledge, then each streamed word rings in the glass.
		{ control: '.magic-mirror .card', silent: true },
		{ control: ".magic-mirror .card[data-up='true']", fx: 'how-it-works-state-graph-mirror-card', take: 'a', when: { attribute: 'data-up', after: 560, afterReduced: 0 }, check: hold },
		{ control: '.magic-mirror .bubble', fx: 'how-it-works-state-graph-mirror-word', take: 'a', when: { text: true, every: true }, textMatches: ' ', check: { ...hold, occurrences: 5 } },
		// The rocket on the weighbridge: a stage lands on its side in the pile or is set down on the stack, and each weighing prints a ticket.
		{ control: '.stack-up button', silent: true },
		{ control: ".stack-up button[data-off='true']", fx: 'how-it-works-state-graph-rocket-off', take: 'a', when: { attribute: 'data-off', after: 430, afterReduced: 0 }, check: stage },
		{ control: '.stack-up button:not([data-off])', fx: 'how-it-works-state-graph-rocket-on', take: 'a', when: { attribute: 'data-off', after: 430, afterReduced: 0 }, check: { ...stage, occurrences: 0 } },
		{ control: '.stack-up .ticket b', fx: 'how-it-works-state-graph-rocket-ticket', take: 'a', when: { text: true }, check: stage },
	],
} satisfies PageSounds;
