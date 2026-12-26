import { expect, test } from 'vitest';
import { PAGES } from '../components/docs/sounds/index.ts';
import { asset } from '../site-base.ts';
import { listenForUnlock } from '../components/docs/sound-listener.ts';
import { sheetUrl } from '../components/docs/sheet-url.ts';
import type { SoundSheet } from '../components/docs/sounds/sheet.ts';
import { pressFiles, pressScriptFile, soundSheets } from './press-script.ts';

const { files, press, sheets } = pressFiles(false);
const local = pressFiles(true);

test('the client build writes the listener and every sheet under content-named files and the server build writes nothing', () => {
	const plugin = pressScriptFile();
	const generateBundle = plugin.generateBundle as (this: unknown) => void;
	const emitted = (consumer: string) => {
		const written: { fileName: string; source: string }[] = [];
		generateBundle.call({
			environment: { config: { consumer } },
			emitFile: (file: { fileName: string; source: string }) => written.push(file),
		});
		return written;
	};
	expect(emitted('client')).toEqual([...files].map(([fileName, source]) => ({ type: 'asset', fileName, source })));
	expect(press).toMatch(/^assets\/press-[0-9a-z]+\.js$/);
	expect(sheets.folder).toMatch(/^\/assets\/sounds-[0-9a-z]+\/$/);
	expect(emitted('server')).toEqual([]);
});

test('the dev server answers the listener and the sheets under the base path and passes everything else on', () => {
	const plugin = pressScriptFile();
	(plugin.configResolved as (config: { base: string; command: string }) => void)({ base: '/docs/', command: 'serve' });
	let middleware: (req: { url: string }, res: unknown, next: () => void) => void = () => {};
	(plugin.configureServer as (server: unknown) => void)({
		middlewares: { use: (handler: typeof middleware) => (middleware = handler) },
	});
	const request = (url: string) => {
		const sent: { type?: string; body?: string; passed: boolean } = { passed: false };
		middleware(
			{ url },
			{ setHeader: (_name: string, value: string) => (sent.type = value), end: (body: string) => (sent.body = body) },
			() => (sent.passed = true),
		);
		return sent;
	};
	const home = [...local.files.keys()].find((name) => name.endsWith('/home.json'))!;
	expect(request(`/docs/${local.press}?v=1`)).toMatchObject({ type: 'text/javascript; charset=utf-8', body: local.files.get(local.press) });
	expect(request(`/docs/${home}`)).toMatchObject({ type: 'application/json; charset=utf-8', body: local.files.get(home) });
	expect(request(`/${local.press}`).passed).toBe(true);
	expect(request('/docs/assets/other.js').passed).toBe(true);
});

test("a page's sheet holds its own sounds and every page's, with the recordings they picked, and no other page's", () => {
	const every = PAGES.filter(({ page }) => page === '*').flatMap(({ sounds }) => sounds);
	const written = soundSheets(PAGES);
	expect(written.size).toBe(local.sheets.pages.length + 1);
	expect(written.get('site')!.entries).toHaveLength(every.length);
	for (const path of local.sheets.pages) {
		const sheet = written.get(path === '/' ? 'home' : path.slice(1).replaceAll('/', '-'))!;
		const own = PAGES.filter(({ page }) => page === path).flatMap(({ sounds }) => sounds);
		expect(sheet.entries.map(({ control }) => control), path).toEqual([...own, ...every].map(({ control }) => control));
		const picks = sheet.entries.flatMap((entry) =>
			'fx' in entry && entry.take !== undefined ? [entry.take].flat().map((take) => `${entry.fx}:${take}`) : [],
		);
		const held = Object.entries(sheet.takes).flatMap(([fx, takes]) => takes.map(({ take }) => `${fx}:${take}`));
		expect(held.sort(), path).toEqual([...new Set(picks)].sort());
	}
});

test('the published files leave out the trial pages, which the local docs keep', () => {
	const trial = (names: Iterable<string>) => [...names].filter((name) => name.includes('/_'));
	expect(trial(local.sheets.pages).length).toBeGreaterThan(0);
	expect(trial(sheets.pages)).toEqual([]);
	expect(trial(files.keys())).toEqual([]);
	expect(sheets.pages).toEqual(local.sheets.pages.filter((page) => !page.startsWith('/_')));
});

test('two pages whose sheets would share a name are refused', () => {
	const sheet = (page: string) => ({ page, sounds: [] });
	expect(() => soundSheets([sheet('/a/b'), sheet('/a-b')])).toThrow('a-b');
});

test('the listener carries no page sounds of its own', () => {
	const listener: string = files.get(press)!;
	const home = JSON.parse([...files].find(([name]) => name.endsWith('/home.json'))![1]) as SoundSheet;
	for (const { control } of home.entries) expect(listener).not.toContain(JSON.stringify(control));
});

/** A page around the unlock script; `files` answers its fetches, and an appended script is what the browser would run. */
function pageWith(files: Record<string, string>) {
	const fetched: string[] = [];
	const ran: { text: string; src: string }[] = [];
	const view = Object.assign(new EventTarget(), {
		frameElement: null,
		fetch: (url: string) => (fetched.push(url), Promise.resolve({ ok: url in files, text: () => Promise.resolve(files[url] ?? 'Not found') })),
	});
	const doc = Object.assign(new EventTarget(), {
		defaultView: view,
		currentScript: { parentElement: { dataset: { sounds: '/s/ui-accordion.json' } } },
		createElement: () => ({ textContent: '', src: '' }),
		head: { append: (script: { textContent: string; src: string }) => ran.push({ text: script.textContent, src: script.src }) },
	});
	Object.assign(view, { document: doc });
	listenForUnlock(doc as unknown as Document, '/press.js');
	return { view, fetched, ran };
}
const settled = () => new Promise((resolve) => setTimeout(resolve));

test("the listener and the page's sheet are fetched at once, and the listener runs once, inside the reader's first event", async () => {
	const { view, fetched, ran } = pageWith({ '/press.js': 'listen()', '/s/ui-accordion.json': '{}' });
	expect(fetched).toEqual(['/press.js', '/s/ui-accordion.json']);
	await settled();
	view.dispatchEvent(new Event('scroll'));
	expect(ran).toEqual([]);
	view.dispatchEvent(new Event('pointerdown'));
	expect(ran).toEqual([{ text: 'listen()', src: '' }]);
	view.dispatchEvent(new Event('click'));
	expect(ran).toHaveLength(1);
});

test('a listener still on its way, or one the fetch could not get, loads by its address at the first event', async () => {
	const early = pageWith({ '/press.js': 'listen()' });
	early.view.dispatchEvent(new Event('pointerdown'));
	expect(early.ran).toEqual([{ text: '', src: '/press.js' }]);
	const missing = pageWith({});
	await settled();
	missing.view.dispatchEvent(new Event('pointerdown'));
	expect(missing.ran).toEqual([{ text: '', src: '/press.js' }]);
});

test("the navbar names each page's own sheet, or the one every page has", () => {
	const names = new Set([...files.keys()].map(asset));
	for (const page of [...sheets.pages, '/no-sounds-here']) expect(names, page).toContain(sheetUrl(sheets, page));
	expect(sheetUrl(sheets, '/')).toContain('/home.json');
	expect(sheetUrl(sheets, '/no-sounds-here')).toContain('/site.json');
});
