import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { CACHE_IDLE_MS, pruneProofCache, RUN_LEFTOVER_MS } from '../../src/harness/cache-prune.ts';
import { cachedFolder } from '../../src/harness/tools.ts';

const roots: string[] = [];
afterEach(() => {
	for (const dir of roots.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const DAY = 24 * 3600_000;
const now = Date.now();

const entry = (root: string, path: string, ageMs: number): string => {
	const dir = join(root, path);
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, 'file'), 'x'.repeat(4096));
	const at = new Date(now - ageMs);
	utimesSync(dir, at, at);
	return dir;
};

test('entries unused past the idle limit and runs left past the leftover limit go; the rest stay', () => {
	const root = mkdtempSync(join(tmpdir(), 'cache-prune-'));
	roots.push(root);
	const old = CACHE_IDLE_MS + DAY;
	const gone = [
		entry(root, 'style-exports/a1', old),
		entry(root, 'android-shell/b1', old),
		entry(root, 'ios-shell/c1', old),
		entry(root, 'runs/run-x1', RUN_LEFTOVER_MS + DAY),
		entry(root, 'runs/chunk-x2', RUN_LEFTOVER_MS + DAY),
	];
	const kept = [
		entry(root, 'style-exports/a2', CACHE_IDLE_MS - DAY),
		entry(root, 'ios-shell/c2.building-123-abcdef', old),
		entry(root, 'runs/run-x3', RUN_LEFTOVER_MS - DAY),
		entry(root, 'runs/t1-touch', old),
		entry(root, 'maven/m1', old),
		entry(root, 'dragon/d1', old),
	];

	const report = pruneProofCache(root, now);

	expect(gone.filter(existsSync)).toEqual([]);
	expect(kept.filter((dir) => !existsSync(dir))).toEqual([]);
	expect(report.removed).toBe(gone.length);
	expect(report.bytes).toBeGreaterThan(0);
});

test('a cache hit renews the entry, so a folder built long ago but still used is kept', async () => {
	const root = mkdtempSync(join(tmpdir(), 'cache-prune-'));
	roots.push(root);
	const shell = entry(root, 'android-shell/used', CACHE_IDLE_MS + DAY);

	await cachedFolder(shell, async () => {
		throw new Error('a hit never builds');
	});
	pruneProofCache(root, Date.now());

	expect(existsSync(shell)).toBe(true);
});
