// pnpm --filter @markless/mobile mac build <app or rung folder> --out <dir>: writes <dir>/<app>.app, the app as a Mac app (the iOS host
// as a Mac Catalyst app, its plans reaching a Mac's window sizes and display ratios), signed ad hoc and runnable with `open`.
// pnpm --filter @markless/mobile mac open <app folder> [--shots <dir> --sizes <w>x<h>,... [--hover <x>,<y>] [--click <x>,<y>]]: builds it and opens
// it. With --shots the app draws its window at each size into <dir> and quits (WindowShots in shells/ios/Shell.swift). An app
// whose app.json origin is the runner's app server has its api/ routes served from its web build while it runs, as on the phones.
// pnpm --filter @markless/mobile mac journey <rung or app folder> [--steps <file>] [--size <w>x<h>]: builds it, opens it and plays the
// steps of the folder's expected.json (or of --steps, a file holding `{ "steps": [...] }`) in the app (MacJourney in
// shells/ios/Shell.swift), printing each step's outcome; exits 1 when one fails.
// Arguments after `--` go to the app (`-markless-sweep`, ResizeSweep in shells/ios/Shell.swift).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { APP_SERVER_PORT, type LadderRung } from '../../proofs/ladder.ts';
import type { DeviceManifest } from '../permissions.ts';
import { buildAppServer } from './servers/app-server.ts';
import { startEchoServer } from './servers/echo-server.ts';
import { exec } from './exec.ts';
import { buildIosShell } from './ios/ios.ts';
import { MAC_JOURNEY_SIZE, macJourneyFiles, macSteps, type MacStepReport } from './ios/mac-journey.ts';
import { PROOF_APP_ID } from './proof-app.ts';
import { loadMacApp, readAppConfig, type ProofAssets } from './rung.ts';

const harness = import.meta.dirname;
const iosHost = resolve(harness, '..', 'adapters', 'ios');
const servedOrigin = `http://127.0.0.1:${APP_SERVER_PORT}`;

/** Whether the app's api/ routes are the runner's app server, which must run beside the app. */
export const macAppServed = (appDir: string): boolean => readAppConfig(appDir).origin === servedOrigin;

/**
 * Copies the Mac shell to `<outDir>/<name>.app`, adds the app's files to its resources, names it, adds the Info.plist entries its
 * device features need, and signs it ad hoc; returns the app's path.
 */
export async function packMacApp(
	shellApp: string,
	app: { readonly name: string; readonly assets: ProofAssets; readonly manifest: DeviceManifest },
	outDir: string,
): Promise<string> {
	const bundle = join(outDir, `${app.name}.app`);
	rmSync(bundle, { recursive: true, force: true });
	mkdirSync(outDir, { recursive: true });
	cpSync(shellApp, bundle, { recursive: true });
	const resources = join(bundle, 'Contents', 'Resources');
	for (const [path, bytes] of app.assets) {
		mkdirSync(dirname(join(resources, path)), { recursive: true });
		writeFileSync(join(resources, path), bytes);
	}
	const plist = join(bundle, 'Contents', 'Info.plist');
	// Its own bundle id: each app keeps its own window place and data.
	const id = `${PROOF_APP_ID}.${app.name.replace(/[^A-Za-z0-9-]/g, '-')}`;
	for (const [key, text] of [['CFBundleIdentifier', id], ['CFBundleName', app.name], ['CFBundleDisplayName', app.name]])
		await exec('plutil', ['-replace', key, '-string', text, plist]);
	for (const { key, text } of app.manifest.ios) await exec('plutil', ['-replace', key, '-string', text, plist]);
	await exec('codesign', ['--force', '--sign', '-', bundle]);
	return bundle;
}

/** Builds `appDir` as a Mac app in `outDir`, its api/ routes at `origin` when given; returns the app's path. */
export async function buildMacApp(appDir: string, outDir: string, origin?: string): Promise<string> {
	const [shell, app] = await Promise.all([buildIosShell(iosHost, join(harness, 'shells', 'ios'), 'mac'), loadMacApp(appDir, origin)]);
	return packMacApp(shell, { name: basename(appDir), ...app }, outDir);
}

/** Builds `appDir` as a Mac app and opens it; with `shots`, waits until it has drawn every size and quit. */
export async function openMacApp(
	appDir: string,
	options: {
		readonly shots?: string;
		readonly sizes?: string;
		readonly hover?: string;
		readonly click?: string;
		readonly appArguments?: readonly string[];
	} = {},
): Promise<string> {
	const work = mkdtempSync(join(tmpdir(), `markless-mac-${basename(appDir)}-`));
	// A port of its own, so a phone runner's app server on the same machine keeps the runner's port.
	const server = macAppServed(appDir)
		? await buildAppServer(appDir, join(work, 'app-server')).then(() =>
				startBuiltServer(join(work, 'app-server', 'server', 'index.mjs'), { env: { PATH: process.env.PATH, HOST: '127.0.0.1' } }),
			)
		: undefined;
	let app: string;
	try {
		app = await buildMacApp(appDir, work, server && `http://127.0.0.1:${new URL(server.origin).port}`);
	} catch (error) {
		await server?.close();
		throw error;
	}
	const shots = options.shots === undefined ? [] : ['-markless-shots', resolve(options.shots), '-markless-sizes', options.sizes ?? ''];
	if (options.shots !== undefined) mkdirSync(resolve(options.shots), { recursive: true });
	const hover = [
		...(options.hover === undefined ? [] : ['-markless-hover', options.hover]),
		...(options.click === undefined ? [] : ['-markless-click', options.click]),
	];
	const passed = options.appArguments ?? [];
	try {
		await exec('open', ['-n', ...(shots.length > 0 || passed.length > 0 || server ? ['-W'] : []), app, '--args', ...shots, ...hover, ...passed], {
			timeoutMs: 1_800_000,
		});
	} finally {
		await server?.close();
	}
	return app;
}

/**
 * Builds `dir` as a Mac app, opens it and plays a journey in it: `stepsFile`'s steps, else those of the folder's expected.json.
 * Runs the echo server meanwhile for a rung that names it. Returns how many steps it has, and each one's outcome up to the first
 * that failed.
 */
export async function runMacJourney(
	dir: string,
	options: { readonly stepsFile?: string; readonly size?: { readonly width: number; readonly height: number } } = {},
): Promise<{ readonly steps: number; readonly reports: MacStepReport[] }> {
	const file = options.stepsFile ?? join(dir, 'expected.json');
	if (!existsSync(file)) throw new Error(`${dir} has no expected.json; name the journey's steps with --steps`);
	const rung = JSON.parse(readFileSync(file, 'utf8')) as LadderRung;
	const steps = macSteps(rung, readAppConfig(dir));
	const files = macJourneyFiles(steps, options.size ?? MAC_JOURNEY_SIZE);
	const echo = rung.server === 'echo' ? await startEchoServer() : undefined;
	try {
		await openMacApp(dir, { appArguments: [...files.arguments, ...(rung.start ? ['-route', rung.start] : [])] });
		return { steps: steps.length, reports: files.read() };
	} finally {
		await echo?.close();
		files.remove();
	}
}

const usage = `usage: mac build <app folder> --out <dir>
       mac open <app folder> [--shots <dir> --sizes <w>x<h>,... [--hover <x>,<y>] [--click <x>,<y>]] [-- <app arguments>]
       mac journey <rung or app folder> [--steps <file>] [--size <w>x<h>]`;

if (import.meta.main) {
	const [command, ...rest] = process.argv.slice(2);
	const split = rest.indexOf('--');
	const args = split < 0 ? rest : rest.slice(0, split);
	const appArguments = split < 0 ? [] : rest.slice(split + 1);
	const option = (name: string) => {
		const at = args.indexOf(name);
		return at < 0 ? undefined : args.splice(at, 2)[1];
	};
	const out = option('--out');
	const shots = option('--shots');
	const sizes = option('--sizes');
	const hover = option('--hover');
	const click = option('--click');
	const steps = option('--steps');
	const size = option('--size')?.split('x').map(Number);
	if (
		args.length !== 1 ||
		!(command === 'open' || command === 'journey' || (command === 'build' && out !== undefined)) ||
		(size !== undefined && (size.length !== 2 || !size.every((n) => n > 0)))
	) {
		console.error(usage);
		process.exit(2);
	}
	const appDir = resolve(args[0]!);
	if (command === 'journey') {
		const { steps: all, reports } = await runMacJourney(appDir, {
			...(steps === undefined ? {} : { stepsFile: resolve(steps) }),
			...(size === undefined ? {} : { size: { width: size[0]!, height: size[1]! } }),
		});
		for (const report of reports)
			console.log(`${report.passed ? 'pass' : 'FAIL'} step ${report.step}${report.passed ? '' : `: ${report.failures.join('; ')}`}`);
		const passed = reports.length === all && reports.every((report) => report.passed);
		console.log(passed ? `journey passed on the Mac (${all} steps)` : `journey failed on the Mac (${reports.filter((r) => r.passed).length} of ${all} steps passed)`);
		process.exit(passed ? 0 : 1);
	} else if (command === 'build') {
		const app = await buildMacApp(appDir, resolve(out!));
		console.log(app);
		if (macAppServed(appDir))
			console.log(`its api/ routes are the app server at ${servedOrigin}: \`mac open\` serves them while it runs`);
	} else {
		console.log(
			await openMacApp(appDir, {
				...(shots === undefined ? {} : { shots }),
				...(sizes === undefined ? {} : { sizes }),
				...(hover === undefined ? {} : { hover }),
				...(click === undefined ? {} : { click }),
				appArguments,
			}),
		);
	}
}
