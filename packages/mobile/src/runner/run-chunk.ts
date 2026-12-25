#!/usr/bin/env node
// One chunk on one phone, started by the runner through the machine queue: build (or reuse) the shell around the job's
// host, run the host's own tests (remembered per source set), then install and run each rung's flow.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { buildAndroidShell, compilesAhead, emulatorAnswers, installProofApk } from '../harness/android/android.ts';
import { iosHostTests, androidHostTests, describeHostTests } from '../harness/checks/host-tests.ts';
import { exec } from '../harness/exec.ts';
import { buildIosShell, installProofApp } from '../harness/ios/ios.ts';
import { showOnScreenKeyboard, simctl, SimulatorStuck } from '../harness/ios/simctl.ts';
import { runFlow } from '../harness/maestro.ts';
import { backMenuLine } from '../harness/report.ts';
import type { ProofPlatform } from '../harness/proof-app.ts';
import { hostCountsReader, speedVerdict } from '../harness/checks/speed-budget.ts';
import { androidTools, type AndroidTools, cacheRoot } from '../harness/tools.ts';
import { SERVER_PORTS } from '../../proofs/ladder.ts';
import { dragonDir } from '../style/export.ts';
import { type BundledRung, readAssets } from './bundle.ts';
import { recordOwnChunkGroup } from './chunk-temp.ts';
import {
	bundleMobile,
	bundleRung,
	chunkFile,
	chunkResultFile,
	type Chunk,
	type JobSpec,
	readJson,
	type RungResult,
	screenshotsDir,
	writeJson,
} from './store.ts';

const [job, chunkName, device, reinstall] = process.argv.slice(2);
if (!job || !chunkName || !device)
	throw new Error('usage: run-chunk.ts <job dir> <chunk> <device> [reinstall-driver]');
recordOwnChunkGroup();
const spec = readJson<JobSpec>(join(job, 'job.json'))!;
// The shells take Dragon's engine from the checkout the job's styles were compiled with, as long as it has not moved since.
if (spec.dragon) {
	const head = execFileSync('git', ['-C', spec.dragon.dir, 'rev-parse', 'HEAD'], {
		encoding: 'utf8',
	}).trim();
	if (head !== spec.dragon.commit)
		throw new Error(
			`the job's Dragon checkout ${spec.dragon.dir} moved from ${spec.dragon.commit} to ${head} after the submit; submit again`,
		);
	process.env.MARKLESS_DRAGON_DIR = spec.dragon.dir;
	if (spec.dragon.zig) process.env.MARKLESS_ZIG = spec.dragon.zig;
}
const chunk = readJson<Chunk>(chunkFile(job, chunkName))!;
const platform: ProofPlatform = chunk.platform;
const mobile = bundleMobile(job);
const hostRoot =
	spec.host === 'stub'
		? join(mobile, 'src', 'harness', 'stub-host')
		: join(mobile, 'src', 'adapters');
const shells = join(mobile, 'src', 'harness', 'shells');
const answersWithin = async (tools: AndroidTools, serial: string, limit: number) => {
	for (let waited = 0; waited < limit; waited += 5) {
		if (await emulatorAnswers(tools, serial)) return true;
		await new Promise((resolve) => setTimeout(resolve, 5000));
	}
	return false;
};
const seconds = (since: number) => (performance.now() - since) / 1000;

const results: RungResult[] = [];
const fail = (name: string, action: string, message: string): RungResult => ({
	name,
	failure: { step: -1, action, role: 'unknown', message },
	installSeconds: 0,
	flowSeconds: 0,
});

mkdirSync(join(cacheRoot(), 'runs'), { recursive: true });
const work = mkdtempSync(join(cacheRoot(), 'runs', 'chunk-'));
try {
	const started = performance.now();
	const tools = platform === 'android' ? await androidTools() : undefined;
	let install: (rung: BundledRung, dir: string) => Promise<void>;
	let hostFailure: string | undefined;
	if (platform === 'ios') {
		const app = await buildIosShell(join(hostRoot, 'ios'), join(shells, 'ios'));
		if (spec.host === 'adapters') {
			const dragon = dragonDir();
			const outcome = await iosHostTests(
				join(hostRoot, 'ios'),
				device,
				existsSync(join(dragon, 'package.json')) ? dragon : undefined,
			);
			console.log(describeHostTests(outcome));
			if (!outcome.passed) hostFailure = describeHostTests(outcome);
		}
		await showOnScreenKeyboard(device);
		const simulator = { udid: device, name: device, bootedHere: false };
		install = (rung, dir) =>
			installProofApp(
				simulator,
				app,
				readAssets(join(dir, 'assets', 'ios')),
				rung.manifest,
				join(work, rung.name, 'ios-app'),
			);
	} else {
		const shell = await buildAndroidShell(
			tools!,
			join(hostRoot, 'android', 'src'),
			join(shells, 'android'),
		);
		if (spec.host === 'adapters') {
			const outcome = await androidHostTests(join(hostRoot, 'android', 'src'));
			console.log(describeHostTests(outcome));
			if (!outcome.passed) hostFailure = describeHostTests(outcome);
		}
		const emulator = { serial: device, avd: device, bootedHere: false };
		install = (rung, dir) =>
			installProofApk(
				tools!,
				emulator,
				shell,
				readAssets(join(dir, 'assets', 'android')),
				rung.manifest,
				join(work, rung.name, 'android-app'),
				compilesAhead(rung.name),
			);
	}
	console.log(`shell and host tests ready in ${seconds(started).toFixed(1)} s`);

	let reinstallDriver = reinstall === 'reinstall-driver';
	for (const name of chunk.rungs) {
		const dir = bundleRung(job, name);
		const rung = readJson<BundledRung>(join(dir, 'rung.json'))!;
		if (rung.buildError) {
			results.push(fail(name, 'build', rung.buildError));
		} else if (hostFailure) {
			results.push(
				fail(
					name,
					'host-tests',
					`no rung runs on a host whose own tests fail\n${hostFailure}`,
				),
			);
		} else {
			const installStarted = performance.now();
			let installError: string | undefined;
			const prepare = async () => {
				// A rung that switched to dark leaves the phone dark for the next job's rungs: each starts light.
				if (platform === 'ios') await simctl(['ui', device, 'appearance', 'light']);
				else
					await exec(tools!.adb, ['-s', device, 'shell', 'cmd', 'uimode', 'night', 'no']);
				await install(rung, dir);
				// The emulator's 127.0.0.1 is its own: the port of the runner's test server is forwarded to it.
				if (rung.server && platform === 'android')
					await exec(tools!.adb, [
						'-s',
						device,
						'reverse',
						`tcp:${SERVER_PORTS[rung.server]}`,
						`tcp:${SERVER_PORTS[rung.server]}`,
					]);
			};
			try {
				await prepare();
			} catch (error) {
				// A stuck simulator fails every rung left, so the queue moves on and the runner restarts it.
				if (error instanceof SimulatorStuck) throw error;
				installError = error instanceof Error ? error.message : String(error);
			}
			// adb drops an emulator for a few seconds while another emulator on the machine is busy ("device offline"):
			// once it answers again, the install runs once more.
			if (
				installError &&
				platform === 'android' &&
				(await answersWithin(tools!, device, 60))
			) {
				console.log(
					`${name}: the emulator dropped during the install and answers again; installing once more`,
				);
				installError = undefined;
				try {
					await prepare();
				} catch (error) {
					installError = error instanceof Error ? error.message : String(error);
				}
			}
			const installSeconds = seconds(installStarted);
			if (installError)
				results.push({ ...fail(name, 'install', installError), installSeconds });
			else {
				const flow = await runFlow({
					platform,
					device,
					flow: rung.flow,
					flowName: name,
					workDir: join(work, name, `${platform}-flow`),
					screenshotDir: screenshotsDir(job, name, platform),
					reinstallDriver,
					...(rung.flow.counts && {
						readCounts: await hostCountsReader({ platform, device, ...(tools && { adb: tools.adb }) }),
					}),
				});
				reinstallDriver = false;
				const speed =
					flow.counts && !flow.failure
						? speedVerdict({ steps: rung.flow.steps, reads: flow.counts, platform, ...(rung.speedBudget && { budget: rung.speedBudget }) })
						: undefined;
				for (const line of speed?.under ?? []) console.log(`  under its speed budget: ${line}`);
				results.push({
					name,
					failure: flow.failure ?? speed?.failure ?? null,
					installSeconds,
					flowSeconds: flow.seconds,
					...(speed && { steps: speed.steps }),
					...(flow.backMenu && { backMenu: flow.backMenu }),
				});
			}
		}
		const last = results.at(-1)!;
		if (last.backMenu) console.log(`  ${backMenuLine(last.backMenu)}`);
		console.log(
			`${last.failure ? 'FAIL' : 'PASS'} ${name} ${platform} (install ${last.installSeconds.toFixed(1)} s, flow ${last.flowSeconds.toFixed(1)} s)${last.failure ? `\n  ${last.failure.action}: ${last.failure.message.split('\n').join('\n  ')}` : ''}`,
		);
		writeJson(chunkResultFile(job, chunkName), results);
	}
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	console.log(`the chunk stopped: ${message}`);
	for (const name of chunk.rungs)
		if (!results.some((result) => result.name === name))
			results.push(fail(name, 'setup', message));
} finally {
	rmSync(work, { recursive: true, force: true });
}
writeJson(chunkResultFile(job, chunkName), results);
