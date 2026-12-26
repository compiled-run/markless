import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { DEFAULT_NAME, SOUND_NAMES } from 'button-sounds';
import { describe, expect, it } from 'vitest';
import { SOUNDS } from './sound.ts';
import { listenForUnlock } from './sound-listener.ts';
import { PAGES, SOUND_ENTRIES, THINGS } from './sounds/index.ts';
import { pressFiles } from '../../tooling/press-script.ts';

const packageDir = dirname(createRequire(import.meta.url).resolve('button-sounds/package.json'));
const packaged = (file: string) => readFileSync(join(packageDir, file));
const servedDir = new URL('../../public/sounds/', import.meta.url);
const served = (file: string) => readFileSync(new URL(file, servedDir));
const designed = JSON.parse(
	readFileSync(new URL('./soundboard/fx-takes.json', import.meta.url), 'utf8'),
) as {
	readonly events: readonly {
		readonly event: string;
		readonly takes: readonly {
			readonly take: string;
			readonly buttonSound?: string;
			readonly variations: readonly { readonly file: string }[];
		}[];
	}[];
};

describe('press sounds', () => {
	const used = new Set<string>([
		...Object.values(SOUNDS),
		...Object.values(THINGS),
		...SOUND_ENTRIES.flatMap((entry) =>
			'ui' in entry ? [entry.ui, ...(entry.undo ? [entry.undo.sound] : [])] : [],
		),
		...designed.events.flatMap((event) =>
			event.takes.flatMap((take) => (take.buttonSound ? [take.buttonSound] : [])),
		),
	]);

	it('plays only sounds the library has, with the library default for plain buttons', () => {
		for (const name of used) expect(SOUND_NAMES, name).toContain(name);
		expect(SOUNDS.plain).toBe(DEFAULT_NAME);
	});

	it('serves exactly the sounds it plays, each as the package ships it, with the licence beside them', () => {
		for (const name of used)
			expect(served(`${name}.mp3`).equals(packaged(`assets/${name}.mp3`)), name).toBe(true);
		const mp3s = readdirSync(servedDir).filter((file) => file.endsWith('.mp3'));
		expect(mp3s.sort()).toEqual([...used].map((name) => `${name}.mp3`).sort());
		expect(served('LICENSE').equals(packaged('LICENSE'))).toBe(true);
	});

	it('names each control and moment once, on a page the docs serve, from the file named for that page', () => {
		const keys = SOUND_ENTRIES.map(
			(entry) => entry.page + entry.control + ('fx' in entry ? entry.fx : '') + JSON.stringify('when' in entry ? entry.when : null),
		);
		expect(new Set(keys).size).toBe(keys.length);
		const files = readdirSync(new URL('./sounds/', import.meta.url)).filter(
			(file) => !['index.ts', 'types.ts', 'things.ts', 'sheet.ts', 'README.md'].includes(file),
		);
		// A take made of several .tsui pages in one folder names all of them in the file named for that folder.
		const nameOf = (page: string) => {
			const own = (page === '*' ? 'site' : page === '/' ? 'home' : page.slice(1).replaceAll('/', '-')) + '.ts';
			return files.includes(own) ? own : `${page.split('/')[1]}.ts`;
		};
		expect(files.sort()).toEqual([...new Set(PAGES.map(({ page }) => nameOf(page)))].sort());
		// A route is served by `pages<route>.mdx` or `.tsui`, by its folder's `index`, or by a `[param].tsui` beside it; `/` is `pages/index.mdx`.
		const pages = new URL('../../pages', import.meta.url).pathname;
		const served = (route: string) => {
			const folder = `${pages}${route.slice(0, route.lastIndexOf('/'))}`;
			return (
				['.mdx', '.tsui', '/index.mdx', '/index.tsui'].some((end) => existsSync(`${pages}${route}${end}`)) ||
				(existsSync(folder) && readdirSync(folder).some((file) => /^\[\w+\]\.tsui$/.test(file)))
			);
		};
		for (const { page } of PAGES) {
			if (page === '*') continue;
			expect(served(page === '/' ? '' : page), page).toBe(true);
		}
	});

	it('picks only takes that exist, and serves every file of each picked take', () => {
		const events = new Map(designed.events.map((event) => [event.event, event]));
		for (const entry of SOUND_ENTRIES) {
			if (!('fx' in entry) || entry.take === undefined) continue;
			for (const picked of [entry.take].flat()) {
				const take = events.get(entry.fx)?.takes.find((found) => found.take === picked);
				expect(take, `${entry.fx} take ${picked}`).toBeDefined();
				if (take?.buttonSound) continue;
				expect(take!.variations.length, `${entry.fx} take ${picked}`).toBe(3);
				for (const { file } of take!.variations)
					expect(existsSync(new URL(`fx/${file}`, servedDir)), file).toBe(true);
			}
		}
	});

	it('trims a moment only to a level it can still be heard at', () => {
		for (const entry of SOUND_ENTRIES)
			if ('volume' in entry && entry.volume !== undefined)
				expect(entry.volume, entry.control).toBeGreaterThan(0);
	});

	it('writes an unlock and a listener that need nothing from their module', () => {
		const { files, press } = pressFiles(false);
		expect(() => new Function(`(${listenForUnlock.toString()})(document);`)).not.toThrow();
		expect(() => new Function(files.get(press)!)).not.toThrow();
	});
});
