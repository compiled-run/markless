import { describe, expect, test } from 'vitest';
import type { RouteInteractionClosures } from '../src/build/interaction-closures.ts';
import {
	FILE_FETCHED,
	fileAnnouncementSource,
	routeFilePreloads,
	routeIdleFiles,
	trackedFilesRecord,
	type FileModule,
} from '../src/build/tracked-files.ts';

type Kind = 'boot' | 'render' | 'action' | 'reveal';

function route(
	name: string,
	consumers: Array<[key: string, kind: Kind, modules: string[]]>,
): RouteInteractionClosures {
	return {
		route: name,
		consumers: consumers.map(([key, kind, modules]) => ({ key, kind, modules })),
	};
}

function fileModules(...files: Array<[id: string, source: string, bytes: number]>) {
	return new Map<string, FileModule>(
		files.map(([id, source, bytes]) => [
			id,
			{ source, fileName: `build/assets/${source.split('/').pop()}`, bytes },
		]),
	);
}

describe('the file record', () => {
	// Two shapes of one structure: a file the page's boot code reads, one only a control reads, one nothing reaches.
	test.each([
		{
			page: 'pages/files.tsrx',
			boot: ['/app/media/level.glb', 'media/level.glb'],
			control: ['/app/media/chime.mp3', 'media/chime.mp3'],
			unreached: ['/app/media/later.bin?url', 'media/later.bin'],
			action: 'action:pages/files.tsrx#h3:click',
		},
		{
			page: 'pages/shop/cart.tsrx',
			boot: ['/app/data/prices.csv?url', 'data/prices.csv'],
			control: ['/app/sounds/sold.ogg', 'sounds/sold.ogg'],
			unreached: ['/app/data/table.json?url', 'data/table.json'],
			action: 'action:pages/shop/cart.tsrx#h9:pointerdown',
		},
	])('$page: when each file is fetched follows the closures that reach it', (shape) => {
		const record = trackedFilesRecord({
			fileModules: fileModules(
				[shape.boot[0]!, shape.boot[1]!, 100],
				[shape.control[0]!, shape.control[1]!, 200],
				[shape.unreached[0]!, shape.unreached[1]!, 300],
			),
			closures: [
				route(shape.page, [
					['boot', 'boot', ['/app/lib/a.ts', shape.boot[0]!]],
					['render', 'render', [shape.boot[0]!, shape.control[0]!]],
					[shape.action, 'action', ['/app/lib/b.ts', shape.control[0]!]],
				]),
				route('pages/plain.tsrx', [['boot', 'boot', ['/app/lib/a.ts']]]),
			],
		})!;
		const file = (source: string) => record.files.find((f) => f.file === source)!;

		expect(file(shape.boot[1]!).fetched).toEqual({ [shape.page]: [FILE_FETCHED.headPreload] });
		expect(file(shape.boot[1]!).firstLoadBytes).toEqual({ [shape.page]: 100 });
		expect(file(shape.control[1]!).fetched[shape.page]).toEqual([
			FILE_FETCHED.clientRender,
			`${FILE_FETCHED.intent}${shape.action}`,
			FILE_FETCHED.idle,
		]);
		expect(file(shape.control[1]!).firstLoadBytes).toEqual({ [shape.page]: 0 });
		expect(file(shape.unreached[1]!).fetched).toEqual({ '*': [FILE_FETCHED.importerRuns] });
		expect(
			record.files.some((f) => f.usedBy.some(({ route }) => route === 'pages/plain.tsrx')),
		).toBe(false);
	});

	test('an app without file modules has no record', () => {
		expect(
			trackedFilesRecord({
				fileModules: new Map(),
				closures: [route('pages/index.tsrx', [['boot', 'boot', ['/app/lib/a.ts']]])],
			}),
		).toBeUndefined();
	});

	test('images and fonts are left to the browser: never preloaded, never fetched at idle, never announced', () => {
		const record = trackedFilesRecord({
			fileModules: fileModules(
				['/app/art/poster.svg', 'art/poster.svg', 9],
				['/app/type/face.woff2', 'type/face.woff2', 9],
			),
			closures: [
				route('pages/index.tsrx', [
					['boot', 'boot', ['/app/art/poster.svg', '/app/type/face.woff2']],
					['action:pages/index.tsrx#h1:click', 'action', ['/app/art/poster.svg']],
				]),
			],
		});
		expect(record!.files.map((f) => [f.as, f.fetched['pages/index.tsrx']])).toEqual([
			['image', [FILE_FETCHED.byBrowser]],
			['font', [FILE_FETCHED.importerRuns]],
		]);
		expect(routeFilePreloads(record, '/')).toEqual({});
		expect(routeIdleFiles(record, '/')).toEqual({});
		expect(
			fileAnnouncementSource('/app/art/poster.svg', '/web/fetch-ahead.ts'),
		).toBeUndefined();
		expect(
			fileAnnouncementSource('/app/type/face.woff2', '/web/fetch-ahead.ts'),
		).toBeUndefined();
	});
});

describe('what a page fetches ahead', () => {
	const record = trackedFilesRecord({
		fileModules: fileModules(
			['/app/a/terrain.glb', 'a/terrain.glb', 5],
			['/app/a/door.bin', 'a/door.bin', 7],
			['/app/a/later.bin', 'a/later.bin', 3],
		),
		closures: [
			route('pages/world.tsrx', [
				['boot', 'boot', ['/app/a/terrain.glb']],
				['action:pages/world.tsrx#h2:click', 'action', ['/app/a/later.bin']],
				[
					'action:pages/world.tsrx#h1:click',
					'action',
					['/app/a/door.bin', '/app/a/later.bin'],
				],
			]),
		],
	});

	test('the head preloads what the first render reads, as a fetch, low priority', () => {
		expect(routeFilePreloads(record, '/base/')).toEqual({
			'pages/world.tsrx': [
				{
					href: '/base/build/assets/terrain.glb',
					as: 'fetch',
					crossOrigin: 'anonymous',
					fetchPriority: 'low',
				},
			],
		});
	});

	test('idle fetches what only controls read, once each, in the order the page lists its controls', () => {
		expect(routeIdleFiles(record, '/')).toEqual({
			'pages/world.tsrx': [
				['/build/assets/later.bin', 3],
				['/build/assets/door.bin', 7],
			],
		});
	});
});
