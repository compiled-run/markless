import { expect, test } from 'vitest';
import { PAGES } from '../components/docs/sounds/index.ts';
import { listenForPresses, listenFromFirstEvent, sheetsFor, type Voices } from '../components/docs/sound-listener.ts';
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

function pageWith(userActivation?: { hasBeenActive: boolean }) {
	const fetched: string[] = [];
	const view = Object.assign(new EventTarget(), {
		navigator: { userActivation },
		location: { pathname: '/ui/accordion' },
		frameElement: null,
		fetch: (url: string) => (fetched.push(url), Promise.resolve({ json: () => ({ entries: [], takes: {} }) })),
	});
	const started: string[] = [];
	const listen = ((_doc, _voices, sheetAt) => {
		// What the listener asks for when it starts is the sheet already on its way.
		sheetAt('/ui/accordion');
		started.push('listener');
	}) as typeof listenForPresses;
	const voices = { sheets: { folder: '/s/', pages: ['/ui/accordion'] } } as unknown as Voices;
	listenFromFirstEvent({ defaultView: view } as unknown as Document, voices, sheetsFor, listen);
	return { view, fetched, started };
}

test("the page's sheet loads at once and the listener starts once, at the reader's first event", () => {
	const { view, fetched, started } = pageWith({ hasBeenActive: false });
	expect(fetched).toEqual(['/s/ui-accordion.json']);
	expect(started).toEqual([]);
	view.dispatchEvent(new Event('scroll'));
	expect(started).toEqual([]);
	view.dispatchEvent(new Event('pointerdown'));
	view.dispatchEvent(new Event('click'));
	expect(started).toEqual(['listener']);
	expect(fetched).toHaveLength(1);
});

test('a page pressed before the listener arrived, or one that cannot say, starts it at once', () => {
	expect(pageWith({ hasBeenActive: true }).started).toEqual(['listener']);
	expect(pageWith().started).toEqual(['listener']);
});
