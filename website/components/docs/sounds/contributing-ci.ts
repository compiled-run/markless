import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

const course = (move: string, world = '') => (world ? `.ci-course[data-step^="${world} ${move} "]` : `.ci-course[data-step*=" ${move} "]`);

export default {
	page: '/contributing/ci',
	sounds: [
		{ control: '.toy .scene:not([data-press=""])', fx: 'contributing-ci-checks-click', take: 'a', when: { attribute: 'data-press' } },
		{ control: '.ci-course .key:is(.left, .right)', ui: THINGS.dpad },
		{ control: '.ci-course .key.jump', ui: THINGS.gamepadButton },
		{ control: '.ci-course .key.restart', ui: THINGS.gamepadStart },
		{ control: course('walk', 'home'), fx: 'contributing-ci-course-step', take: 'a', when: { attribute: 'data-step' }, check: { keys: { on: '.ci-course', press: ['ArrowRight'] } } },
		{ control: course('walk', 'cloud'), fx: 'contributing-ci-course-step-cloud', take: 'a', when: { attribute: 'data-step' } },
		{ control: course('hop'), fx: 'contributing-ci-course-land', take: 'a', when: { attribute: 'data-step', after: 250, afterReduced: 0 } },
		{ control: course('land'), fx: 'contributing-ci-course-land', take: 'a', when: { attribute: 'data-step', after: 620, afterReduced: 0 } },
		{ control: course('bump'), fx: 'contributing-ci-course-bump', take: 'a', when: { attribute: 'data-step', after: 60, afterReduced: 0 }, check: { keys: { on: '.ci-course', press: ['ArrowLeft', 'ArrowLeft'] } } },
		{ control: course('stomp'), fx: 'contributing-ci-course-stomp', take: 'a', when: { attribute: 'data-step', after: 160, afterReduced: 0 } },
		{ control: course('hurt'), fx: 'contributing-ci-course-hurt', take: 'a', when: { attribute: 'data-step' } },
		{ control: '.ci-course .stamp[data-on="yes"]', fx: 'contributing-ci-course-stamp', take: 'a', when: { attribute: 'data-on', after: 200, afterReduced: 0 } },
		{ control: '.ci-course .mark[data-mark="1"]', fx: 'contributing-ci-course-tick', take: 'a', when: { attribute: 'data-mark' } },
		{ control: course('launch'), fx: 'contributing-ci-course-launch', take: 'a', when: { attribute: 'data-step' } },
		{ control: '.ci-course .world.cloud[data-gate="open"]', fx: 'contributing-ci-course-gate', take: 'a', when: { attribute: 'data-gate' } },
		{ control: '.ci-course .merged[data-on="yes"]', fx: 'contributing-ci-course-cheer', take: 'a', when: { attribute: 'data-on', after: 200, afterReduced: 0 } },
	],
} satisfies PageSounds;
