// Writes the page's press listener (components/docs/sound-listener.ts) to its own content-named file, which the navbar loads async, and each docs page's sounds to a sheet the listener loads.
import type { Plugin } from 'vite';
import { asset } from '../site-base.ts';
import { smallScript } from './small-scripts.ts';
import { SOUNDS } from '../components/docs/sound.ts';
import { listenForPresses, listenForUnlock, sheetsFor, type Voices } from '../components/docs/sound-listener.ts';
import { takesOf } from '../components/docs/soundboard/all-takes.ts';
import { PAGES } from '../components/docs/sounds/index.ts';
import type { SoundSheet } from '../components/docs/sounds/sheet.ts';
import type { PageSound, PageSounds } from '../components/docs/sounds/types.ts';

const MODULE = 'virtual:press-sounds';

const fnv = (text: string) => {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
	return (hash >>> 0).toString(36);
};

// `check` and `example` are for the press-sounds box and the sound rounds; a page never reads them.
const served = ({ check: _check, ...entry }: PageSound): PageSound => {
	if (!('example' in entry)) return entry;
	const { example: _example, ...rest } = entry;
	return rest;
};

/** Each page's sheet by its file name: its own entries first, then every page's; `site` holds only those, for a page with none of its own. */
export function soundSheets(tables: readonly PageSounds[]): Map<string, SoundSheet> {
	const sheets = new Map<string, SoundSheet>();
	const of = (path: string) => tables.filter(({ page }) => page === path).flatMap(({ sounds }) => sounds);
	for (const path of new Set([...tables.map(({ page }) => page), '*'])) {
		const name = path === '*' ? 'site' : path === '/' ? 'home' : path.slice(1).replaceAll('/', '-');
		if (sheets.has(name)) throw new Error(`Two docs pages have sounds under the name ${name}: rename one of them.`);
		const entries = (path === '*' ? of('*') : [...of(path), ...of('*')]).map(served);
		const picked = new Map<string, Set<string>>();
		for (const entry of entries)
			if ('fx' in entry && entry.take !== undefined)
				picked.set(entry.fx, new Set([...(picked.get(entry.fx) ?? []), ...[entry.take].flat()]));
		sheets.set(name, { entries, takes: Object.fromEntries([...picked].map(([fx, takes]) => [fx, takesOf(fx, [...takes])])) });
	}
	return sheets;
}

/** Every file the page's sounds need, by name, and the names the page is told; `trials` adds the trial pages (`_*.mdx`), for the owner's local docs. */
export function pressFiles(trials: boolean): { files: Map<string, string>; press: string; sheets: NonNullable<Voices['sheets']> } {
	const tables = trials ? PAGES : PAGES.filter(({ page }) => !page.startsWith('/_'));
	const written = [...soundSheets(tables)].map(([name, sheet]) => [`${name}.json`, JSON.stringify(sheet)] as const);
	const folder = `assets/sounds-${fnv(written.flat().join('\n'))}/`;
	const sheets = { folder: asset(folder), pages: [...new Set(tables.map(({ page }) => page))].filter((page) => page !== '*') };
	const voices: Voices = { ...SOUNDS, sheets };
	const listener = smallScript('press.js', `((voices) => (${listenForPresses.toString()})(document, voices, (${sheetsFor.toString()})(document, voices)))(${JSON.stringify(voices)});`);
	const press = `assets/press-${fnv(listener)}.js`;
	return { files: new Map([[press, listener], ...written.map(([name, text]) => [folder + name, text] as const)]), press, sheets };
}

/** The script the page inlines, which fetches the listener at `press`. */
export const unlockScript = (press: string) => smallScript('unlock.js', `(${listenForUnlock.toString()})(document, ${JSON.stringify(asset(press))});`);

export function pressScriptFile(): Plugin {
	let base = '/';
	let { files, press, sheets } = pressFiles(false);
	return {
		name: 'compiled-website:press-script',
		// Ahead of the router, whose dev middleware answers every other path.
		enforce: 'pre',
		configResolved(config) {
			base = config.base;
			({ files, press, sheets } = pressFiles(config.command === 'serve'));
		},
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				const path = (req.url ?? '').split('?', 1)[0]!;
				const text = path.startsWith(base) ? files.get(path.slice(base.length)) : undefined;
				if (text === undefined) return next();
				res.setHeader('content-type', `${path.endsWith('.js') ? 'text/javascript' : 'application/json'}; charset=utf-8`);
				res.end(text);
			});
		},
		resolveId: {
			filter: { id: /^virtual:press-sounds$/ },
			handler: () => `\0${MODULE}`,
		},
		load: {
			filter: { id: /^\0virtual:press-sounds$/ },
			handler: () => `export const UNLOCK = ${JSON.stringify(unlockScript(press))};\nexport const SHEETS = ${JSON.stringify(sheets)};\n`,
		},
		generateBundle() {
			if (this.environment?.config.consumer !== 'client') return;
			for (const [fileName, source] of files) this.emitFile({ type: 'asset', fileName, source });
		},
	};
}
