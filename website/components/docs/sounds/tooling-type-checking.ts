import type { PageSounds } from './types.ts';

// The weapon shop: each ware lands on the wooden counter or goes back on the wall in its own material, coins pour onto the counter once they start landing, and the empty purse rattles when it is not enough.
export default {
	page: '/tooling/type-checking',
	sounds: [
		{ control: '.anatomy .scene[data-fixed]', fx: 'tooling-editor-type', take: 'a', when: { attribute: 'data-fixed' } },
		{ control: '.anatomy .scene .squig-1', fx: 'tooling-editor-click', take: 'a', when: { attribute: 'class' } },
		{ control: '.weapon-shop button', silent: true },
		{ control: ".weapon-shop .sword:is([data-at='counter'], [data-at='wall'])", fx: 'tooling-type-checking-shop-sword', take: 'a', when: { attribute: 'data-at', replaced: true } },
		{ control: ".weapon-shop .shield:is([data-at='counter'], [data-at='wall'])", fx: 'tooling-type-checking-shop-shield', take: 'a', when: { attribute: 'data-at', replaced: true } },
		{ control: ".weapon-shop .potion:is([data-at='counter'], [data-at='wall'])", fx: 'tooling-type-checking-shop-potion', take: 'a', when: { attribute: 'data-at', replaced: true } },
		{ control: ".weapon-shop[data-heap='big']", fx: 'tooling-type-checking-shop-pour', take: 'a', when: { attribute: 'data-heap', after: 400, afterReduced: 0 } },
		{ control: ".weapon-shop[data-said='Thank you!'][data-heap='small']", fx: 'tooling-type-checking-shop-coins', take: 'a', when: { attribute: 'data-said', after: 400, afterReduced: 50 } },
		{ control: ".weapon-shop[data-said='Not enough!']", fx: 'tooling-type-checking-shop-rattle', take: 'a', when: { attribute: 'data-said' } },
	],
} satisfies PageSounds;
