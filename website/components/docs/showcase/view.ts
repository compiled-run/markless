import { showcaseApps } from './apps.data.ts';
import type { ShowcaseApp } from './types.ts';
import { shotPlacement, sketchFile } from './sketch.ts';
import type { LogoMark as Mark, Mark as AnyMark } from '../ink-logos.ts';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** `2026-10-22` as `22 October 2026`. */
export function dayName(day: string): string {
	const [year, month, date] = day.split('-').map(Number);
	return `${date} ${months[month - 1]} ${year}`;
}

const marks: readonly (readonly [RegExp, Mark])[] = [
	[/docusaurus/i, 'docusaurus'],
	[/vitepress|vue/i, 'vue'],
	[/next\.js/i, 'nextjs'],
	[/react/i, 'react'],
];

/** The ink logo for what an app was built with, by the first framework its description names. */
export const markFor = (builtWith: string): Mark | null => marks.find(([pattern]) => pattern.test(builtWith))?.[1] ?? null;

/** A row's ink mark: a product or check mark drawn inline, or a page mark from the sprite. */
export type RowMark = { readonly logo: Mark; readonly sprite?: undefined } | { readonly logo?: undefined; readonly sprite: AnyMark };

/** One figure in a row, number first: `786 of 1026`, or a before and after pair. */
export type Stat = {
	readonly id: string;
	readonly mark: RowMark;
	readonly figure: string;
	/** Set for a before and after pair: `figure` is before, `to` is with Markless. */
	readonly to: string | null;
	readonly label: string;
	/** The day it was measured, in words. */
	readonly on: string;
};

/** The figures of one app in the order every app shows them: pages moved, checks passed, JavaScript at load. */
export function statsOf(app: ShowcaseApp, javascriptLabel: (page: string) => string): Stat[] {
	const stats: Stat[] = [];
	if (app.pages)
		stats.push({ id: 'pages', mark: { logo: 'migrate' }, figure: `${app.pages.moved} of ${app.pages.total}`, to: null, label: 'pages moved', on: dayName(app.pages.on) });
	app.checks.forEach((check, at) =>
		stats.push({ id: `check-${at}`, mark: { sprite: 'check-circle' }, figure: check.figure, to: null, label: check.label, on: dayName(check.on) }),
	);
	if (app.javascript)
		stats.push({
			id: 'javascript',
			mark: { logo: 'stopwatch' },
			figure: app.javascript.before,
			to: app.javascript.after,
			label: javascriptLabel(app.javascript.page),
			on: dayName(app.javascript.on),
		});
	return stats;
}

export type Card = {
	readonly slug: string;
	readonly name: string;
	readonly builtWith: string;
	readonly shot: string;
	readonly alt: string;
	/** The first figure of each kind, the card's short lines. */
	readonly stats: readonly Stat[];
	readonly preview: string | null;
	readonly mark: Mark | null;
	readonly sketch: string;
	readonly placement: ReturnType<typeof shotPlacement>;
};

export const cards: readonly Card[] = showcaseApps.map((app, at) => ({
	slug: app.slug,
	name: app.name,
	builtWith: app.builtWith,
	shot: app.shot,
	alt: `The ${app.name} port, served by Markless`,
	stats: statsOf({ ...app, checks: app.checks.slice(0, 1) }, () => 'JavaScript at load'),
	preview: app.links.preview,
	mark: markFor(app.builtWith),
	sketch: sketchFile(app.slug, 'card'),
	placement: shotPlacement(at, 'card'),
}));

export function findApp(slug: string): ShowcaseApp | undefined {
	return showcaseApps.find((app) => app.slug === slug);
}

export type PageLink = { readonly id: string; readonly mark: RowMark; readonly label: string; readonly href: string };

/** What the report page lists, each line already in words. */
export function appView(app: ShowcaseApp) {
	const at = showcaseApps.findIndex((one) => one.slug === app.slug);
	const links: PageLink[] = [{ id: 'port', mark: { sprite: 'braces' }, label: 'Source of the port', href: app.links.port }];
	if (app.links.original) links.push({ id: 'original', mark: { sprite: 'chain' }, label: `The original ${app.name}`, href: app.links.original });
	if (app.links.originalRepo) links.push({ id: 'repo', mark: { sprite: 'folder' }, label: `Source of the original ${app.name}`, href: app.links.originalRepo });
	links.push({ id: 'log', mark: { sprite: 'scroll' }, label: 'The migration log these figures come from', href: app.links.log });
	return {
		stats: statsOf(app, (page) => `JavaScript run while ${page} loads`),
		left: app.left ? { mark: { sprite: 'hourglass' } as RowMark, text: app.left.text, on: dayName(app.left.on) } : null,
		links,
		sketch: sketchFile(app.slug, 'hero'),
		placement: shotPlacement(at, 'hero'),
		phoneSketch: sketchFile(app.slug, 'hero-phone'),
		phonePlacement: shotPlacement(at, 'hero-phone'),
	};
}
