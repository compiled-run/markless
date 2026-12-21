import { showcaseApps } from './apps.data.ts';
import type { ShowcaseApp } from './types.ts';
import { shotPlacement, sketchFile } from './sketch.ts';
import type { LogoMark as Mark } from '../ink-logos.ts';

const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** `2026-10-22` as `22 October 2026`. */
export function dayName(day: string): string {
	const [year, month, date] = day.split('-').map(Number);
	return `${date} ${months[month - 1]} ${year}`;
}

/** `498 of 498 pages moved`, or `null` for a one-page app or when the log has no count. */
export function progressLine(app: ShowcaseApp): string | null {
	return app.pages ? `${app.pages.moved} of ${app.pages.total} pages moved` : null;
}

/** The deployment's host name, the text of a link to it. */
export const hostOf = (url: string) => new URL(url).host;

const marks: readonly (readonly [RegExp, Mark])[] = [
	[/docusaurus/i, 'docusaurus'],
	[/vitepress|vue/i, 'vue'],
	[/next\.js/i, 'nextjs'],
	[/react/i, 'react'],
];

/** The ink logo for what an app was built with, by the first framework its description names. */
export const markFor = (builtWith: string): Mark | null => marks.find(([pattern]) => pattern.test(builtWith))?.[1] ?? null;

export type Card = {
	readonly slug: string;
	readonly name: string;
	readonly builtWith: string;
	readonly shot: string;
	readonly alt: string;
	readonly progress: string | null;
	readonly check: string | null;
	/** `null` when the log has no like-for-like JavaScript pair. */
	readonly before: string | null;
	readonly after: string | null;
	readonly preview: string | null;
	readonly previewHost: string | null;
	readonly tone: string;
	readonly mark: Mark | null;
	readonly sketch: string;
	readonly placement: ReturnType<typeof shotPlacement>;
};

const tones = ['pink', 'yellow', 'purple', 'green'];

export const cards: readonly Card[] = showcaseApps.map((app, at) => ({
	slug: app.slug,
	name: app.name,
	builtWith: app.builtWith,
	shot: app.shot,
	alt: `The ${app.name} port, served by Markless`,
	progress: progressLine(app),
	check: app.checks[0]?.text ?? null,
	before: app.javascript?.before ?? null,
	after: app.javascript?.after ?? null,
	preview: app.links.preview,
	previewHost: app.links.preview ? hostOf(app.links.preview) : null,
	tone: tones[at % tones.length],
	mark: markFor(app.builtWith),
	sketch: sketchFile(app.slug),
	placement: shotPlacement(at),
}));

export function findApp(slug: string): ShowcaseApp | undefined {
	return showcaseApps.find((app) => app.slug === slug);
}

export type Fact = { readonly id: string; readonly text: string };
export type PageLink = { readonly id: string; readonly label: string; readonly href: string };

/** What the report page lists, each line already in words. */
export function appView(app: ShowcaseApp): {
	readonly facts: readonly Fact[];
	readonly links: readonly PageLink[];
	readonly left: string;
	readonly previewHost: string | null;
} {
	const facts: Fact[] = [];
	if (app.pages)
		facts.push({ id: 'pages', text: `${app.pages.moved} of ${app.pages.total} pages of the old site moved, counted on ${dayName(app.pages.on)}.` });
	app.checks.forEach((check, at) => facts.push({ id: `check-${at}`, text: `${check.text}, on ${dayName(check.on)}.` }));
	if (app.javascript)
		facts.push({
			id: 'javascript',
			text: `JavaScript run while ${app.javascript.page} loads: ${app.javascript.before} before, ${app.javascript.after} with Markless, measured on ${dayName(app.javascript.on)}.`,
		});
	const links: PageLink[] = [{ id: 'port', label: 'Source of the port', href: app.links.port }];
	if (app.links.original) links.push({ id: 'original', label: `The original ${app.name}`, href: app.links.original });
	if (app.links.originalRepo) links.push({ id: 'repo', label: `Source of the original ${app.name}`, href: app.links.originalRepo });
	links.push({ id: 'log', label: 'The migration log these figures come from', href: app.links.log });
	return {
		facts,
		links,
		left: `${app.left.text.replace(/\.$/, '')} (${dayName(app.left.on)}).`,
		previewHost: app.links.preview ? hostOf(app.links.preview) : null,
	};
}
