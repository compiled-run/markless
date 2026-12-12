import { describe, expect, test } from 'vitest';
import type { RouteInteractionClosures } from '../src/build/interaction-closures.ts';
import {
	HIDDEN_WAIT_CODE,
	partFileUses,
	partLoaders,
	partsOf,
	partsReport,
	type PartFacts,
	type PartLoad,
	type StepParts,
} from '../src/build/parts.ts';
import { FILE_FETCHED, routeIdleFiles, trackedFilesRecord } from '../src/build/tracked-files.ts';

type Kind = 'boot' | 'render' | 'action' | 'reveal';

function route(
	name: string,
	consumers: Array<[key: string, kind: Kind, modules: string[]]>,
): RouteInteractionClosures {
	return { route: name, consumers: consumers.map(([key, kind, modules]) => ({ key, kind, modules })) };
}

const load = (importer: string, part: string, extra: Partial<PartLoad> = {}): PartLoad => ({
	part,
	specifier: `./${part.split('/').pop()}`,
	importer,
	...extra,
});

const facts = (files: string[], loads: PartLoad[] = []): PartFacts => ({
	modules: files,
	files,
	loads,
	unnamed: [],
});

const display = (id: string) => id.replace('/app/', '');

function build(input: {
	closures: RouteInteractionClosures[];
	steps: Record<string, StepParts>;
	imports?: Array<[string, string]>;
}) {
	const steps = new Map(Object.entries(input.steps));
	const parts = partsOf(steps.values());
	const loaders = partLoaders(input.closures, steps, parts);
	return {
		parts,
		loaders,
		report: partsReport({
			steps,
			parts,
			loaders,
			imports: input.imports ?? [],
			fileBytes: () => 10,
			display,
		})!,
	};
}

// Two shapes of one structure: a first step loads a part that waits on a part nothing earlier asks for.
describe.each([
	{
		page: 'pages/camp.tsrx',
		step: '\0virtual:markless:symbol:camp:symbol:0',
		waiting: '/app/camp/camp.ts',
		awaited: '/app/camp/washline.ts',
		values: ['settled'],
	},
	{
		page: 'pages/world/start.tsrx',
		step: '\0virtual:markless:symbol:start:group:1',
		waiting: '/app/areas/cabin.ts',
		awaited: '/app/areas/stove.ts',
		values: [],
	},
])('$page: waits across parts', (shape) => {
	const waitingFacts = facts(
		[`${shape.waiting}.bin`],
		[load(shape.waiting, shape.awaited, { awaited: true, line: 3, awaitedReads: shape.values })],
	);
	const steps = (alsoAsked: boolean): Record<string, StepParts> => ({
		[shape.step]: {
			loads: [load(shape.step, shape.waiting), ...(alsoAsked ? [load(shape.step, shape.awaited)] : [])],
			parts: { [shape.waiting]: waitingFacts, [shape.awaited]: facts([`${shape.awaited}.bin`]) },
			unnamed: [],
		},
	});

	test('a part a first step loads, waiting on a part no first step asks for, is a warning naming both', () => {
		const { report } = build({
			closures: [route(shape.page, [['boot', 'boot', [shape.step]]])],
			steps: steps(false),
		});
		const waiting = report.parts.find((part) => part.part === display(shape.waiting))!;
		expect(waiting.waitsOn).toHaveLength(1);
		const [wait] = waiting.waitsOn;
		expect(wait).toMatchObject({ part: display(shape.awaited), values: shape.values, at: `${display(shape.waiting)}:3` });
		expect(wait!.diagnostic).toMatchObject({ code: HIDDEN_WAIT_CODE, severity: 'warning' });
		const awaited = shape.values.length
			? `\`${shape.values[0]}\` from \`./${shape.awaited.split('/').pop()}\``
			: `\`./${shape.awaited.split('/').pop()}\``;
		expect(wait!.diagnostic!.message).toContain(
			`The part loaded by \`./${shape.waiting.split('/').pop()}\` waits on ${awaited}, which no step before it needs`,
		);
		expect(report.parts.find((part) => part.part === display(shape.awaited))!.waitsOn).toEqual([]);
	});

	test('the same wait is a report line when the first step also asks for the awaited part, or when only a control loads it', () => {
		const asked = build({
			closures: [route(shape.page, [['boot', 'boot', [shape.step]]])],
			steps: steps(true),
		});
		const control = build({
			closures: [route(shape.page, [['boot', 'boot', []], ['action:x#h1:click', 'action', [shape.step]]])],
			steps: steps(false),
		});
		for (const { report } of [asked, control]) {
			const [wait] = report.parts.find((part) => part.part === display(shape.waiting))!.waitsOn;
			expect(wait).toMatchObject({ part: display(shape.awaited) });
			expect(wait!.diagnostic).toBeUndefined();
		}
	});
});

describe('which steps load a part', () => {
	const step = '\0virtual:markless:symbol:page:symbol:3';
	const handler = '\0virtual:markless:symbol:page:symbol:4';
	const steps: Record<string, StepParts> = {
		[step]: {
			loads: [load(step, '/app/area/meadow.ts')],
			parts: {
				'/app/area/meadow.ts': facts(['/app/media/grass.glb'], [load('/app/area/meadow.ts', '/app/area/cave.ts')]),
				'/app/area/cave.ts': facts(['/app/media/rock.glb']),
			},
			unnamed: [],
		},
		[handler]: {
			loads: [load(handler, '/app/panel/sales.ts')],
			parts: { '/app/panel/sales.ts': facts(['/app/data/sales.bin']) },
			unnamed: [],
		},
	};
	const closures = [
		route('pages/index.tsrx', [
			['boot', 'boot', [step]],
			['render', 'render', [step, handler]],
			['action:pages/index.tsrx#h4:click', 'action', [step, handler]],
		]),
	];

	test('a step module boot holds is credited to boot alone; the client render loads none; nested parts name the way through', () => {
		const { report } = build({ closures, steps });
		expect(Object.fromEntries(report.parts.map((part) => [part.part, part.loadedBy]))).toEqual({
			'area/cave.ts': [{ route: 'pages/index.tsrx', step: 'boot', kind: 'boot', through: ['area/meadow.ts'] }],
			'area/meadow.ts': [{ route: 'pages/index.tsrx', step: 'boot', kind: 'boot' }],
			'panel/sales.ts': [
				{ route: 'pages/index.tsrx', step: 'action:pages/index.tsrx#h4:click', kind: 'action' },
			],
		});
	});

	test('files reached only through parts are fetched at idle, nearer parts first, never in the head', () => {
		const { parts, loaders } = build({ closures, steps });
		const fileModules = new Map(
			['/app/media/grass.glb', '/app/media/rock.glb', '/app/data/sales.bin'].map((id) => [
				id,
				{ source: display(id), fileName: `build/assets/${id.split('/').pop()}`, bytes: 10 },
			]),
		);
		const record = trackedFilesRecord({
			fileModules,
			closures,
			partUses: partFileUses(loaders, parts),
			display,
		})!;
		for (const file of record.files) {
			expect(file.fetched['pages/index.tsrx']).toEqual([FILE_FETCHED.idle]);
			expect(file.firstLoadBytes['pages/index.tsrx']).toBe(0);
		}
		expect(record.files.find((file) => file.file === 'media/rock.glb')!.usedBy).toEqual([
			{ route: 'pages/index.tsrx', consumer: 'boot', kind: 'boot', order: 0, part: 'area/cave.ts', depth: 2 },
		]);
		expect(routeIdleFiles(record, '/')['pages/index.tsrx']!.map(([href]) => href)).toEqual([
			'/build/assets/grass.glb',
			'/build/assets/rock.glb',
			'/build/assets/sales.bin',
		]);
	});

	test('an import() of a part in code no step runs is listed as unattributed, never guessed', () => {
		const { report } = build({
			closures,
			steps,
			imports: [
				[step, '/app/area/meadow.ts'],
				['/app/lib/later.ts', '/app/area/cave.ts'],
			],
		});
		expect(report.unattributed).toEqual([{ part: 'area/cave.ts', importer: 'lib/later.ts' }]);
	});

	test('the report does not depend on the order the build met steps and parts in', () => {
		const forward = build({ closures, steps }).report;
		const backward = build({
			closures,
			steps: Object.fromEntries(Object.entries(steps).reverse()),
		}).report;
		expect(JSON.stringify(backward)).toBe(JSON.stringify(forward));
	});
});

describe('a part only code the step hands on loads', () => {
	const step = '\0virtual:markless:symbol:world:symbol:0';
	const steps: Record<string, StepParts> = {
		[step]: {
			loads: [load(step, '/app/world/start.ts', { awaited: true })],
			parts: {
				'/app/world/start.ts': facts(
					['/app/media/cabin.glb'],
					[
						load('/app/world/start.ts', '/app/world/sounds.ts', { awaited: true, later: true, line: 9 }),
						load('/app/world/start.ts', '/app/world/porch.ts', { awaited: true, line: 4 }),
					],
				),
				'/app/world/sounds.ts': facts(['/app/media/knock.mp3'], [load('/app/world/sounds.ts', '/app/world/echo.ts')]),
				'/app/world/echo.ts': facts(['/app/media/echo.mp3']),
				'/app/world/porch.ts': facts(['/app/media/porch.glb']),
			},
			unnamed: [],
		},
	};
	const closures = [route('pages/world.tsrx', [['boot', 'boot', [step]]])];

	test('is listed with its step, but neither its files nor those of the parts it loads are fetched at idle', () => {
		const { parts, loaders, report } = build({ closures, steps });
		expect(report.parts.find((part) => part.part === 'world/sounds.ts')!.loadedBy).toEqual([
			{ route: 'pages/world.tsrx', step: 'boot', kind: 'boot', through: ['world/start.ts'] },
		]);
		const fileModules = new Map(
			['/app/media/cabin.glb', '/app/media/knock.mp3', '/app/media/echo.mp3', '/app/media/porch.glb'].map((id) => [
				id,
				{ source: display(id), fileName: `build/assets/${id.split('/').pop()}`, bytes: 10 },
			]),
		);
		const record = trackedFilesRecord({ fileModules, closures, partUses: partFileUses(loaders, parts), display })!;
		expect(routeIdleFiles(record, '/')['pages/world.tsrx']!.map(([href]) => href)).toEqual([
			'/build/assets/cabin.glb',
			'/build/assets/porch.glb',
		]);
		for (const source of ['media/knock.mp3', 'media/echo.mp3']) {
			const file = record.files.find((entry) => entry.file === source)!;
			expect(file.usedBy).toEqual([]);
			expect(file.fetched).toEqual({ '*': [FILE_FETCHED.importerRuns] });
		}
	});

	test('waiting on it there is a report line, while the start waiting on a part no first step asks for is a warning', () => {
		const { report } = build({ closures, steps });
		const waits = report.parts.find((part) => part.part === 'world/start.ts')!.waitsOn;
		expect(waits.find((wait) => wait.part === 'world/sounds.ts')!.diagnostic).toBeUndefined();
		expect(waits.find((wait) => wait.part === 'world/porch.ts')!.diagnostic).toMatchObject({ code: HIDDEN_WAIT_CODE });
	});

	test('a part the run loads directly is not later because code handed on also loads it', () => {
		const both: Record<string, StepParts> = {
			[step]: {
				...steps[step]!,
				loads: [...steps[step]!.loads, load(step, '/app/world/sounds.ts')],
			},
		};
		const { loaders } = build({ closures, steps: both });
		expect(loaders.get('/app/world/sounds.ts')).toEqual([
			{ route: 'pages/world.tsrx', step: 'boot', kind: 'boot', order: 0, through: [] },
		]);
		expect(loaders.get('/app/world/echo.ts')).toEqual([
			{ route: 'pages/world.tsrx', step: 'boot', kind: 'boot', order: 0, through: ['/app/world/sounds.ts'] },
		]);
	});
});

test('an app that loads no part has no report', () => {
	expect(build({ closures: [route('pages/index.tsrx', [['boot', 'boot', []]])], steps: {} }).report).toBeUndefined();
});
