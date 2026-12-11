import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { expect, test } from 'vitest';
import { setupCalls } from '../src/build-time-setup/candidates.ts';
import { decideSetupCall, decideSetupCallSafely } from '../src/build-time-setup/decide.ts';
import { runSetupCall } from '../src/build-time-setup/evaluate.ts';
import type { LinkResolveContext } from '../src/link-driver.ts';

// The build runs a call ahead of time only when the analysis finds nothing of the page in its reach and two runs,
// clock and randomness moved between them, agree byte for byte; the cost model then decides whether storing pays.

const app = mkdtempSync(join(tmpdir(), 'markless-build-time-setup-'));
const publicDir = join(app, 'public');
mkdirSync(join(publicDir, 'data'), { recursive: true });
const rows = Array.from({ length: 100_000 }, (_, index) => `${index % 24},${(index * 7) % 50}`).join(
	'\n',
);
writeFileSync(join(publicDir, 'data', 'visits.csv'), rows);
writeFileSync(
	join(app, 'tally.ts'),
	`const scratch: number[] = [];
export const LOG: string[] = [];
export async function visitsByHour(unit: string) {
	const text = await (await fetch('/data/visits.csv')).text();
	const hours = new Float64Array(24);
	for (const line of text.split('\\n')) {
		const [hour, minutes] = line.split(',');
		hours[Number(hour)] += Number(minutes);
		scratch.push(1);
	}
	return { unit, hours };
}
export const labels = (count: number) => Array.from({ length: count }, (_, index) => 'h' + index);
export const stamped = () => ({ at: Date.now() });
export const width = () => document.body.clientWidth;
export function logged() { LOG.push('x'); return 1; }
`,
);
const context = {
	resolve: async (specifier: string) =>
		specifier === './tally.ts' ? join(app, 'tally.ts') : null,
} as unknown as LinkResolveContext;
const options = { publicDir, workDir: join(app, 'work'), display: (path: string) => path };
const importer = join(app, 'page.ts');

function call(exportName: string, ...args: unknown[]) {
	return { start: 0, end: 1, specifier: './tally.ts', exportName, args };
}

test('calls to imported functions with arguments the build knows are candidates; others are refused with why', () => {
	const { calls, refused } = setupCalls(
		`import { visitsByHour, labels } from './tally.ts';\nconst local = () => 1;\nconst n = Math.random();\nvisitsByHour('min'); labels(n); local();`,
		'page.ts',
	);
	expect(calls.map((found) => [found.exportName, found.args])).toEqual([
		['visitsByHour', ['min']],
	]);
	expect(refused.map((found) => `${found.callee}: ${found.reason}`)).toEqual([
		'labels: an argument is not known at build time',
	]);
});

test('an async call over an app file is run, checked and stored as a file', async () => {
	const decision = await decideSetupCall(context, importer, call('visitsByHour', 'min'), options);
	expect(decision.chosen).toBe('file');
	expect(decision.inputs?.files).toEqual([join(publicDir, 'data', 'visits.csv')]);
	expect(decision.reasons.map((reason) => reason.basis)).toEqual([
		'proven',
		'checked',
		'checked',
		'checked',
	]);
}, 60_000);

test('a result that moves with the clock is declined, with what moved', async () => {
	const decision = await decideSetupCall(context, importer, call('stamped'), options);
	expect(decision.chosen).toBe(false);
	expect(decision.reasons.at(-1)).toEqual({
		basis: 'checked',
		text: 'result changes between runs: 1 values differ, first at result.at',
	});
}, 60_000);

test('reading the page, or writing a value other modules can read, is declined by the analysis alone', async () => {
	const page = await decideSetupCall(context, importer, call('width'), options);
	expect(page.reasons[0]).toMatchObject({ basis: 'proven' });
	expect(page.reasons[0]!.text).toMatch(/^runs on the visitor's machine: reads document.body/);
	const exported = await decideSetupCall(context, importer, call('logged'), options);
	expect(exported.reasons[0]!.text).toMatch(/^writes LOG, which its module exports/);
});

test('a cheap sync call is run but not worth storing', async () => {
	const decision = await decideSetupCall(context, importer, call('labels', 3), options);
	expect(decision.chosen).toBe(false);
	expect(decision.reasons.at(-1)!.text).toMatch(/^declined: a \d+-byte result/);
}, 60_000);

test('a second build with no module and no read file changed reuses the runs; a changed file runs again', async () => {
	const first = await decideSetupCall(context, importer, call('visitsByHour', 'hours'), options);
	writeFileSync(join(publicDir, 'data', 'visits.csv'), `${rows}\n1,1`);
	const changed = await decideSetupCall(
		context,
		importer,
		call('visitsByHour', 'hours'),
		options,
	);
	const again = await decideSetupCall(context, importer, call('visitsByHour', 'hours'), options);
	expect(changed.key).not.toBe(first.key);
	expect(again.key).toBe(changed.key);
	expect([changed.runsReused, again.runsReused]).toEqual([undefined, true]);
	writeFileSync(join(publicDir, 'data', 'visits.csv'), rows);
}, 60_000);

test('a call that can reach the file system is refused by the analysis, and the build-time process blocks it anyway', async () => {
	const target = join(app, 'written-by-setup.txt');
	writeFileSync(
		join(app, 'disk.ts'),
		`import { writeFileSync } from 'node:fs';\nexport async function save(path: string) { writeFileSync(path, 'x'); return 1; }\nexport async function sneak(path: string) { process.getBuiltinModule('node:fs').writeFileSync(path, 'x'); return 1; }\n`,
	);
	const disk = {
		resolve: async (specifier: string) =>
			specifier === './disk.ts' ? join(app, 'disk.ts') : null,
	} as unknown as LinkResolveContext;
	const declined = await decideSetupCall(
		disk,
		importer,
		{ start: 0, end: 1, specifier: './disk.ts', exportName: 'save', args: [target] },
		options,
	);
	expect(declined.reasons[0]).toMatchObject({ basis: 'proven' });
	expect(declined.reasons.map((reason) => reason.text).join('\n')).toMatch(
		/imports node:fs, a Node built-in/,
	);
	const sneaked = await decideSetupCall(
		disk,
		importer,
		{ start: 0, end: 1, specifier: './disk.ts', exportName: 'sneak', args: [target] },
		options,
	);
	expect(sneaked.reasons.map((reason) => reason.text).join('\n')).toMatch(
		/uses process.getBuiltinModule, which only Node has/,
	);
	const forced = await runSetupCall({
		file: join(app, 'disk.ts'),
		exportName: 'sneak',
		args: [target],
		publicDir,
		seed: 1,
		clockOffsetMs: 0,
		outFile: join(app, 'work', 'forced.bin'),
	});
	expect(forced.ok).toBe(false);
	expect(existsSync(target)).toBe(false);
}, 60_000);

test('a call that throws, never ends or runs out of memory is declined, and so is anything that goes wrong while deciding', async () => {
	writeFileSync(
		join(app, 'faults.ts'),
		`export function boom() { throw new Error('boom'); }\nexport function forever() { for (;;) {} }\nexport function hog() { const keep: number[][] = []; for (;;) keep.push(new Array(1e6).fill(1)); }\n`,
	);
	const run = (exportName: string, limits = { milliseconds: 20_000, megabytes: 64 }) =>
		runSetupCall({
			file: join(app, 'faults.ts'),
			exportName,
			args: [],
			publicDir,
			seed: 1,
			clockOffsetMs: 0,
			outFile: join(app, 'work', `${exportName}.bin`),
			limits,
		});
	expect((await run('boom')).ok).toBe(false);
	expect((await run('forever', { milliseconds: 1_000, megabytes: 64 })).ok).toBe(false);
	expect((await run('hog')).ok).toBe(false);
	const broken = {
		resolve: async () => {
			throw new Error('resolver down');
		},
	} as unknown as LinkResolveContext;
	const decision = await decideSetupCallSafely(
		broken,
		importer,
		call('visitsByHour', 'min'),
		options,
	);
	expect(decision.chosen).toBe(false);
	expect(decision.reasons[0]!.text).toMatch(
		/^the build could not decide, so the call runs in the browser: Error: resolver down/,
	);
}, 60_000);

test('two builds that each run a call afresh write the same reasons, so the report is the same bytes', async () => {
	const first = await decideSetupCall(context, importer, call('visitsByHour', 'once'), {
		...options,
		workDir: join(app, 'work-a'),
	});
	const second = await decideSetupCall(context, importer, call('visitsByHour', 'once'), {
		...options,
		workDir: join(app, 'work-b'),
	});
	expect(second.reasons).toEqual(first.reasons);
	expect(second.key).toBe(first.key);
}, 60_000);
