import { expect, test } from 'vitest';
import { createProjectGraph } from '../../packages/analyzer/test-support/project-graph.ts';
import {
	checkLibraryReferences,
	deniedLibraryOf,
	findLibraryReferences,
	productionPackageDirs,
	type ProductionPackage,
} from './library-neutral.ts';
import denied from './denied-libraries.json' with { type: 'json' };

const engine = { dir: 'packages/engine', manifest: { name: '@markless/engine' } };

async function findings(
	files: Record<string, string>,
	packages: readonly ProductionPackage[] = [engine],
) {
	const graph = await createProjectGraph({
		files: new Map(Object.entries(files)),
		tracked: new Set(Object.keys(files)),
		packages: [],
	});
	return findLibraryReferences(graph, packages, denied).map(({ kind, file, value }) => ({
		kind,
		file,
		value,
	}));
}

test('the production package list comes from the rule line in .ruler/AGENTS.md', () => {
	expect(
		productionPackageDirs(
			'# Rules\nProduction package folders: `packages/web`, and `packages/core`.\n',
		),
	).toEqual(['packages/web', 'packages/core']);
	expect(() => productionPackageDirs('# Rules\n')).toThrow(/Production package folders/);
});

test('a denied entry matches the package a specifier names, scopes and families included', () => {
	expect(deniedLibraryOf('three', denied)).toBe('three');
	expect(deniedLibraryOf('three/addons/loaders/GLTFLoader.js', denied)).toBe('three');
	expect(deniedLibraryOf('@babylonjs/core/Meshes', denied)).toBe('@babylonjs/*');
	expect(deniedLibraryOf('d3-scale', denied)).toBe('d3-*');
	expect(deniedLibraryOf('threejs-helpers', denied)).toBeNull();
	expect(deniedLibraryOf('reactive', denied)).toBeNull();
	expect(deniedLibraryOf('prefers-reduced-motion', denied)).toBeNull();
	expect(deniedLibraryOf('three meshes', denied)).toBeNull();
});

test('a shipped dependency on a library fails, a dev dependency does not', async () => {
	const pkg = {
		dir: 'packages/engine',
		manifest: {
			dependencies: { pathe: '^2.0.0', gsap: '^3.12.0' },
			peerDependencies: { 'chart.js': '^4.0.0' },
			optionalDependencies: { scene: 'npm:@babylonjs/core@^8.0.0' },
			devDependencies: { three: '^0.180.0' },
		},
	};
	expect(await findings({}, [pkg as ProductionPackage])).toEqual([
		{ kind: 'dependency', file: 'packages/engine/package.json', value: 'gsap' },
		{ kind: 'dependency', file: 'packages/engine/package.json', value: 'chart.js' },
		{ kind: 'dependency', file: 'packages/engine/package.json', value: 'scene' },
	]);
});

test('an import of a library from shipped code fails, whether static, dynamic, required, type-only or re-exported', async () => {
	expect(
		await findings({
			'packages/engine/src/static.ts':
				"import { Mesh } from 'three';\nexport const mesh = new Mesh();\n",
			'packages/engine/src/dynamic.ts': "export const load = () => import('maplibre-gl');\n",
			'packages/engine/src/required.cjs': "module.exports = require('leaflet');\n",
			'packages/engine/src/typed.ts':
				"import type { Scene } from '@babylonjs/core';\nexport type S = Scene;\n",
			'packages/engine/src/barrel.ts':
				"export * from 'd3-scale';\nexport { animate } from 'animejs';\n",
		}),
	).toEqual([
		{ kind: 'import', file: 'packages/engine/src/barrel.ts', value: 'd3-scale' },
		{ kind: 'import', file: 'packages/engine/src/barrel.ts', value: 'animejs' },
		{ kind: 'import', file: 'packages/engine/src/dynamic.ts', value: 'maplibre-gl' },
		{ kind: 'import', file: 'packages/engine/src/required.cjs', value: 'leaflet' },
		{ kind: 'import', file: 'packages/engine/src/static.ts', value: 'three' },
		{ kind: 'import', file: 'packages/engine/src/typed.ts', value: '@babylonjs/core' },
	]);
});

test('a string that names a library in shipped code fails, so a check on a module id is caught without an import', async () => {
	expect(
		await findings({
			'packages/engine/src/detect.ts': [
				"export const isThree = (id: string) => id === 'three' || id.startsWith('three/');",
				'export const chunk = (name: string) => `@react-three/${name}`;',
				"export const label = 'three meshes';",
			].join('\n'),
		}),
	).toEqual([
		{ kind: 'name', file: 'packages/engine/src/detect.ts', value: 'three' },
		{ kind: 'name', file: 'packages/engine/src/detect.ts', value: 'three/' },
		{ kind: 'name', file: 'packages/engine/src/detect.ts', value: '@react-three/' },
	]);
});

test('tests, fixtures and code outside the production packages may use libraries', async () => {
	expect(
		await findings({
			'packages/engine/test/scene.test.ts':
				"import * as THREE from 'three';\nexport { THREE };\n",
			'packages/engine/src/scene.test.ts': "import 'gsap';\n",
			'packages/engine/fixtures/app/main.ts': "import 'chart.js';\n",
			'packages/engine/src/test-support/fake.ts': "export const id = 'three';\n",
			'demos/game/src/main.ts': "import * as THREE from 'three';\nexport { THREE };\n",
			'packages/engine/src/ordinary.ts':
				"import { join } from 'pathe';\nexport const at = join('a', 'b');\n",
		}),
	).toEqual([]);
});

test('the allowlist keeps a finding only with a reason, and an entry that matches nothing fails', () => {
	const found = [
		{
			kind: 'name',
			file: 'packages/engine/src/a.ts',
			value: 'vue',
			library: 'vue',
			detail: '',
		},
		{
			kind: 'name',
			file: 'packages/engine/src/b.ts',
			value: 'react',
			library: 'react',
			detail: '',
		},
	] as const;
	const result = checkLibraryReferences(found, [
		{
			kind: 'name',
			file: 'packages/engine/src/a.ts',
			value: 'vue',
			reason: 'a file extension, not the library',
		},
		{ kind: 'name', file: 'packages/engine/src/b.ts', value: 'react', reason: ' ' },
		{
			kind: 'import',
			file: 'packages/engine/src/gone.ts',
			value: 'three',
			reason: 'was a migration source',
		},
	]);
	expect(result.violations).toEqual([]);
	expect(result.unexplained.map((entry) => entry.value)).toEqual(['react']);
	expect(result.stale.map((entry) => entry.value)).toEqual(['three']);
});
