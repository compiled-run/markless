import type { Plugin } from 'vite';

/** An app's own plugin, which makes a module of some Markdown files. */
export const appMarkdown = (): Plugin => ({
	name: 'app-markdown',
	transform(code, id) {
		if (!id.endsWith('.app.md')) return null;
		return { code: `export const shout = ${JSON.stringify(code.trim().toUpperCase())};`, map: null };
	},
});
