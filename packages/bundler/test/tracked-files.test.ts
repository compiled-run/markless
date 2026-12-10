import { describe, expect, test } from 'vitest';
import type { RouteInteractionClosures } from '../src/build/interaction-closures.ts';
import {
	FILE_FETCHED,
	fileAnnouncementSource,
	routeFilePreloads,
	trackedFilesRecord,
} from '../src/build/tracked-files.ts';

const ROOT = '/app';

function closures(
	route: string,
	consumers: Array<
		[key: string, kind: 'boot' | 'render' | 'action' | 'reveal', modules: string[]]
	>,
): RouteInteractionClosures {
	return { route, consumers: consumers.map(([key, kind, modules]) => ({ key, kind, modules })) };
}

const bytes = (length: number) => new Uint8Array(length).fill(7);

describe('the file record', () => {
	// Two shapes of one structure: a file the page boot reaches, one only a control reaches, one nothing reaches.
	test.each([
		{
			route: 'pages/files.tsrx',
			boot: '/app/assets/level.bin?url',
			intent: '/app/assets/chime.mp3',
			unreached: '/app/assets/later.webp',
			action: 'action:pages/files.tsrx#h3:click',
		},
		{
			route: 'pages/shop/cart.tsrx',
			boot: '/app/media/hero.avif',
			intent: '/app/sounds/sold.ogg?url',
			unreached: '/app/data/table.csv?url',
			action: 'action:pages/shop/cart.tsrx#h9:pointerdown',
		},
	])('$route: when each file is fetched comes from the closures that reach it', (shape) => {
		const record = trackedFilesRecord({
			root: ROOT,
			fileModules: new Set([shape.boot, shape.intent, shape.unreached]),
			closures: [
				closures(shape.route, [
					['boot', 'boot', ['/app/lib/a.ts', shape.boot]],
					['render', 'render', [shape.boot, shape.intent]],
					[shape.action, 'action', ['/app/lib/b.ts', shape.intent]],
				]),
				closures('pages/plain.tsrx', [['boot', 'boot', ['/app/lib/a.ts']]]),
			],
			emitted: new Map(
				[shape.boot, shape.intent, shape.unreached].map((id, index) => {
					const source = id.slice(ROOT.length + 1).split('?')[0]!;
					return [
						source,
						{
							fileName: `assets/f${index}-h4sh.x`,
							source: bytes(100 * (index + 1)),
						},
					];
				}),
			),
		})!;
		const byFile = new Map(record.files.map((file) => [`${ROOT}/${file.file}`, file]));
		const boot = byFile.get(shape.boot.split('?')[0]!)!;
		const intent = byFile.get(shape.intent.split('?')[0]!)!;
		const unreached = byFile.get(shape.unreached.split('?')[0]!)!;

		expect(boot.fetched).toEqual({ [shape.route]: [FILE_FETCHED.headPreload] });
		expect(boot.firstLoadBytes).toEqual({ [shape.route]: 100 });
		expect(intent.fetched).toEqual({
			[shape.route]: [FILE_FETCHED.clientRender, `${FILE_FETCHED.intent}${shape.action}`],
		});
		expect(intent.firstLoadBytes).toEqual({ [shape.route]: 0 });
		expect(unreached.usedBy).toEqual([]);
		expect(unreached.fetched).toEqual({ '*': [FILE_FETCHED.importerRuns] });
		expect(
			record.files.every(
				(file) => !file.usedBy.some(({ route }) => route === 'pages/plain.tsrx'),
			),
		).toBe(true);
	});

	test('an app without file modules has no record', () => {
		expect(
			trackedFilesRecord({
				root: ROOT,
				fileModules: new Set(),
				closures: [closures('pages/index.tsrx', [['boot', 'boot', ['/app/lib/a.ts']]])],
				emitted: new Map(),
			}),
		).toBeUndefined();
	});

	test('a file inlined as a data: URL is recorded but never preloaded', () => {
		const record = trackedFilesRecord({
			root: ROOT,
			fileModules: new Set(['/app/icons/dot.png']),
			closures: [closures('pages/index.tsrx', [['boot', 'boot', ['/app/icons/dot.png']]])],
			emitted: new Map(),
		})!;
		expect(record.files[0]).toMatchObject({ inlined: true, bytes: 0 });
		expect(record.files[0]!.fetched['pages/index.tsrx']).toEqual([FILE_FETCHED.importerRuns]);
		expect(routeFilePreloads(record, '/')).toEqual({});
	});

	test('a font is never preloaded in the head', () => {
		const record = trackedFilesRecord({
			root: ROOT,
			fileModules: new Set(['/app/type/face.woff2']),
			closures: [closures('pages/index.tsrx', [['boot', 'boot', ['/app/type/face.woff2']]])],
			emitted: new Map([
				['type/face.woff2', { fileName: 'assets/face-h4sh.woff2', source: bytes(9) }],
			]),
		})!;
		expect(record.files[0]!.as).toBe('font');
		expect(routeFilePreloads(record, '/')).toEqual({});
		expect(
			fileAnnouncementSource('/app/type/face.woff2', '/web/fetch-ahead.ts'),
		).toBeUndefined();
	});
});

describe('head preloads from the record', () => {
	test('each boot file gets the destination, media type and CORS mode its use needs', () => {
		const record = trackedFilesRecord({
			root: ROOT,
			fileModules: new Set(['/app/a/sky.png', '/app/a/terrain.glb?url']),
			closures: [
				closures('pages/world.tsrx', [
					['boot', 'boot', ['/app/a/sky.png', '/app/a/terrain.glb?url']],
				]),
			],
			emitted: new Map([
				['a/sky.png', { fileName: 'assets/sky-AAAA.png', source: bytes(3) }],
				['a/terrain.glb', { fileName: 'assets/terrain-BBBB.glb', source: bytes(5) }],
			]),
		});
		expect(routeFilePreloads(record, '/base/')).toEqual({
			'pages/world.tsrx': [
				{ href: '/base/assets/sky-AAAA.png', as: 'image', type: 'image/png' },
				{
					href: '/base/assets/terrain-BBBB.glb',
					as: 'fetch',
					crossOrigin: 'anonymous',
					fetchPriority: 'low',
				},
			],
		});
	});
});
