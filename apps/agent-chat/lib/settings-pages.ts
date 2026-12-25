// What the settings window lists and finds. A page or an entry is here only when it works in this app; words and search rules are T3's (settingsSearch.ts).
export type SettingsPage = 'general' | 'chat' | 'diffs';

export interface SettingsEntry {
	readonly id: string;
	readonly title: string;
	readonly page: SettingsPage;
	readonly terms: string;
}

export const SETTINGS_PAGES: readonly { readonly page: SettingsPage; readonly label: string }[] = [
	{ page: 'general', label: 'General' },
	{ page: 'chat', label: 'Chat' },
	{ page: 'diffs', label: 'Diffs' },
];

export const SETTINGS_ENTRIES: readonly SettingsEntry[] = [
	{ id: 'time-format', title: 'Time format', page: 'general', terms: 'timestamp clock locale system browser os 12 hour 24 hour' },
	{ id: 'hide-whitespace-changes', title: 'Hide whitespace changes', page: 'diffs', terms: 'diff ignore spaces edits default' },
	{ id: 'default-diff-file-state', title: 'Default diff file state', page: 'diffs', terms: 'collapsed expanded collapse expand files' },
	{ id: 'diff-layout', title: 'Diff layout', page: 'diffs', terms: 'stacked split side by side unified inline view' },
	{ id: 'send-shortcut', title: 'Send shortcut', page: 'chat', terms: 'enter return command ctrl multiline prompt new line composer' },
	{ id: 'terminal-close-confirmation', title: 'Terminal close confirmation', page: 'general', terms: 'confirmations ask before delete stop process shell console history' },
];

/** The page an address asks for: '' is none, an unknown name is the first page. */
export function settingsPage(asked: string | null): SettingsPage | '' {
	if (asked === null) return '';
	return SETTINGS_PAGES.find((each) => each.page === asked)?.page ?? 'general';
}

export function settingsLabel(page: SettingsPage | ''): string {
	return SETTINGS_PAGES.find((each) => each.page === page)?.label ?? '';
}

function plain(text: string): string {
	return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

function titleRank(title: string, query: string, words: readonly string[]): number {
	if (title === query) return 5;
	if (title.startsWith(query)) return 4;
	if (title.includes(query)) return 3;
	return words.every((word) => title.includes(word)) ? 2 : 0;
}

export function findSettings(typed: string): readonly SettingsEntry[] {
	const query = plain(typed);
	if (query === '') return [];
	const words = query.split(' ');
	return SETTINGS_ENTRIES.flatMap((entry) => {
		const title = plain(entry.title);
		const fields = [title, plain(settingsLabel(entry.page)), plain(entry.terms)];
		if (!words.every((word) => fields.some((field) => field.includes(word)))) return [];
		return [{ entry, rank: Math.max(titleRank(title, query, words), fields.some((field) => field.includes(query)) ? 1 : 0) }];
	})
		.toSorted((a, b) => b.rank - a.rank)
		.map(({ entry }) => entry);
}

export interface PickedSettings {
	readonly timeFormat: string;
	readonly files: string;
	readonly whitespace: string;
	readonly layout: string;
	readonly sendKey: string;
	readonly terminalClose: string;
}

export const DEFAULT_SETTINGS: PickedSettings = { timeFormat: 'locale', files: 'collapsed', whitespace: 'hidden', layout: 'stacked', sendKey: 'enter', terminalClose: 'ask' };

const CHANGED_LABELS: readonly (readonly [keyof PickedSettings, string])[] = [
	['timeFormat', 'Time format'],
	['files', 'Default diff file state'],
	['whitespace', 'Diff whitespace changes'],
	['layout', 'Diff layout'],
	['sendKey', 'Send shortcut'],
	['terminalClose', 'Terminal close confirmation'],
];

/** What differs from how the app starts out, by name, in T3's order. */
export function changedSettings(picked: PickedSettings): readonly string[] {
	return CHANGED_LABELS.filter(([key]) => picked[key] !== DEFAULT_SETTINGS[key]).map(([, label]) => label);
}
