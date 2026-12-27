import type { PageSounds } from './types.ts';

// The ball sits on the plunger only at this exact spot; anywhere else it is in play.
const resting = '[style="translate: 210px 277px;"]';

export default {
	page: '/build/elements',
	sounds: [
		// The piñata and the wave move on the click, so they sound on the release; the stick lands 77 ms in, and does not swing at all for reduced motion.
		{ control: '.party .girl', fx: 'build-elements-pinata-swing', take: 'b', when: { release: true }, motionOnly: true, example: 'pinata' },
		{ control: '.party:has(.pinata:not([style*="--hits:4"])) .girl', fx: 'build-elements-pinata-whack', take: 'a', when: { release: true, after: 77, afterReduced: 0 }, example: 'pinata' },
		{ control: '.party .sweets', fx: 'build-elements-pinata-burst', take: 'a', when: { appears: true }, example: 'pinata', check: { driver: 'pinata-break' } },
		{ control: '.party .sweets', fx: 'build-elements-pinata-sweets', take: 'a', when: { animation: ['party-burst'], at: 'end' }, example: 'pinata', check: { driver: 'pinata-break' } },

		{ control: '.table .flip', fx: 'flipper', take: 'a', keys: ['Shift'], example: 'pinball' },
		{ control: `.table:has(.ball[style]:not(${resting})) .plunger`, silent: true },
		{ control: '.table .plunger', fx: 'build-elements-pinball-pull', take: 'a', example: 'pinball' },
		{ control: `.table:not(:has(.ball${resting})) .plunger[style="--pull: 0;"]`, fx: 'build-elements-pinball-launch', take: 'a', when: { attribute: 'style' }, example: 'pinball' },
		{ control: '.table .glow', fx: 'build-elements-pinball-bumper', take: 'a', when: { attribute: 'style', every: true }, example: 'pinball' },
		// The score is written when the table first renders too; the ball has no style until play starts.
		{ control: '.table:has(.ball[style]) .score', fx: 'build-elements-pinball-score', take: 'a', volume: 0.6, when: { text: true }, example: 'pinball' },
		// A slingshot kick awards exactly +10, and two kicks in a row write the same text again.
		{ control: '.table .award', fx: 'build-elements-pinball-sling', take: 'a', when: { text: true, every: true }, textIs: '+10', example: 'pinball' },
		{ control: `.table:not(:has(.plunger:active)) .ball${resting}`, fx: 'build-elements-pinball-drain', take: 'a', when: { attribute: 'style', replaced: true }, example: 'pinball' },

		{ control: '.wish-hands .grip', silent: true },
		// The halves appear on the frame the stick comes apart; with no stick, bending again is silent.
		{ control: '.wish-hands .halves', fx: 'build-elements-wish-hands-snap', take: 'a', when: { appears: true }, check: { keys: { on: '.wish-hands .grip', press: ['Enter'] } } },
		{ control: '.wish-hands[data-wished="yes"]', fx: 'build-elements-wish-hands-frog', take: 'a', when: { attribute: 'data-wished' }, check: { keys: { on: '.wish-hands .grip', press: ['Enter'] } } },

		// A fader clicks as it passes each mark, and its bed loops while it is above zero.
		{ control: '.stream [data-level]', fx: 'build-elements-mixer-notch', take: 'a', volume: 0.7, when: { attribute: 'data-level', replaced: true }, check: { keys: { on: '.stream input:nth-of-type(2)', press: ['End'] } } },
		{ control: '.stream .rain:not([data-level="0"])', fx: 'build-elements-mixer-rain', take: 'a', when: { attribute: 'data-level' }, loop: true, check: { keys: { on: '.stream input:nth-of-type(1)', press: ['End'] } } },
		{ control: '.stream .cat:not([data-level="0"])', fx: 'build-elements-mixer-purr', take: 'a', when: { attribute: 'data-level' }, loop: true, check: { keys: { on: '.stream input:nth-of-type(2)', press: ['End'] } } },
		{ control: '.stream .record:not([data-level="0"])', fx: 'build-elements-mixer-vinyl', take: 'a', when: { attribute: 'data-level' }, loop: true, check: { keys: { on: '.stream input:nth-of-type(3)', press: ['End'] } } },

		{ control: '.stand .fan', fx: 'build-elements-wave-cheer', take: 'a', when: { release: true } },
	],
} satisfies PageSounds;
