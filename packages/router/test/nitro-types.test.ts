import { execFile } from 'node:child_process';
import { promises as fs, readFileSync } from 'node:fs';
import { cp, mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { expect, onTestFinished, test } from 'vitest';
import { routeTypesOutputPath } from '../src/route-types.ts';
import { writeRouteTypes } from '../src/vite/route-typegen.ts';

const packageRoot = resolve(import.meta.dirname, '..');
const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'));
const nitroRoot = join(packageRoot, 'node_modules/nitro');

async function put(file: string, text: string) {
	await mkdir(dirname(file), { recursive: true });
	await writeFile(file, text);
}

async function link(target: string, path: string) {
	await mkdir(dirname(path), { recursive: true });
	await symlink(await realpath(target), path, 'dir');
}

/** The router package with only what the types of an API file need. */
async function putRouter(folder: string) {
	const { name, version, type, imports } = manifest;
	const exports = {
		'.': { types: './src/index.d.ts' },
		'./nitro-types': manifest.exports['./nitro-types'],
	};
	await put(join(folder, 'package.json'), JSON.stringify({ name, version, type, imports, exports }));
	await put(join(folder, 'src/index.d.ts'), 'export interface MarklessRouterGeneratedRoutes {}\n');
	await cp(join(packageRoot, 'src/nitro-types.d.ts'), join(folder, 'src/nitro-types.d.ts'));
}

async function putStore(store: string, app: string) {
	await putRouter(join(store, '@markless/router'));
	await link(nitroRoot, join(store, 'nitro'));
	await link(join(store, '@markless/router'), join(app, 'node_modules/@markless/router'));
}

const LAYOUTS: ReadonlyArray<readonly [string, (app: string, workspace: string) => Promise<void>]> = [
	['npm, Yarn and bun put every package beside the app', async (app) => {
		await putRouter(join(app, 'node_modules/@markless/router'));
		await link(nitroRoot, join(app, 'node_modules/nitro'));
	}],
	['npm keeps a second Nitro inside the router', async (app) => {
		await putRouter(join(app, 'node_modules/@markless/router'));
		await link(nitroRoot, join(app, 'node_modules/@markless/router/node_modules/nitro'));
	}],
	['a workspace puts the packages above the app', async (_app, workspace) => {
		await putRouter(join(workspace, 'node_modules/@markless/router'));
		await link(nitroRoot, join(workspace, 'node_modules/nitro'));
	}],
	['pnpm links from a store in the app', (app) =>
		putStore(join(app, 'node_modules/.pnpm/@markless+router/node_modules'), app)],
	['pnpm links from a store the machine shares', (app, workspace) =>
		putStore(join(workspace, 'store/@markless+router/node_modules'), app)],
];

const typeCheck = (app: string) =>
	new Promise<string>((done) => {
		const tsc = resolve(packageRoot, '../../node_modules/typescript/bin/tsc');
		execFile(process.execPath, [tsc, '-p', app, '--pretty', 'false'], { cwd: app }, (_error, output) =>
			done(output.trim()),
		);
	});

async function createApp(files: Readonly<Record<string, string>>, lay: (typeof LAYOUTS)[number][1]) {
	const workspace = await realpath(await mkdtemp(join(tmpdir(), 'markless-nitro-types-')));
	onTestFinished(() => rm(workspace, { recursive: true, force: true }));
	const app = join(workspace, 'app');
	const compilerOptions = {
		noEmit: true, strict: true, skipLibCheck: true, types: [],
		module: 'esnext', moduleResolution: 'bundler', target: 'esnext',
	};
	await put(join(app, 'tsconfig.json'), JSON.stringify({ compilerOptions, include: [routeTypesOutputPath, '**/*.ts'] }));
	for (const [path, text] of Object.entries(files)) await put(join(app, path), text);
	await lay(app, workspace);
	await writeRouteTypes(fs, app);
	return { app, routeTypes: readFileSync(join(app, routeTypesOutputPath), 'utf8') };
}

const NOTE = `import { defineHandler } from 'nitro';
import { useStorage } from 'nitro/storage';
import type { NitroConfig } from 'nitro/types';

export const config: NitroConfig = {};
export const wrong: number = useStorage<string>().getItem('note');
export default defineHandler(() => 'kept');
`;

test('an API file finds the types of Nitro however its packages are laid out, from the same generated file', async () => {
	const written = await Promise.all(
		LAYOUTS.map(async ([name, lay]) => {
			const { app, routeTypes } = await createApp({ 'pages/index.tsui': '', 'api/note.ts': NOTE }, lay);
			// Only the mistake: a module that is not found would be another error, or type `wrong` as anything.
			expect(await typeCheck(app), name).toBe(
				"api/note.ts(6,14): error TS2322: Type 'Promise<string | null>' is not assignable to type 'number'.",
			);
			return routeTypes;
		}),
	);
	expect(new Set(written).size).toBe(1);
	expect(written[0]).not.toContain('node_modules');
}, 60_000);

test('an app without API files has nothing about Nitro in its route types', async () => {
	const { routeTypes } = await createApp({ 'pages/index.tsui': '' }, LAYOUTS[0]![1]);
	expect(routeTypes).not.toContain('nitro');
});

test('every module Nitro has for code that runs on the server is passed on', () => {
	const { exports } = JSON.parse(readFileSync(join(nitroRoot, 'package.json'), 'utf8')) as {
		exports: Record<string, string>;
	};
	const forServerCode = Object.entries(exports)
		.filter(([path, file]) => file.startsWith('./dist/runtime/') && path !== './vite/runtime')
		.map(([path]) => path.replace('.', 'nitro'));
	const passedOn = [...readFileSync(join(packageRoot, 'src/nitro-types.d.ts'), 'utf8').matchAll(/^declare module '(.+)'/gm)];
	expect(passedOn.map(([, name]) => name).sort()).toEqual([...forServerCode, 'nitro/h3', 'nitro/types'].sort());
});
