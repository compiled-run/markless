import type { PageSounds } from './types.ts';

// From the start tilt of 4, down to level and back: three step knocks, the board landing flat, and a step back.
const level = { keys: { on: 'figure.spirit .board', press: ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Escape'] } };
// The tilt label picks the variation, built low to high, so the knocks rise as the board rises.
const byTilt = { selector: '.tilt', map: { '1.5°': 1, '3°': 1, '4.5°': 2, '6°': 2, '7.5°': 3, '9°': 3 } };
const fourLogs = { keys: { on: '.camp button', press: ['Enter', 'Enter', 'Enter', 'Enter'] } };

export default {
	page: '/concepts/computed',
	sounds: [
		{ control: '.spirit .turn:not([style="--tilt:0deg"])', fx: 'concepts-computed-level-creak', take: 'c', volume: 0.8, variationFrom: byTilt, when: { attribute: 'style' }, check: { ...level, occurrences: 4 }, example: 'level' },
		{ control: '.spirit .turn[style="--tilt:0deg"]', fx: 'concepts-computed-level-knock', take: 'c', when: { attribute: 'style' }, check: level, example: 'level' },
		{ control: '.catscale:not([style="--kg:0"])', fx: 'concepts-computed-catscale-weight', take: 'a', when: { attribute: 'style' }, check: { press: '.catscale button' } },
		{ control: '.catscale[style="--kg:0"]', fx: 'concepts-computed-catscale-takeoff', take: 'a', when: { attribute: 'style' }, check: { press: '.catscale button:nth-of-type(3)' } },
		{
			control: '.camp:not([style="--heat:0"])',
			fx: 'campfire-add-log',
			take: 'b',
			when: { attribute: 'style' },
			example: 'campfire',
			check: { ...fourLogs, occurrences: 4 },
		},
		{
			control: '.camp[style="--heat:0"]',
			fx: 'campfire-put-out',
			take: 'a',
			when: { attribute: 'style' },
			example: 'campfire',
		},
		{ control: '.camp[data-marshmallow="burnt"]', fx: 'concepts-computed-campfire-ignite', take: 'a', when: { attribute: 'data-marshmallow' }, check: fourLogs },
		{ control: '.striker-hold button', silent: true },
		{ control: '.striker-hold .puck', fx: 'concepts-computed-striker-slam', take: 'a', when: { attribute: 'data-odd', after: 115, afterReduced: 0 }, check: { keys: { on: '.striker-hold button', press: ['Space'] } } },
		{
			control: '.striker-hold .puck[style="--at:100"]',
			fx: 'concepts-computed-striker-bell',
			take: 'a',
			when: { attribute: 'data-odd', after: 750, afterReduced: 0 },
		},
	],
} satisfies PageSounds;
