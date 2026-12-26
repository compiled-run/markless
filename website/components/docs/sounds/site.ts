import type { NavCard } from '../navbar/sections.ts';
import type { PageSound, PageSounds } from './types.ts';

/** Each navbar menu card's hover sound: what its drawing's moving part is made of. */
const MENU_CARDS = {
	start: 'site-menu-start-board',
	concepts: 'site-menu-concepts-strike',
	router: 'site-menu-router-pin',
	ui: 'site-menu-ui-switch',
	migrate: 'site-menu-migrate-page',
	apps: 'site-menu-apps-clipboard',
	repo: 'site-menu-repo-badge',
	how: 'site-menu-how-gears',
	native: 'site-menu-native-phone',
	contributing: 'site-menu-contributing-pencil',
} as const satisfies Record<NavCard['art'], string>;

const cards: PageSound[] = Object.entries(MENU_CARDS).map(([art, fx]) => ({
	control: `.site-navbar :is(.card, .menu-tile)[data-art="${art}"]`,
	fx,
	take: 'a',
	when: { hover: true },
}));

export default {
	page: '*',
	sounds: [
		{ control: '.site-navbar .nav-pill[ui-open]', fx: 'site-menu-open', take: 'd', when: { attribute: 'ui-open', owed: true } },
		{ control: '.site-navbar .nav-pill:not([ui-open])', fx: 'site-menu-close', take: 'd', when: { attribute: 'ui-open' } },
		...cards,
	],
} satisfies PageSounds;
