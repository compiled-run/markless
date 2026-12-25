import { THINGS } from './things.ts';
import type { PageSound, PageSounds } from './types.ts';

// The radio sounds while the reader works it and then rests; a change only sounds once the knob has turned since load or since the fuse, so a reload stays quiet until the radio is touched.
const STATIONS = { '89.1': 'talk', '94.2': 'jazz', '98.6': 'mango', '101.3': 'oldies', '105.8': 'country' } as const;
const fx = (name: string) => `build-storage-radio-${name}`;
const knob = '.car-radio .knob';
const tuned = '.car-radio[data-tuned="true"]';
const dial = (mhz: string) => `.knob[aria-valuenow="${mhz}"]`;
const off = (mhz: string, tenths: number) => (Math.round(Number(mhz) * 10 + tenths) / 10).toFixed(1);
const steps = (tenths: number) => Object.keys(STATIONS).flatMap((mhz) => [dial(off(mhz, -tenths)), dial(off(mhz, tenths))]).join(', ');

const SIGNAL = { hold: { ms: 2500, fade: 900 }, fadeOut: 100, loop: true } as const;
const PROGRAMME = { hold: { ms: 5200, fade: 1800 }, fadeOut: 100, loop: true } as const;
const STATIC = { fx: fx('static'), take: 'a', ...SIGNAL } as const;

// The static's level by how far the dial is from the nearest station, in tenths of a megahertz.
const hiss: readonly [string, number][] = [
	[`.car-radio:has(${steps(0)})`, 0.05],
	[`.car-radio:has(${steps(1)})`, 0.35],
	[`.car-radio:has(${steps(2)})`, 0.7],
	[`.car-radio:not(:has(${[steps(0), steps(1), steps(2)].join(', ')}))`, 1],
];

/** The car radio's sounds, the same wherever the example is shown. */
export const CAR_RADIO: PageSound[] = [
	{ control: knob, fx: fx('detent'), take: 'b', volume: 0.2, when: { attribute: 'aria-valuenow', replaced: true }, while: tuned },
	...hiss.flatMap(([control, volume]): PageSound[] => [
		{ ...STATIC, control, volume, when: { attribute: 'style' }, while: tuned },
		{ ...STATIC, control, volume, when: { touch: knob } },
	]),
	...Object.entries(STATIONS).flatMap(([mhz, name]): PageSound[] => {
		const near = (tenths: number) => `.car-radio :is(${dial(off(mhz, -tenths))}, ${dial(off(mhz, tenths))})`;
		const take = 'a';
		const edge = { fx: fx(`${name}-edge`), take, ...SIGNAL };
		const programme = { fx: fx(name), take, ...PROGRAMME, control: `.car-radio ${dial(mhz)}` };
		return [
			{ ...edge, control: near(1), when: { attribute: 'aria-valuenow' }, while: tuned },
			{ ...edge, control: near(1), when: { touch: knob } },
			{ ...edge, control: near(2), volume: 0.4, when: { attribute: 'aria-valuenow' }, while: tuned },
			{ ...edge, control: near(2), volume: 0.4, when: { touch: knob } },
			// A station locks in once the dial rests on it, so sweeping past one neither plays nor fetches it.
			{ ...programme, when: { attribute: 'aria-valuenow', after: 150 }, while: tuned },
			{ ...programme, when: { touch: knob } },
		];
	}),
	{ control: '.car-radio .fuse', fx: fx('fuse-pull'), take: 'a', volume: 0.8 },
	{ control: '.car-radio .fuse', fx: fx('fuse-cut'), take: 'a', volume: 0.8, when: { release: true } },
];

// The slow page goes dark like a room's light switched off, once each time the time crosses the red mark, by drag, key or Play; the slider clicks past its steps only while the reader holds it.
const SLOW: PageSound[] = [
	{ control: '.flash-slow .hit-play', ui: THINGS.cueButton },
	{ control: '.flash-slow .hit-switch', ui: THINGS.themeOn, undo: { when: '[aria-checked="false"]', sound: THINGS.themeOff } },
	{ control: '.flash-slow .hit-time', fx: 'build-storage-flash-notch', take: 'a', volume: 0.35, when: { attribute: 'aria-valuenow', replaced: true }, while: '.flash-slow .hit-time:focus', check: { keys: { on: '.flash-slow .hit-time', press: ['ArrowRight'] } } },
	{ control: '.flash-slow .usual[data-phase="late"]', fx: 'build-storage-flash-lights-off', take: 'a', when: { attribute: 'data-phase', replaced: true }, unless: '.flash-slow .readout[data-saved="day"]', check: { keys: { on: '.flash-slow .hit-time', press: ['End'] } } },
];

// Where the apples land is random, so no plain press or key brings these moments about for the press-sounds box.
export default {
	page: '/build/storage',
	sounds: [
		{ control: '.memory-card .pad button', ui: THINGS.dpad, volume: 0.7, keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd'] },
		{ control: '.memory-card .a', ui: THINGS.gamepadButton },
		// The score goes back to 0 when a game starts.
		{ control: '.memory-card:not([data-score="0"])', fx: 'build-storage-snake-eat', take: 'a', when: { attribute: 'data-score' } },
		{ control: '.memory-card .banner', fx: 'build-storage-snake-over', take: 'a', when: { appears: true }, textIs: 'Game over' },
		// The ACCESS light's class flips each time the best is written to the card.
		{ control: '.memory-card .access', fx: 'build-storage-snake-save', take: 'a', when: { attribute: 'class', replaced: true } },
		...CAR_RADIO,
		...SLOW,
		{ control: '.pondside .links a', ui: THINGS.mouseClick },
		{ control: '.pondside button', ui: THINGS.webButton },
	],
} satisfies PageSounds;
