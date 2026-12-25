import type { PageSounds } from './types.ts';

// The solar system: the engine while you fly the ship, its legs touching down as the planet's page opens, the scanner pinging until the answer comes, its chirp when it does, and the penguins calling on the ringed planet.
export default {
	page: '/router/data',
	sounds: [
		{
			control: ".starhop[data-held='true']",
			fx: 'router-data-planets-thrust',
			take: 'a',
			when: { attribute: 'data-held' },
			loop: true,
			fadeOut: 120,
			check: { press: '.starhop .ship' },
		},
		{
			control: ".starhop:is([data-at='kettle'],[data-at='toadstool'],[data-at='hoop'],[data-at='lantern']) .scanning",
			fx: 'router-data-planets-touchdown',
			take: 'a',
			when: { animation: ['starhop-dots'], at: 'start' },
			check: { press: '.starhop .ship' },
		},
		{
			control: '.starhop .scanning',
			fx: 'router-data-planets-scan',
			take: 'a',
			when: { animation: ['starhop-dots'] },
			loop: true,
			check: { press: '.starhop .ship' },
		},
		{
			control: '.starhop .life',
			fx: 'router-data-planets-found',
			take: 'a',
			when: { animation: ['starhop-type'], at: 'start' },
			check: { press: '.starhop .ship' },
		},
		{
			control: ".starhop[data-at='hoop'] .window",
			fx: 'router-data-planets-penguins',
			take: 'a',
			when: { animation: ['starhop-pop'], at: 'start', after: 250 },
			motionOnly: true,
			check: { press: '.starhop .ship' },
		},
		// The cleaver: the heavy blade scraping round on its stand while you turn it, and each rune's own sound as it lights.
		{
			control: ".gravecleaver[data-held='true']",
			fx: 'router-data-cleaver-turn',
			take: 'a',
			when: { attribute: 'style' },
			loop: true,
			hold: { ms: 160, fade: 120 },
		},
		{ control: ".gravecleaver .rune[data-rune='ember']", fx: 'router-data-cleaver-ember', take: 'a', check: { press: ".gravecleaver .rune[data-rune='ember']" } },
		{ control: ".gravecleaver .rune[data-rune='frost']", fx: 'router-data-cleaver-frost', take: 'a', check: { press: ".gravecleaver .rune[data-rune='frost']" } },
		{ control: ".gravecleaver .rune[data-rune='storm']", fx: 'router-data-cleaver-storm', take: 'a', check: { press: ".gravecleaver .rune[data-rune='storm']" } },
	],
} satisfies PageSounds;
