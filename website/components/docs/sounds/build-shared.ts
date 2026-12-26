import { THINGS } from './things.ts';
import type { PageSound, PageSounds } from './types.ts';
import { DEBUG_PANEL } from './_shared-space-debug.ts';
import { FORGE } from './_shared-functions-1.ts';
import { STUBBED_TOES } from './_shared-widget2-1.ts';
import { SNAP_PHONE } from './_shared-apps2-3.ts';
import { BOOMBOX } from './_shared-pages4-1.ts';

// Each example's sounds, the same wherever it is shown; the round pages each play their own.
const fx = (name: string) => `build-shared-${name}`;

export const CABIN: PageSound[] = [
	{ control: '.cabin .call', ui: THINGS.liftButton },
	{ control: '.cabin[data-call^="14"]', fx: fx('far-cabin-chime'), take: 'a', when: { attribute: 'data-call' }, check: { press: '.cabin .call' } },
	{ control: '.cabin .reset', ui: THINGS.keypadKey },
];

export const STUDIO: PageSound[] = [
	{ control: '.studio button', fx: fx('far-studio-key'), take: 'a' },
	{ control: '.studio button', fx: fx('far-studio-key-off'), take: 'a', when: { release: true } },
];

export const SIGNAL_BOX: PageSound[] = [
	{ control: '.signal-box .lever', fx: fx('far-signal-lever'), take: 'a', when: { attribute: 'aria-pressed', after: 260, afterReduced: 0 }, check: { press: '.signal-box .lever' } },
	{ control: '.signal-box .plunger', ui: THINGS.metalTink },
	{ control: '.signal-box .bell[data-lit="true"]', fx: fx('far-signal-bell'), take: 'a', when: { attribute: 'data-lit' }, check: { press: '.signal-box .plunger' } },
];

export const FILM_SET: PageSound[] = [
	{ control: '.film-set .sticks:disabled', fx: fx('far-set-clap'), take: 'a', when: { attribute: 'disabled', after: 40, afterReduced: 0 }, check: { press: '.film-set .sticks' } },
	{ control: '.film-set .cut', ui: THINGS.keypadKey },
];

export const MIXUP: PageSound[] = [
	{ control: '.own-mixup button', ui: THINGS.mouseClick },
	{ control: '.own-mixup .not-mine', fx: fx('own-mixup-wrong'), take: 'a', when: { appears: true }, check: { press: '.own-mixup .leak .book' } },
];

export const PHONES: PageSound[] = [
	{ control: '.own-phones .again', ui: THINGS.mouseClick },
	// The pin plips each time it lands in a new place, so a drag across town ticks off the streets it crosses.
	{ control: '.own-phones .pickup', fx: fx('own-phones-pin'), take: 'a', when: { text: true }, check: { keys: { on: '.own-phones .map', press: ['ArrowUp'] } } },
];

export const LIBRARY: PageSound[] = [
	{ control: '.own-library .door', fx: fx('own-library-door'), take: 'a' },
	{ control: '.own-library :is(.borrow, .again)', ui: THINGS.mouseClick },
];

export const PETS: PageSound[] = [{ control: '.own-pets .again', ui: THINGS.mouseClick }];

export const ZONES: PageSound[] = [
	{ control: '.planner input[type="range"]', ui: 'hi75-knob', volume: 0.3, steps: true },
	{ control: '.planner .kai .hand', fx: fx('sum-zones-tick'), take: 'a', when: { attribute: 'style', replaced: true }, check: { keys: { on: '.planner input[type="range"]', press: ['ArrowRight'] } } },
];

export const CAR: PageSound[] = [
	{ control: '.ev .eco', ui: THINGS.keypadKey },
	{ control: '.ev .app button', ui: THINGS.paperTap },
	{ control: '.ev .app button:disabled', fx: fx('sum-car-charge'), take: 'a', when: { attribute: 'disabled' }, check: { press: '.ev .app button' } },
];

export const METER: PageSound[] = [
	{ control: '.meter:not([data-coins="0"])', fx: fx('sum-meter-coin'), take: 'a', when: { attribute: 'data-coins', after: 200, afterReduced: 0 }, check: { press: '.meter .coin' } },
];

export const DIVE: PageSound[] = [
	{ control: '.dive .deflate', fx: fx('sum-dive-bubbles'), take: 'a' },
	{ control: '.dive .inflate', ui: THINGS.keypadKey },
];

// Each deck, machine and lane loops on its own element, so two of them running are two sounds.
export const DECKS: PageSound[] = [
	{ control: '.booth .start', ui: THINGS.arcadeButton },
	{ control: '.booth .record[data-spinning="true"]', fx: fx('twice-deck-needle'), take: 'a', when: { attribute: 'data-spinning' }, check: { press: '.booth .start' } },
	{ control: '.booth .record[data-spinning="true"]', fx: fx('twice-deck-crackle'), take: 'a', volume: 0.6, when: { attribute: 'data-spinning', after: 500 }, loop: true, fadeOut: 300 },
];

export const CAROUSELS: PageSound[] = [
	{ control: '.shop .arrows button', ui: THINGS.mouseClick },
	{ control: '.shop .photo', fx: fx('twice-photo-slide'), take: 'a', when: { attribute: 'data-shown', replaced: true }, check: { press: '.shop .arrows button' } },
];

export const LAUNDROMAT: PageSound[] = [
	{ control: '.laundromat .dial', fx: fx('twice-washer-dial'), take: 'a' },
	{ control: '.laundromat .start', ui: THINGS.gamepadButton },
	{ control: '.laundromat .drum[data-spinning="true"]', fx: fx('twice-washer-fill'), take: 'a', when: { attribute: 'data-spinning' }, loop: true, fadeOut: 400 },
];

export const ALLEY: PageSound[] = [
	{ control: '.alley .ball', silent: true },
	{ control: '.alley .pins:not([style="--down:0"])', fx: fx('twice-lanes-strike'), take: 'a', when: { attribute: 'style', replaced: true } },
	{ control: '.alley .score button', ui: THINGS.mouseClick },
];

// The skeleton's walk: real wood, soil, stone, a wardrobe and bats; only the address bar's Reload is a button.
export const BONES: PageSound[] = [
	{ control: '.bones .url button', ui: THINGS.paperTap },
	{ control: '.bones :is(.back, .next)', fx: fx('bones-sign'), take: 'a', when: { press: true } },
	{ control: '.bones [data-place="graveyard"] .hiding:not(:disabled)', fx: fx('bones-dig'), take: 'a', when: { press: true } },
	{ control: '.bones [data-place="crypt"] .hiding:not(:disabled)', fx: fx('bones-coffin'), take: 'a', when: { press: true } },
	{ control: '.bones [data-place="belfry"] .hiding:not(:disabled)', fx: fx('bones-wardrobe'), take: 'a', when: { press: true } },
	{ control: '.bones [data-place="belfry"] .place[data-open]', fx: fx('bones-bats'), take: 'a', when: { attribute: 'data-open', after: 450 }, motionOnly: true },
	{ control: '.bones .skeleton i:not(.skull)', fx: fx('bones-rattle'), take: 'a', when: { appears: true, after: 250 } },
	{ control: '.bones .cheer', fx: fx('bones-all'), take: 'a', when: { appears: true, after: 550 } },
];

// The museum heist: real recordings of what each thing does; only the address bar's Reload and the card's Try again are buttons.
export const HEIST: PageSound[] = [
	{ control: '.heist .url button', ui: THINGS.paperTap },
	{ control: '.heist .caught button', ui: THINGS.gamepadStart },
	{ control: '.heist .guard[data-mode="asleep"]', fx: 'shared-r4a-heist-snore', take: 'a', volume: 0.5, when: { touch: '.heist .hall' }, loop: true, hold: { ms: 8000, fade: 2000 } },
	{ control: '.heist .hall[data-alarm]', fx: fx('heist-wake'), take: 'a', when: { attribute: 'data-alarm' } },
	{ control: '.heist .guard[data-mode="chase"]', fx: fx('heist-plod'), take: 'a', volume: 0.6, when: { animation: ['heist-plod'] }, loop: true, fadeOut: 200 },
	{ control: '.heist .guard[data-mode="swing"]', fx: 'build-elements-pinata-swing', take: 'c', when: { attribute: 'data-mode' } },
	{ control: '.heist .caught', fx: 'shared-god-hands-knock', take: 'a', volume: 0.7, when: { appears: true } },
	{ control: '.heist .sack i[data-item="painting"]', fx: fx('heist-lift-painting'), take: 'a', when: { appears: true } },
	{ control: '.heist .sack i[data-item="gem"]', fx: fx('heist-lift-gem'), take: 'a', when: { appears: true } },
	{ control: '.heist .sack i[data-item="egg"]', fx: fx('heist-lift-egg'), take: 'a', when: { appears: true } },
	{ control: '.heist .burglar .sack', fx: 'concepts-state-tiles-bag', take: 'a', when: { attribute: 'data-count', replaced: true, after: 120 } },
];

// Two plain web buttons, one in each app.
export const TWO_APPS: PageSound[] = [{ control: '.host :is(.shop, .chat) button', ui: THINGS.webButton }];

// The camp: a pop as an islander is plucked up, a whistle up for a throw and down for a drop, a splash and paddling, a thud and stars, a boing for a hop; crickets and the fire at night, an owl for the ghost, a rooster at sunrise.
const isle = (name: string) => `shared-god-${name}`;

export const CAMP: PageSound[] = [
	{ control: '.night-isle .body', fx: isle('hands-grab'), take: 'a' },
	{ control: '.night-isle .islander[data-mode="fly"][data-arc="up"]', fx: isle('hands-up'), take: 'a', when: { attribute: 'data-mode' }, check: { driver: 'camp-throw' } },
	{ control: '.night-isle .islander[data-mode="swim"]', fx: isle('hands-splash'), take: 'a', when: { attribute: 'data-mode' }, check: { driver: 'camp-throw' } },
	{ control: '.night-isle .islander[data-mode="swim"]', fx: isle('hands-paddle'), take: 'a', when: { attribute: 'data-mode' }, loop: true, volume: 0.7, fadeOut: 400, check: { driver: 'camp-throw' } },
	{ control: '.night-isle .islander[data-mode="fly"][data-arc="down"]', fx: isle('hands-down'), take: 'a', when: { attribute: 'data-mode' }, check: { driver: 'camp-drop' } },
	{ control: '.night-isle .islander[data-mode="dizzy"]', fx: isle('isle-thud'), take: 'a', when: { attribute: 'data-mode' }, check: { driver: 'camp-drop' } },
	{ control: '.night-isle .islander[data-pose="dizzy"]', fx: isle('hands-stars'), take: 'a', when: { attribute: 'data-pose', after: 120 }, check: { driver: 'camp-drop' } },
	{ control: '.night-isle .islander[data-mode="hop"]', fx: isle('hands-boing'), take: 'a', volume: 0.45, when: { attribute: 'data-mode' }, check: { keys: { on: '.night-isle .body', press: ['Enter'] } } },
	{ control: '.night-isle .sun', silent: true },
	{ control: '.night-isle[data-night="true"]', fx: 'concepts-events-weather-night', take: 'a', when: { attribute: 'data-night' }, loop: true, volume: 0.6, fadeOut: 900, check: { keys: { on: '.night-isle .sun', press: ['Enter'] } } },
	{ control: '.night-isle .fire[data-lit="true"]', fx: isle('night-crackle'), take: 'a', when: { attribute: 'data-lit' }, loop: true, volume: 0.8, fadeOut: 500, check: { keys: { on: '.night-isle .sun', press: ['Enter'] } } },
	{ control: '.night-isle:not([data-night])',fx: isle('night-rooster'), take: 'a', when: { attribute: 'data-night', replaced: true, after: 600, afterReduced: 0 }, check: { driver: 'camp-dawn' } },
	{ control: '.night-isle .fire', fx: 'campfire-add-log', take: 'd' },
	{ control: '.night-isle .ghost', fx: isle('night-owl'), take: 'a', when: { appears: true, after: 350, afterReduced: 0 }, check: { press: '.night-isle .fire' } },
	{ control: '.night-isle .sea button', fx: isle('isle-swell'), take: 'a' },
];

export default {
	page: '/build/shared',
	sounds: [...CAMP, ...DEBUG_PANEL, ...FORGE, ...HEIST, ...TWO_APPS, ...STUBBED_TOES, ...SNAP_PHONE, ...BOOMBOX],
} satisfies PageSounds;
