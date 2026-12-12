import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { rolldown } from 'rolldown';
import { expect, test } from 'vitest';
import { decideSetupCall } from '../src/build-time-setup/decide.ts';
import { runSetupCalls, type SetupRunCall } from '../src/build-time-setup/evaluate.ts';
import { bundleRunFile } from '../src/build-time-setup/run-file.ts';
import { unpackStoredValue } from '../src/build-time-setup/stored-setup-runtime.ts';
import { WORK_COUNT_EXPORT, workCountExport } from '../src/build-time-setup/work-count.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';
import { settledRope } from './fixtures/work-count/library-rope.ts';
import { relaxedPoints } from './fixtures/work-count/library-stipple.ts';

// The work count on two unrelated libraries' code: a 3D library's vector maths and a triangulation library.

const fixtures = join(import.meta.dirname, 'fixtures', 'work-count');
const app = mkdtempSync(join(tmpdir(), 'markless-work-count-libraries-'));
const publicDir = join(app, 'public');
mkdirSync(publicDir, { recursive: true });
const options = { publicDir, workDir: join(app, 'work'), display: (path: string) => path };

const context = {
	resolve: async (specifier: string, importer: string) =>
		specifier.startsWith('.')
			? resolve(dirname(importer), specifier)
			: createRequire(importer).resolve(specifier),
} as unknown as LinkResolveContext;

const CALLS: readonly SetupRunCall[] = [
	{ exportName: 'settledRope', args: [64, 1_200], resultFile: 'rope.bin' },
	{ exportName: 'relaxedPoints', args: [400, 80, 640, 480], resultFile: 'points.bin' },
];

// Counted by the build on macOS arm64; CI checks the same numbers on Linux x64.
const WORK = [7_097_390, 4_415_890];

test('two unrelated libraries: counting changes nothing they compute, and their counts are the same in every run', async () => {
	const entry = join(fixtures, 'libraries.counted-entry.ts');
	const counted = join(app, 'counted.mjs');
	await bundleRunFile(context, {
		entry,
		virtualSources: new Map([
			[
				entry,
				`export { settledRope } from './library-rope.ts';\nexport { relaxedPoints } from './library-stipple.ts';\n${workCountExport}\n`,
			],
		]),
		env: {},
		outFile: counted,
	});
	const plainEntry = join(app, 'libraries.ts');
	writeFileSync(
		plainEntry,
		`export { settledRope } from ${JSON.stringify(join(fixtures, 'library-rope.ts'))};\nexport { relaxedPoints } from ${JSON.stringify(join(fixtures, 'library-stipple.ts'))};\n`,
	);
	const plain = join(app, 'plain.mjs');
	const build = await rolldown({ input: plainEntry, platform: 'node', logLevel: 'silent' });
	await build.write({ file: plain, format: 'esm', codeSplitting: false });
	await build.close();
	const run = (file: string, seed: number, folder: string) => {
		const outDir = join(app, folder);
		mkdirSync(outDir, { recursive: true });
		return runSetupCalls({ file, calls: CALLS, publicDir, seed, clockOffsetMs: 0, outDir, workCount: WORK_COUNT_EXPORT });
	};
	const first = await run(counted, 1, 'a');
	const second = await run(counted, 2, 'b');
	const bare = await run(plain, 1, 'plain');
	const facts = (outputs: typeof first) => outputs.map((output) => (output.ok ? [output.sha, output.work] : output.reason));
	expect(facts(first)).toEqual(facts(second));
	expect(first.map((output) => (output.ok ? output.work : null))).toEqual(WORK);
	expect(bare.map((output) => (output.ok ? output.sha : output.reason))).toEqual(
		first.map((output) => (output.ok ? output.sha : output.reason)),
	);
	const value = (file: string) => unpackStoredValue(new Uint8Array(readFileSync(join(app, 'a', file))).buffer);
	expect(value('rope.bin')).toEqual(settledRope(64, 1_200));
	expect(value('points.bin')).toEqual(relaxedPoints(400, 80, 640, 480));
}, 60_000);

test('both libraries keep scratch objects in their modules, so their calls stay in the browser for now', async () => {
	for (const { exportName, args } of CALLS) {
		const file = exportName === 'settledRope' ? 'library-rope.ts' : 'library-stipple.ts';
		const decision = await decideSetupCall(
			context,
			join(fixtures, 'page.ts'),
			{ start: 0, end: 1, specifier: `./${file}`, exportName, args: [...args] },
			options,
		);
		expect(decision.chosen).toBe(false);
		expect(decision.reasons.some((reason) => reason.basis === 'proven' && reason.text.startsWith('changes '))).toBe(true);
	}
}, 60_000);
