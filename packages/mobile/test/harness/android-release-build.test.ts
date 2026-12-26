import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';

const scratch = mkdtempSync(join(tmpdir(), 'android-release-build-'));
const dragon = join(scratch, 'dragon');
const commands: Array<{ command: string; args: ReadonlyArray<string> }> = [];

vi.mock('../../src/harness/exec.ts', () => ({
	exec: async (command: string, args: ReadonlyArray<string>) => {
		commands.push({ command, args });
		return { code: 0, stdout: '', stderr: '' };
	},
}));
// The folder list is read once: compilesAhead reads it on every call, and this file calls it once per rung.
vi.mock('../../proofs/ladder.ts', async (importOriginal) => {
	const ladder = await importOriginal<typeof import('../../proofs/ladder.ts')>();
	const folders = ladder.allRungFolders();
	return { ...ladder, allRungFolders: () => [...folders] };
});
vi.mock('../../src/style/export.ts', () => ({ dragonDir: () => dragon, assertDragonPin: () => {} }));
vi.mock('../../src/harness/android/libraries.ts', () => ({
	androidLibraries: async () => ({ jars: [], resources: [], rPackages: [], key: 'libraries' }),
}));

const { buildAndroidShell, compilesAhead, installProofApk } = await import('../../src/harness/android/android.ts');
const { PROOF_APP_ID } = await import('../../src/harness/proof-app.ts');
const { allRungFolders } = await import('../../proofs/ladder.ts');
const appsDir = join(import.meta.dirname, '../../apps');

const write = (path: string, text = '') => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, text);
};
const kotlinGenerated = join(dragon, 'packages/layout/generated/kotlin');
write(join(kotlinGenerated, 'src/main/kotlin/dev/dragon/layout/Box.kt'));
write(join(kotlinGenerated, 'harness/dev/dragon/layout/Harness.kt'));
write(join(kotlinGenerated, 'harness/dev/dragon/layout/Host.kt'));
write(join(dragon, 'packages/text-shaper/kotlin/src/dev/dragon/text/DragonHB.kt'));
write(join(scratch, 'android/src/Host.kt'));
write(join(scratch, 'android-shell/Shell.kt'));
process.env.MARKLESS_PROOF_CACHE = join(scratch, 'cache');
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
beforeEach(() => {
	commands.length = 0;
});

const tools = {
	sdk: '/sdk',
	adb: '/sdk/adb',
	emulator: '/sdk/emulator',
	avdmanager: '/sdk/avdmanager',
	buildTools: '/sdk/build-tools',
	androidJar: '/sdk/android.jar',
	kotlinStdlib: '/sdk/kotlin-stdlib.jar',
	systemImage: 'image',
};

describe('the Android app is built as a release ships it', () => {
	test('the shell is dexed for release', async () => {
		await buildAndroidShell(tools, join(scratch, 'android/src'), join(scratch, 'android-shell'));
		const d8 = commands.filter((run) => run.command.endsWith('/d8'));
		expect(d8).toHaveLength(1);
		expect(d8[0]!.args).toContain('--release');
	});

	const installed = async (compileAhead: boolean) => {
		const shell = { dex: [], libraryResources: [], rPackages: [], ids: join(scratch, 'ids.txt') };
		const emulator = { serial: 'emulator-1', avd: 'avd', bootedHere: false };
		await installProofApk(tools, emulator, shell, new Map(), { ios: [], android: [] }, join(scratch, 'apk'), compileAhead);
		const adb = commands.filter((run) => run.command === tools.adb).map((run) => run.args.join(' '));
		const install = adb.findIndex((args) => args.includes('install --no-incremental'));
		expect(install).toBeGreaterThanOrEqual(0);
		return adb.slice(install + 1);
	};

	test('an app compiled ahead of time is compiled right after its install', async () => {
		expect(await installed(true)).toEqual([`-s emulator-1 shell cmd package compile -m speed -f ${PROOF_APP_ID}`]);
	});

	test('an app not compiled ahead of time runs as installed', async () => {
		expect(await installed(false)).toEqual([]);
	});
});

describe('which rungs are compiled ahead of time', () => {
	const ladderRungs = allRungFolders();
	const appJourneys = readdirSync(appsDir, { withFileTypes: true })
		.filter((entry) => entry.isDirectory() && existsSync(join(appsDir, entry.name, 'expected.json')))
		.map((entry) => entry.name);

	test('by default the app journeys are, whose launch is measured, and no ladder rung is', () => {
		expect(ladderRungs.length).toBeGreaterThan(0);
		expect(appJourneys.length).toBeGreaterThan(0);
		for (const rung of ladderRungs) expect(compilesAhead(rung, 'journeys'), rung).toBe(false);
		for (const app of appJourneys) expect(compilesAhead(app, 'journeys'), app).toBe(true);
	});

	test('always and never override the default for every rung', () => {
		for (const rung of [ladderRungs[0]!, appJourneys[0]!]) {
			expect(compilesAhead(rung, 'always')).toBe(true);
			expect(compilesAhead(rung, 'never')).toBe(false);
		}
	});

	test('any other setting is refused', () => {
		expect(() => compilesAhead(appJourneys[0]!, 'apps')).toThrow(/journeys, always or never/);
	});
});
