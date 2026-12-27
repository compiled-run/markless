import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { androidHostTests } from '../../src/harness/checks/host-tests.ts';

// Two chunks on one machine (the PC agent's emulators) run the Kotlin host's tests at the same moment. A stub
// test-jvm.sh stands in for kotlinc and java: it writes its jar, waits, and reads it back, as java loads classes
// from the jar kotlinc wrote while the run goes on.
const scratch = mkdtempSync(join(tmpdir(), 'android-host-tests-out-'));
const cache = join(scratch, 'cache');
const host = join(scratch, 'src', 'adapters', 'android');
const previousCache = process.env.MARKLESS_PROOF_CACHE;

beforeAll(() => {
	mkdirSync(join(host, 'src'), { recursive: true });
	mkdirSync(join(scratch, 'conformance'), { recursive: true });
	writeFileSync(join(host, 'src', 'Host.kt'), 'val a = 1');
	const script = join(host, 'test-jvm.sh');
	writeFileSync(
		script,
		[
			'#!/bin/sh',
			'set -eu',
			'out=$MARKLESS_ANDROID_OUT',
			'mkdir -p "$out"',
			'printf started > "$out/conformance.jar"',
			'sleep 0.5',
			'printf %s "$$" > "$out/conformance.jar"',
			'sleep 0.5',
			'[ "$(cat "$out/conformance.jar")" = "$$" ] || { echo "Exception: another run rewrote conformance.jar"; exit 1; }',
			'',
		].join('\n'),
	);
	chmodSync(script, 0o755);
	process.env.MARKLESS_PROOF_CACHE = cache;
});

afterAll(() => {
	if (previousCache === undefined) delete process.env.MARKLESS_PROOF_CACHE;
	else process.env.MARKLESS_PROOF_CACHE = previousCache;
	rmSync(scratch, { recursive: true, force: true });
});

describe('the Android host tests', () => {
	test('two runs at once each build into their own folder, removed afterwards', async () => {
		const outcomes = await Promise.all([
			androidHostTests(join(host, 'src')),
			androidHostTests(join(host, 'src')),
		]);
		expect(outcomes.map((outcome) => [outcome.passed, outcome.failures])).toEqual([
			[true, []],
			[true, []],
		]);
		// Only the pass marker is left.
		expect(readdirSync(join(cache, 'host-tests'))).toEqual([
			expect.stringMatching(/^android-.+\.passed$/),
		]);
	});
});
