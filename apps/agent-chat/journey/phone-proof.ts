// The phone journey (journey/phone.json) on the iOS simulator and the Android emulator, through the proof harness: the journey
// filled for this run is written beside the app as expected.json with its flow.yaml, the emulator reaches the T3 Code server
// at app.json's origin through adb reverse, and both files are removed afterwards.
import { spawn } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { renderFlow } from '../../../packages/mobile/proofs/ladder.ts';
import { bootEmulator, stopEmulator } from '../../../packages/mobile/src/harness/android.ts';
import { readAppConfig } from '../../../packages/mobile/src/harness/rung.ts';
import { androidTools } from '../../../packages/mobile/src/harness/tools.ts';
import { exec } from '../../../packages/mobile/src/harness/exec.ts';
import { filledJourney, T3_SERVER_DEFAULTS } from './filled.ts';

const app = dirname(dirname(fileURLToPath(import.meta.url)));
const { values } = parseArgs({
	options: {
		journey: { type: 'string', default: 'journey/phone.json' },
		simulator: { type: 'string', default: 'markless-proof' },
		avd: { type: 'string', default: 'markless_proof' },
		port: { type: 'string', default: '5584' },
		report: { type: 'string' },
		t3: { type: 'string', default: T3_SERVER_DEFAULTS.t3 },
		base: { type: 'string', default: T3_SERVER_DEFAULTS.base },
		home: { type: 'string', default: T3_SERVER_DEFAULTS.home },
	},
});
const origin = new URL((JSON.parse(readFileSync(join(app, 'app.json'), 'utf8')) as { origin: string }).origin);
const expectedFile = join(app, 'expected.json');
const flowFile = join(app, 'flow.yaml');

const journey = await filledJourney(join(app, values.journey), { t3: values.t3, base: values.base, home: values.home });
writeFileSync(expectedFile, `${JSON.stringify(journey, null, '\t')}\n`);
writeFileSync(flowFile, renderFlow('agent-chat', journey, readAppConfig(app)));
const tools = await androidTools();
const emulator = await bootEmulator(tools, values.avd, Number(values.port));
let code = 1;
try {
	// The emulator's own 127.0.0.1 is itself: the server's port is forwarded to the host's, as the harness does for its servers.
	await exec(tools.adb, ['-s', emulator.serial, 'reverse', `tcp:${origin.port}`, `tcp:${origin.port}`]);
	const proof = spawn(
		'pnpm',
		[
			'--filter',
			'@markless/mobile',
			'proof',
			'--simulator',
			values.simulator,
			'--avd',
			values.avd,
			'--port',
			values.port,
			...(values.report ? ['--report', values.report] : []),
			app,
		],
		{ stdio: 'inherit' },
	);
	code = await new Promise<number>((resolve) => proof.on('close', (exit) => resolve(exit ?? 1)));
} finally {
	rmSync(expectedFile, { force: true });
	rmSync(flowFile, { force: true });
	await stopEmulator(tools, emulator);
}
process.exit(code);
