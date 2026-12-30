import { parsePath } from 'ufo';
import type { Plugin } from 'vite';
import { MARKLESS_SOURCE_ID } from '@markless/compiler/source-files';
import { readableTextFiles } from '../build/folder-files.ts';
import { STRING_EXPORT_QUERY } from '../virtual-ids.ts';

const TEXT_FILE = /\.(?:tsui|mdx?|[cm]?[jt]sx?|json|css|scss|sass|less|styl|html|svg)$/;

type Compiled = {
	/** What the compiles since the file last changed were given. */
	readonly texts: Set<string>;
	/** What the file held when they were last compared, and the texts another plugin had made of that. */
	saved?: string;
	readonly made: Set<string>;
};

/** Finds the files that were saved without a report: a system reports a save seconds late, or never. */
export function unreportedEdits(refresh: (file: string) => Promise<void>): {
	readonly plugin: Plugin;
	/** Refreshes each file whose text is not the one it was compiled from. */
	look(): Promise<void>;
} {
	const compiled = new Map<string, Compiled>();
	return {
		plugin: {
			name: 'markless:unreported-edits',
			apply: 'serve',
			enforce: 'pre',
			transform: {
				order: 'pre',
				handler(code, id) {
					const file = parsePath(id).pathname;
					if (id.startsWith('\0') || id.includes('/node_modules/') || !TEXT_FILE.test(file)) return;
					if (id !== file && (!MARKLESS_SOURCE_ID.test(id) || STRING_EXPORT_QUERY.test(id))) return;
					let entry = compiled.get(file);
					if (!entry) compiled.set(file, (entry = { texts: new Set(), made: new Set() }));
					entry.texts.add(code);
				},
			},
			watchChange(file) {
				compiled.get(file)?.texts.clear();
			},
		},
		async look() {
			const texts = await readableTextFiles([...compiled.keys()]);
			for (const [file, text] of texts) {
				const entry = compiled.get(file)!;
				if (entry.saved !== text) entry.made.clear();
				entry.saved = text;
				const old = [...entry.texts].filter((given) => given !== text && !entry.made.has(given));
				if (old.length === 0) continue;
				for (const given of old) entry.made.add(given);
				await refresh(file);
			}
		},
	};
}
