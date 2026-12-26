import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

export default {
	page: '/tooling/testing',
	sounds: [
		{ control: '.runner-toy .go button', ui: THINGS.startKey },
		{ control: '.runner-toy .rendered', ui: THINGS.webButton },
		{ control: '.runner-toy button.line.handler', silent: true },
		{ control: '.runner-toy button.line.handler', fx: 'tooling-editor-type', take: 'a', when: { attribute: 'class' } },
		{ control: '.runner-toy .stage.pressing', fx: 'tooling-testing-runner-click', take: 'a', when: { attribute: 'class' } },
		{ control: '.runner-toy .row.pass', fx: 'tooling-testing-runner-pass', take: 'a', when: { attribute: 'class' } },
		{ control: '.runner-toy .row.fail', fx: 'error', take: 'f', when: { attribute: 'class' } },
		// The coin block: the jumper pushes off, his fist knocks the block and the coin rings out, a bonk on the empty block, the landing, then the test's stamp.
		{ control: '.coin-level button', fx: 'build-shared-jump-push', take: 'a', motionOnly: true },
		{ control: '.coin-level button .coin', fx: 'links-inplace2-pipe-bump', take: 'a', when: { appears: true, after: 130, afterReduced: 0 } },
		{ control: '.coin-level .jumper[data-pose="bonk"]', fx: 'plane-bonk', take: 'b', when: { appears: true, after: 140, afterReduced: 0 } },
		{ control: '.coin-level .jumper[data-pose="hit"]', fx: 'build-shared-jump-land', take: 'a', when: { appears: true, after: 510 }, motionOnly: true },
		{ control: '.coin-level .jumper[data-pose="bonk"]', fx: 'build-shared-jump-land', take: 'a', when: { appears: true, after: 560 }, motionOnly: true },
		{ control: '.coin-level .stamp[data-verdict="pass"]', fx: 'stamp-done', take: 'a', when: { appears: true, after: 200, afterReduced: 0 } },
		{ control: '.coin-level .stamp[data-verdict="fail"]', fx: 'stamp-nak', take: 'a', when: { appears: true, after: 200, afterReduced: 0 } },
		// The robot player: its chest button, the arm's servo, the fingertip on the TV's glass, then a buzzer or a beep.
		{ control: '.robot-player .power', ui: THINGS.arcadeButton },
		{ control: '.robot-player .tv button', ui: THINGS.webButton },
		{
			control: '.robot-player .arm',
			fx: 'testing2-arm-servo',
			take: 'a',
			when: { animation: ['robot-player-reach', 'robot-player-back'], at: 'start' },
			motionOnly: true,
			check: { press: '.robot-player .power', occurrences: 2 },
		},
		{
			control: '.robot-player .arm',
			fx: 'testing2-arm-tap',
			take: 'a',
			when: { animation: ['robot-player-reach'], at: 'end' },
			check: { press: '.robot-player .power' },
		},
		{ control: '.robot-player[data-phase="fail"]', fx: 'testing2-arm-buzz', take: 'a', when: { attribute: 'data-phase' }, check: { press: '.robot-player .power' } },
		{ control: '.robot-player[data-phase="pass"]', fx: 'testing2-arm-beep', take: 'a', when: { attribute: 'data-phase' } },
	],
} satisfies PageSounds;
