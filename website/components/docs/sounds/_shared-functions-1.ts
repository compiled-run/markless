import { THINGS } from './things.ts';
import type { PageSound, PageSounds } from './types.ts';

// Only Surprise me and Undo are buttons; a re-inked part sounds like its new material, and a new rarity tings like struck metal.
const inked = (texture: string) => `.armoury .sword [data-texture="${texture}"]`;
const press = (texture: string) => ({ press: `.armoury .swatch[data-texture="${texture}"] input` });

export const FORGE: PageSound[] = [
	{ control: '.armoury .actions button:first-child', ui: THINGS.shuffle },
	{ control: '.armoury .actions button:last-child', ui: THINGS.modifierKey },
	{ control: '.armoury input', silent: true },
	{ control: inked('bare'), fx: 'concepts-state-gauntlet-snap', take: 'd', when: { attribute: 'data-texture', replaced: true } },
	{ control: inked('crystal'), fx: 'gem-set', take: 'a', when: { attribute: 'data-texture' }, check: press('crystal') },
	{ control: inked('scales'), fx: 'gem-set', take: 'c', when: { attribute: 'data-texture' }, check: press('scales') },
	{ control: inked('braid'), fx: 'styling-quick-change-rustle', take: 'c', when: { attribute: 'data-texture' }, check: press('braid') },
	{ control: inked('grain'), fx: 'concepts-computed-level-knock', take: 'b', when: { attribute: 'data-texture' }, check: press('grain') },
	{ control: '.armoury .rarity', fx: 'concepts-state-gauntlet-snap', take: 'a', volume: 0.5, when: { text: true, after: 120 }, check: press('crystal') },
];

export default { page: '/_shared-functions-1', sounds: FORGE } satisfies PageSounds;
