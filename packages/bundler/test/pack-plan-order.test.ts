import { rolldown } from 'rolldown';
import { afterEach, expect, test, vi } from 'vitest';
import { nativePackingPlugins } from '../src/build/native-packing.ts';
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
	return { ids: ids.map((id) => id.replace(root, '')), bytes: compressedBytes!(ids), sizes: ids.map((id) => modules.get(id)!.size) };
}

test('the pack planner sees the same modules in the same order and weight, whichever loads first and wherever the app is', async () => {
	const first = await plannedModules('/app', false);
	expect(first.ids).toHaveLength(6);
	expect(await plannedModules('/app', true)).toEqual(first);
	expect(await plannedModules('/another-longer-folder/7f3kQz/app', true)).toEqual(first);
});
