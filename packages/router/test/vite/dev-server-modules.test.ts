import { EvaluatedModules, ModuleRunner } from 'vite/module-runner';
import { afterEach, describe, expect, test } from 'vitest';
import { devServerModulesSource } from '../../src/vite/nitro-dev-server-modules.ts';

// Vite's own module runner, as Nitro's dev worker holds it, over a server that hands out one module.

type Opened = { readonly id: number; closed: number };
type World = { opened: Opened[]; started: (() => void)[]; gates: Promise<void>[]; endings: Promise<void>[] };
type Dev = { disposeReplacedModules(runner: ModuleRunner): void };

const world = globalThis as unknown as { __resources?: World };
let evaluations = 0;
// Each call evaluates the module again, as Nitro's worker does when a reload drops every evaluation.
const evaluate = async () =>
	(await import(
		`data:text/javascript,${encodeURIComponent(`${devServerModulesSource}// ${++evaluations}`)}`
	)) as Dev;
const { disposeReplacedModules } = await evaluate();

afterEach(() => {
	delete world.__resources;
});

// Opens a resource, waits where a module with a top-level await would, then says how to close it.
const resource = `const world = globalThis.__resources;
const own = { id: world.opened.length + 1, closed: 0 };
world.opened.push(own);
world.started.shift()?.();
await world.gates.shift();
__vite_ssr_import_meta__.hot.dispose(() => { own.closed++; });
await world.endings.shift();
__vite_ssr_exportName__('id', () => own.id);`;

function devServer() {
	world.__resources = { opened: [], started: [], gates: [], endings: [] };
	const evaluatedModules = new EvaluatedModules();
	let changed = false;
	const runner = new ModuleRunner({
		evaluatedModules,
		sourcemapInterceptor: false,
		transport: {
			connect: () => {},
			send: () => {},
			invoke: async (payload) => {
				const { name, data } = payload.data as { name: string; data: [string, unknown, { cached?: boolean }?] };
				if (name === 'getBuiltins') return { result: [] };
				if (data[2]?.cached && !changed) return { result: { cache: true } };
				const invalidate = changed;
				changed = false;
				return { result: { code: resource, file: '/resource.ts', id: '/resource.ts', url: data[0], invalidate } };
			},
		},
	});
	disposeReplacedModules(runner);
	return {
		load: async () => ((await runner.import('/resource.ts')) as { id: number }).id,
		// The next request fetches the edited module, as one racing the worker's reload does.
		edit: () => void (changed = true),
		// The worker's reload drops the module first.
		reload: () => {
			for (const module of evaluatedModules.getModulesByFile('/resource.ts') ?? []) evaluatedModules.invalidateModule(module);
		},
		reloadAll: () => evaluatedModules.clear(),
		// Holds the next run of the module before it says how to close.
		hold: () => {
			let release!: () => void;
			world.__resources!.gates.push(new Promise((done) => (release = done)));
			const started = new Promise<void>((done) => world.__resources!.started.push(done));
			return { release, started };
		},
		// Holds the next run of the module after it said how to close.
		holdEnd: () => {
			let release!: () => void;
			world.__resources!.endings.push(new Promise((done) => (release = done)));
			return release;
		},
		watchAgain: async () => (await evaluate()).disposeReplacedModules(runner),
		closed: () => world.__resources!.opened.map(({ closed }) => closed),
	};
}

describe('a dev edit closes what the server module it replaces opened', () => {
	test('a module at rest is closed once, before it runs again', async () => {
		const dev = devServer();
		expect(await dev.load()).toBe(1);
		dev.reload();
		expect(await dev.load()).toBe(2);
		expect(dev.closed()).toEqual([1, 0]);
		dev.edit();
		expect(await dev.load()).toBe(3);
		expect(dev.closed()).toEqual([1, 1, 0]);
	});

	test.each([
		['a request that fetches the edit', (dev: ReturnType<typeof devServer>) => dev.edit()],
		['the worker reloading the file', (dev: ReturnType<typeof devServer>) => dev.reload()],
		['the worker reloading everything', (dev: ReturnType<typeof devServer>) => dev.reloadAll()],
	])('a run still starting is closed once it has started, replaced by %s', async (_, replace) => {
		for (const order of ['old ends first', 'new ends first']) {
			const dev = devServer();
			const old = dev.hold();
			const first = dev.load();
			await old.started;
			replace(dev);
			const next = dev.hold();
			const second = dev.load();
			await next.started;
			for (const run of order === 'old ends first' ? [old, next] : [next, old]) run.release();
			expect(await Promise.all([first, second])).toEqual([1, 2]);
			await expect.poll(dev.closed, order).toEqual([1, 0]);
			dev.reload();
			expect(await dev.load()).toBe(3);
			expect(dev.closed()).toEqual([1, 1, 0]);
		}
	});

	test('a module is closed once after a reload evaluated this module again', async () => {
		const dev = devServer();
		expect(await dev.load()).toBe(1);
		await dev.watchAgain();
		for (const id of [2, 3]) {
			dev.reload();
			expect(await dev.load()).toBe(id);
		}
		expect(dev.closed()).toEqual([1, 1, 0]);
	});

	test('a run that said how to close but has not ended is closed once when everything reloads', async () => {
		const dev = devServer();
		const end = dev.holdEnd();
		const first = dev.load();
		await expect.poll(() => world.__resources!.opened.length).toBe(1);
		dev.reloadAll();
		expect(await dev.load()).toBe(2);
		end();
		expect(await first).toBe(1);
		await expect.poll(dev.closed).toEqual([1, 0]);
	});
});
