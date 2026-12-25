import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { readFile, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { machinePathRoots } from '../src/build/machine-paths.ts';
import { appIdentity, learnModuleId, learnModuleIds, moduleIdFor, sourceForModuleId } from '../src/module-id.ts';

const readText = (path: string) => readFile(path, 'utf8').catch(() => undefined);

let lookups = 0;
const learn = (root: string) =>
	learnModuleIds(
		root,
		async (path) => {
			lookups++;
			return realpath(path).catch(() => undefined);
		},
		readText,
	);

// The id every compiled artifact spells a module by. Root-relative so a build
// carries no machine path; a dependency reachable as `root/node_modules/<pkg>`
// collapses to that spelling so the pnpm store layout does not leak either.

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'markless-module-id-')));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const root = join(scratch, 'site');
const store = join(root, 'node_modules/.pnpm');
const linkedPackage = join(store, '@acme+ui@1.0.0/node_modules/@acme/ui');
const transitivePackage = join(store, 'deep@2.0.0/node_modules/deep');
const workspacePackage = join(scratch, 'packages/kit');

function file(path: string) {
	mkdirSync(join(path, '..'), { recursive: true });
	writeFileSync(path, '', 'utf8');
	return path;
}

file(join(root, 'src/pages/index.tsrx'));
file(join(linkedPackage, 'src/box.tsrx'));
file(join(transitivePackage, 'index.tsrx'));
file(join(workspacePackage, 'src/kit.tsrx'));
mkdirSync(join(root, 'node_modules/@acme'), { recursive: true });
mkdirSync(join(root, 'node_modules/@ws'), { recursive: true });
symlinkSync(linkedPackage, join(root, 'node_modules/@acme/ui'));
symlinkSync(workspacePackage, join(root, 'node_modules/@ws/kit'));

function manifest(folder: string, name: string, dependencies: string[] = []) {
	mkdirSync(folder, { recursive: true });
	const wanted = Object.fromEntries(dependencies.map((dependency) => [dependency, '*']));
	writeFileSync(join(folder, 'package.json'), JSON.stringify({ name, dependencies: wanted }));
}

manifest(root, 'site', ['@acme/ui', '@ws/kit', 'not-installed']);
manifest(linkedPackage, '@acme/ui', ['deep']);
manifest(transitivePackage, 'deep');
manifest(workspacePackage, '@ws/kit');
writeFileSync(join(scratch, 'pnpm-workspace.yaml'), '');

beforeAll(() => learn(root));

test('a file under the root is spelled relative to it', () => {
	expect(moduleIdFor(join(root, 'src/pages/index.tsrx'), root)).toBe('src/pages/index.tsrx');
});

test('a dependency linked from root/node_modules is spelled through that link', () => {
	expect(moduleIdFor(join(linkedPackage, 'src/box.tsrx'), root)).toBe(
		'node_modules/@acme/ui/src/box.tsrx',
	);
	expect(moduleIdFor(join(workspacePackage, 'src/kit.tsrx'), root)).toBe(
		'node_modules/@ws/kit/src/kit.tsrx',
	);
});

test('a dependency with no top-level link keeps its root-relative spelling', () => {
	expect(moduleIdFor(join(transitivePackage, 'index.tsrx'), root)).toBe(
		'node_modules/.pnpm/deep@2.0.0/node_modules/deep/index.tsrx',
	);
});

test('without a root, or for an id that is not a file path, the filename is the id', () => {
	const absolute = join(root, 'src/pages/index.tsrx');
	expect(moduleIdFor(absolute, undefined)).toBe(absolute);
	expect(moduleIdFor('virtual:markless-router/routes', root)).toBe(
		'virtual:markless-router/routes',
	);
});

test('a module id reads back to the file the bundler resolved', () => {
	expect(sourceForModuleId('src/pages/index.tsrx', root)).toBe(
		join(root, 'src/pages/index.tsrx'),
	);
	expect(sourceForModuleId('node_modules/@acme/ui/src/box.tsrx', root)).toBe(
		join(linkedPackage, 'src/box.tsrx'),
	);
	const absolute = join(root, 'src/pages/index.tsrx');
	expect(sourceForModuleId(absolute, root)).toBe(absolute);
	expect(sourceForModuleId(absolute, undefined)).toBe(absolute);
});

test('the machine is asked once, before the first id is spelled', async () => {
	// The interaction-closures asset spells a module once per handler that reaches it: millions of calls on a docs site.
	lookups = 0;
	await learn(root);
	for (let call = 0; call < 1_000; call++)
		moduleIdFor(join(linkedPackage, `src/part-${call}.tsrx`), root);
	expect(lookups).toBe(0);
});

test('a root spelled through a link reads the same ids, and both spellings are machine paths', async () => {
	const alias = join(scratch, 'alias');
	symlinkSync(root, alias);
	await learn(alias);
	expect(moduleIdFor(join(linkedPackage, 'src/box.tsrx'), alias)).toBe(
		'node_modules/@acme/ui/src/box.tsrx',
	);
	expect(machinePathRoots(alias).sort()).toEqual([scratch, alias, root].sort());
});

test('a file outside the checkout is spelled by its link, else by the package that holds it', async () => {
	const elsewhere = realpathSync(mkdtempSync(join(tmpdir(), 'markless-elsewhere-')));
	const app = join(elsewhere, 'app');
	const kit = join(elsewhere, 'kit-1.0');
	const unlinked = join(elsewhere, 'widgets/src/dial.tsrx');
	manifest(app, 'app', ['kit']);
	manifest(kit, '@acme/kit');
	manifest(join(elsewhere, 'widgets'), '@acme/widgets');
	mkdirSync(join(app, 'node_modules'));
	symlinkSync(kit, join(app, 'node_modules/kit'));
	await learn(app);
	expect(moduleIdFor(join(kit, 'src/a.tsrx'), app)).toBe('node_modules/kit/src/a.tsrx');
	await learnModuleId(unlinked, app, readText);
	expect(moduleIdFor(unlinked, app)).toBe('node_modules/@acme/widgets/src/dial.tsrx');
	expect(learnModuleId(unlinked, app, readText)).toBeUndefined();
	expect(learnModuleId(join(app, 'src/page.tsrx'), app, readText)).toBeUndefined();
	rmSync(elsewhere, { recursive: true, force: true });
});

test('an app is named by its package name and a base other than /', async () => {
	const named = join(scratch, 'named-app');
	manifest(named, '@acme/shop');
	await learn(named);
	await learn(join(scratch, 'no-package'));
	expect(appIdentity(named, '/')).toBe('@acme/shop');
	expect(appIdentity(named, '/shop/')).toBe('@acme/shop\0/shop/');
	expect(appIdentity(join(scratch, 'no-package'), '/')).toBe('');
	expect(appIdentity(join(scratch, 'no-package'), '/shop/')).toBe('/shop/');
});
