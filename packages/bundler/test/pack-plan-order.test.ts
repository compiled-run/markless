import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { rolldown } from 'rolldown';
import { afterEach, expect, test, vi } from 'vitest';
import { nativePackingPlugins } from '../src/build/native-packing.ts';
import { compiledRecordsAsset } from '../src/build/compiled-records.ts';
import { COMPILED_RECORDS_PREFIX } from '../src/served-render-data.ts';
import * as planner from '../src/build/route-pack-groups.ts';

// What the planner weighs, and in which order, follows from the app alone: a later group is weighed against what earlier ones left.
vi.mock('../src/build/route-pack-groups.ts', { spy: true });
afterEach(() => vi.mocked(planner.planRoutePackGroups).mockClear());

async function plannedModules(root: string, lateFirst: boolean) {
	const names = ['a', 'b', 'c', 'd'];
	const page = `${root}/pages/index.tsrx?markless-route`;
	const sources: Record<string, string> = {
		[`${root}/entry.js`]: `export const page=()=>import(${JSON.stringify(page)});`,
		[page]: names.map((name) => `export const ${name}=()=>import(${JSON.stringify(`${root}/${name}.js`)});`).join(''),
		...Object.fromEntries(names.map((name) => [`${root}/${name}.js`, `export const at=${JSON.stringify(`${root}/${name}`)};`])),
	};
	const build = await rolldown({
		input: `${root}/entry.js`,
		plugins: [
			{
				name: 'memory',
				resolveId: (id) => (id in sources ? id : null),
				async load(id) {
					const at = names.findIndex((name) => id.endsWith(`/${name}.js`));
					if (at !== -1) await new Promise((done) => setTimeout(done, 20 * (lateFirst ? names.length - at : at)));
					return sources[id];
				},
			},
			...nativePackingPlugins(() => root),
		],
	});
	try {
		await build.generate({ format: 'es' });
	} finally {
		await build.close();
	}
	const { modules, compressedBytes } = vi.mocked(planner.planRoutePackGroups).mock.calls.at(-1)![0];
	const ids = [...modules.keys()];
	return { ids: ids.map((id) => id.replace(root, '')), bytes: await compressedBytes!(ids), sizes: ids.map((id) => modules.get(id)!.size) };
}

test('the pack planner sees the same modules in the same order and weight, whichever loads first and wherever the app is', async () => {
	const first = await plannedModules('/app', false);
	expect(first.ids).toHaveLength(6);
	expect(await plannedModules('/app', true)).toEqual(first);
	expect(await plannedModules('/another-longer-folder/7f3kQz/app', true)).toEqual(first);
});

test('the pack planner sees a workspace file and an app file that sit at one path below their own roots', async () => {
	const repo = await realpath(await mkdtemp(join(tmpdir(), 'markless-one-path-')));
	const root = `${repo}/apps/web`;
	const page = `${root}/pages/index.tsrx?markless-route`;
	const shared = [`${repo}/node_modules/dep/index.js`, `${root}/node_modules/dep/index.js`];
	const sources: Record<string, string> = {
		[`${root}/entry.js`]: `export const page=()=>import(${JSON.stringify(page)});`,
		[page]: shared.map((id, at) => `export {version as v${at}} from ${JSON.stringify(id)};`).join(''),
		[shared[0]!]: "export const version='1';",
		[shared[1]!]: "export const version='2';",
	};
	try {
		await mkdir(root, { recursive: true });
		await writeFile(`${repo}/pnpm-workspace.yaml`, '');
		const build = await rolldown({
			input: `${root}/entry.js`,
			plugins: [
				{ name: 'memory', resolveId: (id) => (id in sources ? id : null), load: (id) => sources[id] },
				...nativePackingPlugins(() => root),
			],
		});
		await build.generate({ format: 'es' });
		await build.close();
	} finally {
		await rm(repo, { recursive: true, force: true });
	}
	const { modules } = vi.mocked(planner.planRoutePackGroups).mock.calls.at(-1)![0];
	expect([...modules.keys()]).toEqual(expect.arrayContaining(shared));
});

test('the compiled records file reads the same whichever route loads first', () => {
	const id = (route: string) => `${COMPILED_RECORDS_PREFIX}${encodeURIComponent(route)}`;
	const routes = ['pages/a.tsrx', 'pages/b.tsrx'];
	const modules = new Map(
		routes.map((route) => [
			id(route),
			{ id: id(route), type: 'render-data-records', source: '', compiledRecords: [{ key: route, sets: [] }] } as const,
		]),
	);
	const text = (order: readonly string[]) =>
		JSON.stringify(compiledRecordsAsset({ getModuleIds: () => order.map(id) }, modules, () => true, '/app'));
	expect(text([...routes].reverse())).toBe(text(routes));
});
