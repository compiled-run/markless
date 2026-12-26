import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

const floors = ['0', '1', '2', '3'];
// Opens the safe, shuts it again, then dials a wrong code that rattles the door.
const safeCode = { keys: { on: '.safe', press: ['1', '9', '4', 'Backspace', '5'] } };
const strongWind = Array.from({ length: 26 }, (_, at) => `.weather .view[style="--wind:${25 + at}"]`).join(', ');

export default {
	page: '/concepts/events',
	sounds: [
		{ control: '.lift button', ui: THINGS.liftButton },
		// The car's 1.8 s ride comes level with the floor at about 89%.
		...floors.map((floor) => ({
			control: `.lift[data-floor="${floor}"]`,
			fx: 'concepts-events-lift-arrive',
			take: 'a',
			when: { attribute: 'data-floor', after: 1600, afterReduced: 0 },
			check: { press: '.lift button', occurrences: floor === '3' ? 1 : 0 },
		})),
		...['odd', 'even'].map((beat) => ({
			control: `.keycard .scene[data-beat="${beat}"]`,
			fx: 'concepts-events-keycard-catch',
			take: 'a',
			when: { attribute: 'data-beat', after: 690, afterReduced: 0 },
		})),
		{ control: '.safe button', ui: THINGS.rubberKey, typed: '.safe' },
		// The right code and one Backspace: four digits shown, so four dial turns, the door opening and shutting again.
		{ control: '.safe div', fx: 'concepts-events-safe-dial', take: 'b', when: { attribute: 'style' }, check: { ...safeCode, occurrences: 6 } },
		{ control: '.safe .shut', fx: 'concepts-events-safe-rattle', take: 'a', when: { animate: true, duration: 350 }, check: safeCode },
		{ control: '.safe .open', fx: 'concepts-events-safe-open', take: 'a', when: { attribute: 'class' }, check: safeCode },
		{ control: '.safe .shut', fx: 'concepts-events-safe-shut', take: 'a', when: { attribute: 'class', after: 560, afterReduced: 0 }, check: safeCode },
		{ control: '.weather input[type="checkbox"]', ui: THINGS.toggleOn, undo: { when: ':checked', sound: THINGS.toggleOff } },
		{ control: '.weather input[type="radio"]', ui: THINGS.selector },
		{ control: '.weather input[type="range"]', ui: 'hi75-knob', volume: 0.4, steps: true },
		{ control: '.weather button', ui: THINGS.webButton },
		{ control: strongWind, fx: 'concepts-events-weather-wind', take: 'a', when: { attribute: 'style' }, loop: true, check: { keys: { on: '.weather input[type="range"]', press: ['End'] } } },
		{ control: '.weather .rain', fx: 'concepts-events-weather-rain', take: 'a', when: { appears: true }, loop: true, check: { press: '.weather input[type="checkbox"]' } },
		{ control: '.weather.night', fx: 'concepts-events-weather-night', take: 'a', when: { attribute: 'class' }, loop: true, check: { press: '.weather label:nth-of-type(4) input' } },
		{ control: '.anatomy.form .join', ui: THINGS.webButton },
		{
			control: '.anatomy.form .scene:not([data-spin="rest"])',
			fx: 'concepts-events-form-reload',
			take: 'a',
			when: { attribute: 'data-spin' },
		},
		{
			control: '.anatomy.form .scene:not([data-shake="rest"])',
			fx: 'concepts-events-form-refuse',
			take: 'a',
			when: { attribute: 'data-shake', after: 100, afterReduced: 0 },
		},
		{ control: '.toaster button', ui: THINGS.webButton },
		{ control: '.toaster.up', fx: 'toaster-pop', take: 'a', when: { attribute: 'class' }, example: 'toaster' },
		{ control: '.toaster:not(.up)', fx: 'concepts-events-toaster-lever', take: 'a', when: { attribute: 'class' } },
		{
			control: '.gift .lid[aria-expanded="true"]',
			fx: 'gift-lid',
			take: 'a',
			when: { attribute: 'aria-expanded' },
			example: 'gift',
		},
		{
			control: '.gift .lid[aria-expanded="false"]',
			fx: 'concepts-events-gift-shut',
			take: 'a',
			when: { attribute: 'aria-expanded', after: 180, afterReduced: 0 },
		},
		{ control: '.gift .duck', fx: 'concepts-events-gift-duck', take: 'a', when: { appears: true, after: 120, afterReduced: 0 }, check: { driver: 'gift-lid' } },
		{ control: '.gift .tag', fx: 'concepts-events-gift-tag', take: 'a', when: { release: true } },
		{ control: '.well .croak', fx: 'concepts-events-well-croak', take: 'a', when: { appears: true }, check: { keys: { on: '.well .frog', press: [] } } },
		{ control: '.perch .owl', silent: true },
		{ control: '.perch .eyes', fx: 'concepts-events-owl-wake', take: 'a', when: { appears: true }, check: { press: '.perch .owl' } },
		// A removed node has no ancestors to match, so this selector stands alone.
		{ control: 'i.eyes', fx: 'concepts-events-owl-sleep', take: 'a', when: { leaves: true } },
	],
} satisfies PageSounds;
