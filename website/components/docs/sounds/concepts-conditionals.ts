import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

// One Fight runs the whole round: three shots, her charge, the bolt and the hit.
const fight = { press: '.boss button' };
const door = { keys: { on: 'figure.room .door', press: ['Enter', 'Enter'] } };
const lever = { keys: { on: 'figure.mine .lever', press: ['Enter'] } };
// One pounce: the paw lands, the thorns come back, and you are struck.
const pounce = { press: '.battle button' };

export default {
	page: '/concepts/conditionals',
	sounds: [
		{ control: '.boss button', ui: THINGS.gamepadButton },
		{ control: '.boss[style$="--down:0"] .swordsman', fx: 'concepts-conditionals-boss-sword', take: 'b', when: { animation: ['shot'] }, check: fight },
		{ control: '.boss:is([style$="--down:0"], [style$="--down:1"]) .archer', fx: 'concepts-conditionals-boss-arrow', take: 'c', when: { animation: ['shot'] }, check: fight },
		{ control: '.boss .wizard', fx: 'concepts-conditionals-boss-magic', take: 'a', when: { animation: ['shot'] }, check: fight },
		{ control: '.boss[data-turn="raise"]', fx: 'concepts-conditionals-boss-charge', take: 'a', when: { attribute: 'data-turn' }, check: fight },
		{ control: '.boss[data-turn="cast"]', fx: 'concepts-conditionals-boss-bolt', take: 'a', when: { attribute: 'data-turn' }, check: fight },
		{ control: '.boss:is([data-turn="struck"], [data-turn="won"])', fx: 'concepts-conditionals-boss-boom', take: 'b', when: { attribute: 'data-turn' }, check: fight },
		{ control: '.boss[data-turn="flee"]', fx: 'concepts-conditionals-boss-flee', take: 'a', when: { attribute: 'data-turn' } },
		{ control: '.room .pot input', silent: true },
		{ control: '.room .scene[data-inside="yes"]', fx: 'concepts-conditionals-room-door-open', take: 'a', when: { attribute: 'data-inside' }, check: door },
		{ control: '.room .scene[data-inside="no"]', fx: 'concepts-conditionals-room-door-close', take: 'a', when: { attribute: 'data-inside' }, check: door },
		{ control: '.room .scene:not([data-smashed="0"])', fx: 'concepts-conditionals-room-pot', take: 'a', when: { attribute: 'data-smashed' } },
		{ control: '.mine .lever', fx: 'concepts-conditionals-mine-lever', take: 'a', when: { attribute: 'aria-checked' }, check: lever },
		{ control: '.mine .scene:not([data-touched="rest"]) .laid', fx: 'concepts-conditionals-mine-cart', take: 'a', when: { appears: true }, motionOnly: true, check: lever },
		{ control: '.battle button[data-kind]', ui: THINGS.gamepadButton },
		{ control: '.battle button', ui: THINGS.gamepadStart },
		{ control: '.battle .fire', fx: 'concepts-conditionals-battle-fireball', take: 'a', when: { animation: ['fly'] } },
		{ control: '.battle .fire', fx: 'concepts-conditionals-battle-fire-hit', take: 'a', when: { animation: ['burst'] } },
		{ control: '.battle .rain', fx: 'concepts-conditionals-battle-rain', take: 'a', when: { animation: ['burst'] } },
		{ control: '.battle .paw', fx: 'concepts-conditionals-battle-pounce', take: 'a', when: { animation: ['dash'] }, check: pounce },
		{ control: '.battle .paw', fx: 'concepts-conditionals-battle-paw-hit', take: 'a', when: { animation: ['burst'] }, check: pounce },
		// The thorns' animation sits on a hidden pseudo-element at rest, and Safari reports it starting when the page arrives.
		{ control: ".battle:is([data-turn='foe'], [data-turn='struck']) .you", fx: 'concepts-conditionals-battle-thorns', take: 'a', when: { animation: ['grow'], after: 375 }, check: pounce },
		{ control: ".battle:is([data-turn='foe'], [data-turn='struck']) .you", fx: 'concepts-conditionals-battle-dew', take: 'a', when: { animation: ['spray'] } },
		{ control: '.battle[data-turn="struck"]', fx: 'concepts-conditionals-battle-struck', take: 'a', when: { attribute: 'data-turn' }, check: pounce },
		{ control: '.battle:is([data-turn="won"], [data-turn="lost"])', fx: 'concepts-conditionals-battle-faint', take: 'a', when: { attribute: 'data-turn', after: 450 } },
	],
} satisfies PageSounds;
