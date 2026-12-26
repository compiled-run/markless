// Shared by the build's fence highlighter and the Code block's browser highlighter, so both paint alike.
import type { ThemeRegistration } from 'shiki/core';
import githubDark from 'shiki/themes/github-dark.mjs';

/** Shiki leaves the rest of a line uncoloured after 500 ms, so a busy machine would draw other colours. */
export const NO_TIME_LIMIT = { tokenizeTimeLimit: 0 };
export const LIGHT_THEME = 'github-light';
export const DARK_THEME = 'markless-dark';

/** Each colour github-dark uses, as the site's own `--syntax-*` token that takes its role in dark mode. */
export const DARK_TOKEN_COLOURS: Readonly<Record<string, string>> = {
	'#f97583': 'var(--syntax-kw)',
	'#b392f0': 'var(--syntax-fn)',
	'#9ecbff': 'var(--syntax-str)',
	'#dbedff': 'var(--syntax-str)',
	'#79b8ff': 'var(--syntax-num)',
	'#85e89d': 'var(--syntax-tag)',
	'#ffab70': 'var(--syntax-var)',
	'#fdaeb7': 'var(--syntax-kw)',
	'#6a737d': 'var(--syntax-comment)',
	'#e1e4e8': 'var(--ink)',
	'#d1d5da': 'var(--ink)',
	'#24292e': 'var(--paper)',
	'#2f363d': 'var(--paper)',
};

function siteColour(colour: string | undefined): string | undefined {
	if (colour === undefined) return undefined;
	const site = DARK_TOKEN_COLOURS[colour.toLowerCase()];
	if (site === undefined) throw new Error(`github-dark colour ${colour} has no site syntax token`);
	return site;
}

/** github-dark's scopes painted in the site's own palette, so dark code reads in the page's warm accents. */
export const siteDarkTheme: ThemeRegistration = {
	name: DARK_THEME,
	displayName: 'Markless Dark',
	type: 'dark',
	fg: 'var(--ink)',
	bg: 'var(--code-surface)',
	colors: { 'editor.foreground': 'var(--ink)', 'editor.background': 'var(--code-surface)' },
	tokenColors: (githubDark.tokenColors ?? []).map((rule) => ({
		...rule,
		settings: {
			...rule.settings,
			foreground: siteColour(rule.settings.foreground),
		},
	})),
};

/** A run painted the themes' default foreground once `useSiteSurface` has repainted it: the same colour the code's `<pre>` already has. */
export const PLAIN_STYLE = 'color:var(--ink);--shiki-dark:var(--ink)';

export type PaintedRun = { readonly text: string; readonly style?: string };

const COLOUR_ONLY = /^(?:(?:color|--shiki-dark):[^;]*(?:;|$))*$/;
const BLANK = /^\s+$/;

/**
 * The runs of one line in as few spans as paint the same pixels: plain-coloured
 * text loses its style so it can be drawn as bare text, whitespace takes the
 * colour of the neighbours it sits between (or none) since no glyph shows it,
 * and neighbours with one style become one run.
 */
export function foldRuns(runs: readonly PaintedRun[]): PaintedRun[] {
	const folded: { text: string; style?: string }[] = [];
	for (const [index, run] of runs.entries()) {
		if (run.text === '') continue;
		let style = run.style === PLAIN_STYLE || run.style === '' ? undefined : run.style;
		if (BLANK.test(run.text) && (style === undefined || COLOUR_ONLY.test(style))) {
			const before = folded.at(-1)?.style;
			const after = runs.slice(index + 1).find((next) => next.text !== '' && !BLANK.test(next.text))?.style;
			style = before !== undefined && before === after && COLOUR_ONLY.test(before) ? before : undefined;
		}
		const last = folded.at(-1);
		if (last && last.style === style) last.text += run.text;
		else folded.push(style === undefined ? { text: run.text } : { text: run.text, style });
	}
	return folded;
}

/**
 * Drops both themes' own surface colours so the block sits on the site's own
 * ground rather than on a theme's slab: the `<pre>` loses its inline style, and
 * every span painted a theme's default foreground is repainted with the page's
 * ink, in that theme's channel. Token colours are left exactly as the themes
 * chose them.
 */
export function useSiteSurface(
	html: string,
	lightForeground: string,
	darkForeground: string,
): string {
	// Shiki writes hex in the theme's own casing, which is not the casing the
	// theme object reports, so both replacements match without regard to case.
	const hex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return html
		.replace(/(<pre class="shiki[^"]*")\s+style="[^"]*"/, '$1')
		.replace(new RegExp(`(?<!-)color:${hex(lightForeground)}`, 'gi'), 'color:var(--ink)')
		.replace(
			new RegExp(`--shiki-dark:${hex(darkForeground)}`, 'gi'),
			'--shiki-dark:var(--ink)',
		);
}
