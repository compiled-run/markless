import type { PageSounds } from './types.ts';

// The day keys carry their own Button Sound in the figure's markup. The freighter's engine burns for each flight, and each planet sounds like what it was sent as its crate lands. The dealer's cups slide when he shuffles; he gasps when you find the ball and chuckles when you don't.
export default {
	page: '/how-it-works/payload',
	sounds: [
		{ control: '.delivery .flame', fx: 'payload-ships-burn', take: 'a', when: { animation: ['freighter-burn-a', 'freighter-burn-b'], at: 'start' } },
		{ control: ".freighter [data-ice='0']", fx: 'payload-ships-ice', take: 'a', when: { attribute: 'data-ice', after: 700, afterReduced: 0 } },
		{ control: ".freighter [data-ducks='0']", fx: 'payload-ships-ducks', take: 'a', when: { attribute: 'data-ducks', after: 700, afterReduced: 0 } },
		{ control: ".freighter [data-donuts='0']", fx: 'payload-ships-chomp', take: 'a', when: { attribute: 'data-donuts', after: 700, afterReduced: 0 } },
		{ control: '.street .said', silent: true },
		{ control: ".street .cup[data-at='left']", fx: 'payload-secret-shells-slide', take: 'a', when: { animation: ['street-shuffle'], at: 'start' } },
		{ control: ".street .cup[data-picked='true'][data-ball='true']", fx: 'payload-secret-shells-gasp', take: 'a', when: { attribute: 'data-picked', after: 450, afterReduced: 0 } },
		{ control: ".street .cup[data-picked='true']:not([data-ball])", fx: 'payload-secret-shells-chuckle', take: 'a', when: { attribute: 'data-picked', after: 500, afterReduced: 0 } },
	],
} satisfies PageSounds;
