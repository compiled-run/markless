// pnpm --filter @markless/mobile mac <app folder> [--shots <dir> --sizes <w>x<h>,... [--hover <x>,<y>]]: builds an app folder
// for a Mac window (the iOS host as a Mac Catalyst app, its plans reaching a Mac's window sizes and display ratios) and opens it.
// With --shots the app draws its window at each size into <dir> and quits (WindowShots in shells/ios/Shell.swift). An app whose
// app.json origin is the runner's app server has its api/ routes served from its web build while it runs, as on the phones.
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { startBuiltServer } from '../../../../scripts/test-utils/built-server.ts';
import { APP_SERVER_PORT } from '../../proofs/ladder.ts';
import { buildAppServer } from './app-server.ts';
import { exec } from './exec.ts';
import { buildIosShell } from './ios.ts';
import { PROOF_APP_NAME } from './proof-app.ts';
import { loadMacApp, readAppConfig, type ProofAssets } from './rung.ts';

const harness = import.meta.dirname;
const iosHost = resolve(harness, '..', 'adapters', 'ios');

/** Copies the Mac shell, adds the app's files to its resources and signs it ad hoc; returns the app's path. */
export function packMacApp(shellApp: string, assets: ProofAssets, workDir: string): Promise<string> {
	const app = join(workDir, `${PROOF_APP_NAME}.app`);
	rmSync(app, { recursive: true, force: true });
	cpSync(shellApp, app, { recursive: true });
	const resources = join(app, 'Contents', 'Resources');
	for (const [path, bytes] of assets) {
		mkdirSync(dirname(join(resources, path)), { recursive: true });
		writeFileSync(join(resources, path), bytes);
	}
	return exec('codesign', ['--force', '--sign', '-', app]).then(() => app);
}

/** Builds `appDir` for a Mac window and opens it; with `shots`, waits until it has drawn every size and quit. */
export async function runMacApp(
	appDir: string,
	options: { readonly shots?: string; readonly sizes?: string; readonly hover?: string } = {},
): Promise<string> {
	const [shell, assets] = await Promise.all([buildIosShell(iosHost, join(harness, 'shells', 'ios'), 'mac'), loadMacApp(appDir)]);
	const work = mkdtempSync(join(tmpdir(), `markless-mac-${basename(appDir)}-`));
	const app = await packMacApp(shell, assets, work);
	const served = readAppConfig(appDir).origin === `http://127.0.0.1:${APP_SERVER_PORT}`;
	const server = served
		? await buildAppServer(appDir, join(work, 'app-server')).then(() =>
				startBuiltServer(join(work, 'app-server', 'server', 'index.mjs'), {
					port: APP_SERVER_PORT,
					env: { PATH: process.env.PATH, HOST: '127.0.0.1' },
				}),
			)
		: undefined;
	const shots = options.shots === undefined ? [] : ['-markless-shots', resolve(options.shots), '-markless-sizes', options.sizes ?? ''];
	if (options.shots !== undefined) mkdirSync(resolve(options.shots), { recursive: true });
	const hover = options.hover === undefined ? [] : ['-markless-hover', options.hover];
	try {
		await exec('open', ['-n', ...(shots.length > 0 || server ? ['-W'] : []), app, '--args', ...shots, ...hover], { timeoutMs: 600_000 });
	} finally {
		await server?.close();
	}
	return app;
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	const option = (name: string) => {
		const at = args.indexOf(name);
		return at < 0 ? undefined : args.splice(at, 2)[1];
	};
	const shots = option('--shots');
	const sizes = option('--sizes');
	const hover = option('--hover');
	if (args.length !== 1) {
		console.error('usage: mac <app folder> [--shots <dir> --sizes <w>x<h>,... [--hover <x>,<y>]]');
		process.exit(2);
	}
	const app = await runMacApp(resolve(args[0]!), {
		...(shots === undefined ? {} : { shots }),
		...(sizes === undefined ? {} : { sizes }),
		...(hover === undefined ? {} : { hover }),
	});
	console.log(app);
}
