// The colours and file icons of code blocks: Pierre's highlighter and icon set, as T3 Code uses them. Loaded with the first code block.
import '@t3tools/client-runtime/highlighting-extensions';
import { type DiffsHighlighter, getSharedHighlighter, type SupportedLanguages, type ThemedToken } from '@pierre/diffs';
import { createFileTreeIconResolver, getBuiltInSpriteSheet } from '@pierre/trees';
import { T3_FILE_ICON_SPRITE, T3_PIERRE_ICONS } from '@t3tools/shared/fileTreeIcons';
import { READABLE_LIGHT_THEME_NAME as theme } from './code-theme.ts';
import type { CodeRun } from './markdown.ts';

const SPRITE = 'code-file-icons';
const resolver = createFileTreeIconResolver(T3_PIERRE_ICONS);
const highlighters = new Map<string, DiffsHighlighter>();
const loading = new Map<string, Promise<void>>();

const FILE_NAMES: Record<string, string> = {
	bash: 'file.sh', csharp: 'file.cs', dockerfile: 'Dockerfile', elixir: 'file.ex', haskell: 'file.hs', javascript: 'file.js', kotlin: 'file.kt', markdown: 'file.md', plaintext: 'file.txt',
	powershell: 'file.ps1', python: 'file.py', ruby: 'file.rb', rust: 'file.rs', shell: 'file.sh', shellscript: 'file.sh', typescript: 'file.ts', yaml: 'file.yml',
};

// Pierre's light icon colours, from T3 Code's PierreEntryIcon.tsx.
const ICON_COLORS: Record<string, string> = {
	astro: '#a631be', bash: '#199f43', c: '#1a85d4', cpp: '#1a85d4', css: '#693acf', database: '#a631be', docker: '#1a85d4', git: '#ff8c5b', go: '#1ca1c7', graphql: '#d32a61', html: '#d47628',
	image: '#d32a61', javascript: '#d5a910', json: '#d47628', markdown: '#199f43', python: '#1a85d4', react: '#1ca1c7', ruby: '#d52c36', rust: '#d47628', sass: '#d32a61', svelte: '#d52c36',
	svg: '#d47628', swift: '#d47628', table: '#17a5af', tailwind: '#1ca1c7', terraform: '#693acf', typescript: '#1a85d4', vite: '#a631be', vue: '#199f43', wasm: '#693acf', yml: '#d52c36', zig: '#d47628',
};

function placeSprite(): void {
	if (document.getElementById(SPRITE)) return;
	const holder = document.createElement('div');
	holder.id = SPRITE;
	holder.hidden = true;
	holder.innerHTML = `${getBuiltInSpriteSheet('complete')}${T3_FILE_ICON_SPRITE}`;
	document.body.append(holder);
}

/** The icon of a code block; '' when its language has none of its own. */
export function codeIcon(language: string, title: string): { readonly icon: string; readonly iconColor: string } {
	const name = title || FILE_NAMES[language.toLowerCase()] || `file.${language.toLowerCase()}`;
	const icon = resolver.resolveIcon('file-tree-icon-file', name);
	if (!icon || (icon.token === 'default' && title === '')) return { icon: '', iconColor: '' };
	placeSprite();
	return { icon: `#${icon.name}`, iconColor: ICON_COLORS[icon.token ?? ''] ?? '#84848a' };
}

/** Whether the language can be painted now; if not, `then` runs once it can. */
export function isLoaded(language: string, then: () => void): boolean {
	if (highlighters.has(language)) return true;
	const load = loading.get(language) ?? loadLanguage(language);
	loading.set(language, load);
	void load.then(then);
	return false;
}

async function loadLanguage(language: string): Promise<void> {
	const load = (name: string) => getSharedHighlighter({ themes: [theme], langs: [name as SupportedLanguages], preferredHighlighter: 'highlights' });
	highlighters.set(language, await load(language).catch(() => load('text')));
}

/** Joins what stands in one colour; blanks take the colour before them. */
function addRuns(tokens: readonly ThemedToken[], out: CodeRun[]): void {
	for (const token of tokens) {
		const last = out.at(-1);
		const color = token.color ?? '';
		if (last && (last.color === color || token.content.trim() === '')) out[out.length - 1] = { ...last, text: last.text + token.content };
		else out.push({ key: String(out.length), text: token.content, color });
	}
}

/** Paints one code block, and as it grows only what is new. */
export function createPainter(language: string): { readonly paint: (code: string) => readonly CodeRun[]; readonly close: () => void } {
	const options = { lang: language as SupportedLanguages, theme };
	let tokenizer: ReturnType<DiffsHighlighter['createStreamTokenizer']> | undefined;
	let read = '';
	let settled: CodeRun[] = [];
	const close = () => {
		tokenizer?.dispose();
		tokenizer = undefined;
		read = '';
		settled = [];
	};
	const paintWhole = (code: string): readonly CodeRun[] => {
		close();
		const runs: CodeRun[] = [];
		const lines = highlighters.get(language)?.codeToTokens(code, options).tokens ?? [];
		lines.forEach((line, at) => addRuns(at === 0 ? line : [{ content: '\n', offset: 0 }, ...line], runs));
		return runs;
	};
	const paint = (code: string): readonly CodeRun[] => {
		try {
			if (code.includes('\r')) return paintWhole(code);
			if (!code.startsWith(read)) close();
			tokenizer ??= highlighters.get(language)?.createStreamTokenizer(options);
			const update = tokenizer?.enqueue(code.slice(read.length));
			if (update === undefined || update instanceof Promise) return paintWhole(code);
			read = code;
			settled = [...settled];
			addRuns(update.stable, settled);
			const runs = [...settled];
			addRuns(update.unstable, runs);
			return runs;
		} catch {
			close();
			return [{ key: '0', text: code, color: '' }];
		}
	};
	return { paint, close };
}
