// Builds the migrate page's showcase data from a markless-migrate checkout. Every figure carries the line it was read
// from; the build fails unless that line is in the log at the named commit, under the named dated heading, and holds
// every number the figure states.
import { execFileSync } from 'node:child_process';
import type { ShowcaseApp, ShowcaseFigure, ShowcaseSource } from '../components/docs/showcase/types.ts';

const repo = 'https://github.com/compiled-run/markless-migrate';

type Quoted = { readonly heading: string; readonly quote: string };
type Figure = Quoted & { readonly text: string };
type Link = { readonly url: string; readonly quote: string };

export type AppSource = {
	readonly slug: string;
	readonly name: string;
	readonly log: string;
	/** A commit of markless-migrate holding the log; the Excalidraw port is still on its own branch. */
	readonly commit: string;
	readonly portTree: string;
	readonly builtWith: { readonly text: string; readonly quote: string };
	readonly pages: (Quoted & { readonly moved: number; readonly total: number }) | null;
	readonly checks: readonly Figure[];
	readonly javascript: (Quoted & { readonly before: string; readonly after: string; readonly page: string }) | null;
	readonly left: Figure;
	/** Chosen by the owner or by the log; see the showcase report for why each one. */
	readonly preview: string | null;
	readonly original: Link | null;
	readonly originalRepo: Link | null;
	readonly licence: { readonly text: string; readonly quote: string } | null;
};

export const sources: readonly AppSource[] = [
	{
		slug: 'shadcn-ui',
		name: 'shadcn/ui',
		log: 'examples/shadcn-ui-LOG.md',
		commit: '6b5d5996',
		portTree: 'main/examples/shadcn-ui-markless',
		builtWith: { text: 'Next.js 16', quote: '# Migration log: ui.shadcn.com (Next.js 16 + React 19) to Markless' },
		pages: {
			moved: 498,
			total: 498,
			heading: '## Status (2026-10-21)',
			quote: 'serves all 498 HTML routes with Markless',
		},
		checks: [
			{
				text: '786 of 1026 URLs passed every check against the old site',
				heading: '## Check of the live preview (2026-10-22)',
				quote: '786 of 1026 routes green, 233 red, 7 not checked (timeouts)',
			},
		],
		javascript: null,
		left: {
			text: 'A newer check of all 1031 URLs had reached 530 of them when the log was last written, so the last complete result is older.',
			heading: '## Check of the live preview on Markless 0.9.0, after #39, #41, #42 (2026-10-23, in progress)',
			quote: 'At 09:25 on 2026-10-23 it had checked 530 of 1,031 routes',
		},
		preview: 'https://mm-shadcn-ui-preview.long-wildflower-ecf7.workers.dev',
		original: { url: 'https://ui.shadcn.com', quote: '# Migration log: ui.shadcn.com' },
		originalRepo: {
			url: 'https://github.com/shadcn-ui/ui',
			quote: '[shadcn-ui/ui](https://github.com/shadcn-ui/ui) (MIT)',
		},
		licence: { text: 'MIT', quote: '[shadcn-ui/ui](https://github.com/shadcn-ui/ui) (MIT)' },
	},
	{
		slug: 'excalidraw',
		name: 'Excalidraw',
		log: 'examples/excalidraw-LOG.md',
		commit: '85e029ef',
		portTree: 'port/excalidraw/examples/excalidraw-markless',
		builtWith: { text: 'React and Vite', quote: 'React 19.0.0, Vite 5.4.21' },
		pages: null,
		checks: [
			{
				text: '418 of 419 recorded uses of the editor ended the same as on the original',
				heading: '## 2026-12-06: #801 adopted; the not-ported list; the panel in Firefox and WebKit',
				quote: '418 of 419 journeys the same',
			},
		],
		javascript: {
			before: '560 kB',
			after: '239 kB',
			page: 'the drawing page',
			heading:
				'## 2026-12-03: the extra random draw found, text inside shapes, other languages, the panel\'s popovers and Fill row',
			quote: 'run at load 560 kB -> 239 kB',
		},
		left: {
			text: 'The last full check of the page still differs in how fast it loads and answers clicks; the fixes wait on a Markless release.',
			heading: '## 2026-12-12/13: excal-port-7, rounds 24 to 26: only the Markless rows left',
			quote: "'/' red on load and responsiveness only",
		},
		preview: null,
		original: { url: 'https://excalidraw.com/', quote: 'the original at https://excalidraw.com/' },
		originalRepo: {
			url: 'https://github.com/excalidraw/excalidraw',
			quote: '[excalidraw/excalidraw](https://github.com/excalidraw/excalidraw)',
		},
		licence: { text: 'MIT', quote: 'MIT (`excalidraw-markless/LICENSE-excalidraw`)' },
	},
	{
		slug: 'vite-dev',
		name: 'vite.dev',
		log: 'examples/VITE-DEV-LOG.md',
		commit: '9f73daaf',
		portTree: 'main/examples/vite-dev-markless',
		builtWith: { text: 'VitePress', quote: 'VitePress with the `@voidzero-dev/vitepress-theme`' },
		pages: {
			moved: 115,
			total: 115,
			heading: '## Every route, and the network contract of the old page (2026-10-18)',
			quote: 'Routes on the new app: 115 of 115.',
		},
		checks: [
			{
				text: '177 of 184 URLs passed every check against the old site',
				heading: '## Markless 0.8.0, and the follow-ups (2026-10-21)',
				quote: '**177 of 184 routes green**',
			},
			{
				text: 'A later check of 5 sample URLs had 1 passing',
				heading: '## Markless 0.9.0 (2026-10-22)',
				quote: '| Routes green | 1 of 5 (`/live`) | 1 of 5 (`/live`) |',
			},
			{
				text: '542 of 542 controls work as on the original, used side by side',
				heading: '## Markless with the navigation reland, and search on the first click (2026-10-23)',
				quote: '- Controls: 542 of 542 work as on the original.',
			},
		],
		javascript: {
			before: '210.1 kB',
			after: '71.7 kB',
			page: 'the home page',
			heading: '## Every route, and the network contract of the old page (2026-10-18)',
			quote: 'run at load 210.1 kB → 71.7 kB',
		},
		left: {
			text: "No page of vite.dev is switched to the port yet: switching is the owner's call.",
			heading: '## Markless 0.8.0, and the follow-ups (2026-10-21)',
			quote: "Routes switched: none (the run agent's `switch /live` was undone; switching is the owner's call).",
		},
		preview: 'https://vite-dev-markless.vercel.app',
		original: { url: 'https://vite.dev/', quote: 'The real Vite homepage (https://vite.dev/' },
		originalRepo: { url: 'https://github.com/vitejs/vite', quote: 'https://github.com/vitejs/vite' },
		licence: null,
	},
	{
		slug: 'docusaurus',
		name: 'Docusaurus',
		log: 'examples/docusaurus-markless-LOG.md',
		commit: '35a783ef',
		portTree: 'main/examples/docusaurus-markless',
		builtWith: { text: 'Docusaurus (React)', quote: "Docusaurus's React theme" },
		pages: {
			moved: 484,
			total: 484,
			heading: '## Every route (2026-10-18)',
			quote: "| Page routes in all (Docusaurus's own route list) | 484 | 484 |",
		},
		checks: [
			{
				text: '759 of 766 controls work as on the original, used side by side',
				heading: '## Every control used like a person would, side by side (2026-10-23)',
				quote: '| Controls that work as on the original | 779 of 792 | 759 of 766 |',
			},
			{
				text: 'The last check of every kind, on 3 sample URLs, had 0 passing',
				heading: '## Markless 0.9.0 (2026-10-22)',
				quote: '| Routes green | 0 of 3 | 0 of 3 |',
			},
		],
		javascript: {
			before: '564.5 kB',
			after: '196.2 kB',
			page: 'the home page',
			heading: '## Markless 0.5.0 (2026-10-17)',
			quote: '| 357.6 → 188.6 kB | 564.5 → 196.2 kB |',
		},
		left: {
			text: 'Every control works as on the original apart from one extra hidden attribute on the YouTube player.',
			heading: '## Every control used like a person would, side by side (2026-10-23)',
			quote: "every control works like the original, apart from the YouTube player's extra `aria-hidden`",
		},
		preview: 'https://mm-docusaurus-new.vercel.app',
		original: null,
		originalRepo: {
			url: 'https://github.com/facebook/docusaurus',
			quote: '[facebook/docusaurus](https://github.com/facebook/docusaurus)',
		},
		licence: {
			text: 'MIT, and CC BY 4.0 for the docs text',
			quote: 'MIT (`LICENSE-docusaurus`), docs content CC BY 4.0 (`LICENSE-docusaurus-docs`)',
		},
	},
];

const dateIn = (heading: string, what: string) => {
	const found = heading.match(/\d{4}-\d{2}-\d{2}/);
	if (!found) throw new Error(`showcase: ${what} heading ${JSON.stringify(heading)} names no day`);
	return found[0];
};

const numbersIn = (text: string) =>
	text
		.replace(/\d{4}-\d{2}-\d{2}/g, '')
		.replace(/(\d),(\d{3})/g, '$1$2')
		.match(/\d+(?:\.\d+)?/g) ?? [];

function readLog(root: string, app: AppSource): string {
	return execFileSync('git', ['-C', root, 'show', `${app.commit}:${app.log}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
}

function checker(app: AppSource, log: string) {
	const lines = log.split('\n');
	const lineOf = (quote: string, what: string) => {
		const at = lines.findIndex((line) => line.includes(quote));
		if (at < 0) throw new Error(`showcase: ${app.slug} ${what} quote ${JSON.stringify(quote)} is not in ${app.log} at ${app.commit}`);
		return at;
	};
	const source = (quoted: Quoted, stated: string, what: string): ShowcaseSource => {
		const at = lineOf(quoted.quote, what);
		const under = lines.slice(0, at).findLast((line) => line.startsWith('## '));
		if (under !== quoted.heading)
			throw new Error(`showcase: ${app.slug} ${what} quote sits under ${JSON.stringify(under)}, not ${JSON.stringify(quoted.heading)}`);
		const said = new Set(numbersIn(quoted.quote));
		const missing = numbersIn(stated).filter((number) => !said.has(number));
		if (missing.length)
			throw new Error(`showcase: ${app.slug} ${what} states ${missing.join(', ')}, which its quote does not`);
		return { file: app.log, commit: app.commit, heading: quoted.heading, quote: quoted.quote };
	};
	const stated = (quote: string, text: string, what: string) => {
		lineOf(quote, what);
		if (!quote.includes(text) && !quote.includes(new URL(text).host))
			throw new Error(`showcase: ${app.slug} ${what} ${text} is not in its quote`);
		return text;
	};
	return { source, lineOf, stated };
}

function buildApp(root: string, app: AppSource): ShowcaseApp {
	const log = readLog(root, app);
	const { source, lineOf, stated } = checker(app, log);
	const figure = (one: Figure, what: string): ShowcaseFigure => ({
		text: one.text,
		on: dateIn(one.heading, what),
		source: source(one, one.text, what),
	});
	lineOf(app.builtWith.quote, 'builtWith');
	if (app.licence) lineOf(app.licence.quote, 'licence');
	return {
		slug: app.slug,
		name: app.name,
		builtWith: app.builtWith.text,
		pages: app.pages
			? {
					moved: app.pages.moved,
					total: app.pages.total,
					on: dateIn(app.pages.heading, 'pages'),
					source: source(app.pages, `${app.pages.moved} ${app.pages.total}`, 'pages'),
				}
			: null,
		checks: app.checks.map((one, at) => figure(one, `check ${at + 1}`)),
		javascript: app.javascript
			? {
					before: app.javascript.before,
					after: app.javascript.after,
					page: app.javascript.page,
					on: dateIn(app.javascript.heading, 'javascript'),
					source: source(app.javascript, `${app.javascript.before} ${app.javascript.after}`, 'javascript'),
				}
			: null,
		left: figure(app.left, 'left'),
		links: {
			preview: app.preview,
			port: `${repo}/tree/${app.portTree}`,
			log: `${repo}/blob/${app.commit}/${app.log}`,
			original: app.original ? stated(app.original.quote, app.original.url, 'original') : null,
			originalRepo: app.originalRepo ? stated(app.originalRepo.quote, app.originalRepo.url, 'originalRepo') : null,
			licence: app.licence?.text ?? null,
		},
		shot: `/showcase/${app.slug}.webp`,
	};
}

/** Every showcase app, in the order the page shows them, built from a markless-migrate checkout at `root`. */
export function buildShowcase(root: string, apps: readonly AppSource[] = sources): ShowcaseApp[] {
	return apps.map((app) => buildApp(root, app));
}

/** Whether the checkout at `root` holds every commit the figures were read from. */
export function showcaseSourcesPresent(root: string): boolean {
	return sources.every((app) => {
		try {
			execFileSync('git', ['-C', root, 'cat-file', '-e', `${app.commit}:${app.log}`], { stdio: 'ignore' });
			return true;
		} catch {
			return false;
		}
	});
}

export function renderShowcaseModule(data: readonly ShowcaseApp[]): string {
	return `// Generated by scripts/showcase-data.ts from a markless-migrate checkout. Do not edit by hand.\nimport type { ShowcaseApp } from './types.ts';\n\nexport const showcaseApps: readonly ShowcaseApp[] = ${JSON.stringify(data, null, '\t')};\n`;
}
