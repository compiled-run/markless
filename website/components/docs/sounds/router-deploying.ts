import type { PageSounds } from './types.ts';

export default {
	page: '/router/deploying',
	sounds: [
		// The charging counter: the plug pulled as the dock is lifted, and pushed home when it lands in a socket.
		{ control: '.deploy-charger .dock', fx: 'deploying-hosts-unplug', take: 'a' },
		{
			control: ".deploy-charger[data-how='drop']:not([data-plugs='rest'])",
			fx: 'deploying-hosts-plug',
			take: 'a',
			when: { attribute: 'data-plugs', after: 170, afterReduced: 0 },
		},
		{
			control: ".deploy-charger[data-how='fly']:not([data-plugs='rest'])",
			fx: 'deploying-hosts-plug',
			take: 'a',
			when: { attribute: 'data-plugs', after: 430, afterReduced: 0 },
			check: { press: ".deploy-charger .socket[aria-label='Plug into Vercel']" },
		},
		// The game store: footsteps to the library, each game box landing on the shelf, the sticker pressed on or peeled off, a dropped game pad.
		{
			control: ".deploy-store[data-walking='false'] .player[data-pose='none']",
			fx: 'deploying-ready-steps',
			take: 'a',
			motionOnly: true,
			check: { press: ".deploy-store .player[data-who='bo']" },
		},
		{
			control: ".deploy-store .shelf:not([data-count='0'])",
			fx: 'deploying-ready-case',
			take: 'a',
			when: { attribute: 'data-visit', after: 230, afterReduced: 0 },
		},
		{
			control: ".deploy-store .shelf:is([data-count='2'], [data-count='3'], [data-count='4'])",
			fx: 'deploying-ready-case',
			take: 'a',
			motionOnly: true,
			when: { attribute: 'data-visit', after: 340 },
		},
		{
			control: ".deploy-store .shelf:is([data-count='3'], [data-count='4'])",
			fx: 'deploying-ready-case',
			take: 'a',
			motionOnly: true,
			when: { attribute: 'data-visit', after: 450 },
		},
		{
			control: ".deploy-store .shelf[data-count='4']",
			fx: 'deploying-ready-case',
			take: 'a',
			motionOnly: true,
			when: { attribute: 'data-visit', after: 560 },
		},
		{
			control: ".deploy-store .sticker[data-on='library']",
			fx: 'deploying-ready-stick',
			take: 'a',
			when: { attribute: 'data-on', replaced: true, after: 120, afterReduced: 0 },
			check: { keys: { on: '.deploy-store .sticker', press: ['Enter'] } },
		},
		{
			control: ".deploy-store .sticker[data-on='sheet']",
			fx: 'deploying-ready-peel',
			take: 'a',
			when: { attribute: 'data-on', replaced: true },
		},
		{
			control: ".deploy-store[data-react='shock']",
			fx: 'deploying-ready-drop',
			take: 'a',
			when: { attribute: 'data-visit', after: 430, afterReduced: 0 },
		},
	],
} satisfies PageSounds;
