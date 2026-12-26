// The build's themes, grammar and surface pass, on shiki's JavaScript regex engine so no Oniguruma wasm ships.
// Markup comes straight from shiki's tokens, folded as the build folds its runs, so no HTML serializer ships.
import {
	codeToTokens,
	createShikiInternal,
	type LanguageRegistration,
	type ThemedToken,
} from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import css from 'shiki/langs/css.mjs';
import githubLight from 'shiki/themes/github-light.mjs';
// Kept beside github-light: it brings github-dark, and the two themes gzip well only when adjacent in the chunk.
import { DARK_THEME, LIGHT_THEME, NO_TIME_LIMIT, foldRuns, siteDarkTheme, useSiteSurface } from '../../../tooling/shiki-surface.ts';
import tsuiGrammar from '../../../tooling/tsui.tmLanguage.json';
import { languageOf } from './languages.ts';

type ShikiInternal = Awaited<ReturnType<typeof createShikiInternal>>;

export type Highlighter = {
	/** The inner markup of each line, one entry per line of `code`, in the build's dual-theme spans. */
	lines(code: string, file: string): string[];
};

function escapeText(text: string): string {
	return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function styleOf(token: ThemedToken): string {
	const style = token.htmlStyle;
	if (style) return Object.entries(style).map(([key, value]) => `${key}:${value}`).join(';');
	return token.color ? `color:${token.color}` : '';
}

function fromInternal(internal: ShikiInternal): Highlighter {
	const light = internal.getTheme(LIGHT_THEME).fg;
	const dark = internal.getTheme(DARK_THEME).fg;
	return {
		lines(code, file) {
			let tokens: ThemedToken[][];
			try {
				tokens = codeToTokens(internal, code, {
					lang: languageOf(file),
					themes: { light: LIGHT_THEME, dark: DARK_THEME },
					...NO_TIME_LIMIT,
					defaultColor: 'light',
				}).tokens;
			} catch {
				return code.split('\n').map(escapeText);
			}
			const surfaced = tokens.map((line) =>
				foldRuns(line.map((token) => ({ text: token.content, style: useSiteSurface(styleOf(token), light, dark) })))
					.map(({ text, style }) => {
						const escaped = text.replaceAll('&', '&#x26;').replaceAll('<', '&#x3C;');
						return style ? `<span style="${style}">${escaped}</span>` : escaped;
					})
					.join(''),
			);
			const want = code.split('\n').length;
			while (surfaced.length < want) surfaced.push('');
			return surfaced;
		},
	};
}

let internal: Promise<ShikiInternal> | undefined;
let typescript: Promise<void> | undefined;

/** The highlighter for a block's files; the TypeScript grammar loads only when one of them needs it. */
export async function loadHighlighter(files: readonly string[]): Promise<Highlighter> {
	internal ??= createShikiInternal({
		themes: [githubLight, siteDarkTheme],
		langs: [
			css,
			{
				...(tsuiGrammar as unknown as LanguageRegistration),
				// The tsui grammar includes no grammar but source.css.
				embeddedLangs: ['css'],
				name: 'tsui',
			},
		],
		engine: createJavaScriptRegexEngine({ forgiving: true }),
	});
	const loaded = await internal;
	if (files.some((file) => languageOf(file) === 'typescript'))
		await (typescript ??= import('./typescript-grammar.ts').then((grammar) =>
			loaded.loadLanguage(grammar.default),
		));
	return fromInternal(loaded);
}
