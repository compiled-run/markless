import { THINGS } from './things.ts';
import type { PageSounds } from './types.ts';

// A move rewrites the piece's transform and its 420 ms ease-out slide reads as landed about 220 ms in.
// Scratch card: the coin rasps while the foil's cut path grows; each prize lands 630 ms into its 1400 ms slide, when the hand lets go.
const play = { keys: { on: 'figure.anatomy .stage', press: ['Enter'] } };

export default {
	page: '/how-it-works/resuming',
	sounds: [
		{ control: '.rampost .heart', ui: THINGS.toggleOn, undo: { when: '.on', sound: THINGS.toggleOff } },
		{ control: '.anatomy .piece[data-held="yes"]', fx: 'how-it-works-resuming-chess-lift', take: 'a', when: { attribute: 'data-held' } },
		{ control: '.anatomy .piece[data-gone="no"][data-held="no"]', fx: 'how-it-works-resuming-chess-place', take: 'a', when: { attribute: 'style', after: 220, afterReduced: 0 }, check: play },
		{ control: '.anatomy .piece[data-gone="yes"]', fx: 'how-it-works-resuming-chess-capture', take: 'a', when: { attribute: 'data-gone', after: 220, afterReduced: 0 }, check: play },
		{ control: '.scratchie .panel button', silent: true },
		{ control: '.scratchie .cuts', fx: 'how-it-works-resuming-scratch-rub', take: 'a', when: { attribute: 'd', every: true }, loop: true, hold: { ms: 160, fade: 90 } },
		{ control: '.scratchie .prize.sock', fx: 'how-it-works-resuming-scratch-sock', take: 'a', when: { appears: true, after: 630, afterReduced: 0 } },
		{ control: '.scratchie .prize.cherry', fx: 'how-it-works-resuming-scratch-coins', take: 'a', when: { appears: true, after: 630, afterReduced: 0 } },
		{ control: '.scratchie .prize:is(.bell,.horseshoe,.clover)', fx: 'how-it-works-resuming-scratch-notes', take: 'a', when: { appears: true, after: 630, afterReduced: 0 } },
		{ control: '.scratchie .prize.seven', fx: 'how-it-works-resuming-scratch-bag', take: 'a', when: { appears: true, after: 630, afterReduced: 0 } },
	],
} satisfies PageSounds;
