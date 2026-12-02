import { existsSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cacheRoot } from './tools.ts';

/** The rebuildable caches under the proof cache: each entry is rebuilt on a miss from its key's inputs. */
export const PRUNED_CACHES = ['style-exports', 'android-shell', 'ios-shell'] as const;

/** A cache entry unused this long is deleted. */
export const CACHE_IDLE_MS = 7 * 24 * 3600_000;

/** A run's work folder left this long by a run that never cleaned up (it was killed) is deleted. */
export const RUN_LEFTOVER_MS = 3 * 24 * 3600_000;

export type PruneReport = { readonly removed: number; readonly bytes: number };

const sizeOf = (path: string): number => {
	const stat = statSync(path, { throwIfNoEntry: false });
	if (!stat) return 0;
	if (!stat.isDirectory()) return stat.blocks * 512;
	return readdirSync(path).reduce((sum, name) => sum + sizeOf(join(path, name)), stat.blocks * 512);
};

/** Moves `entry` aside first, so a run that looks it up meanwhile sees a miss and rebuilds rather than reading a half-deleted folder. */
const remove = (entry: string): number => {
	const aside = `${entry}.pruning-${process.pid}`;
	try {
		renameSync(entry, aside);
	} catch {
		return 0;
	}
	const bytes = sizeOf(aside);
	rmSync(aside, { recursive: true, force: true });
	return bytes;
};

/**
 * Deletes cache entries unused for `idleMs` and run work folders older than `leftoverMs`. A folder still being built
 * (`<key>.building-<pid>-…`) is never touched.
 */
export function pruneProofCache(
	root: string = cacheRoot(),
	now: number = Date.now(),
	idleMs: number = CACHE_IDLE_MS,
	leftoverMs: number = RUN_LEFTOVER_MS,
): PruneReport {
	let removed = 0;
	let bytes = 0;
	const sweep = (dir: string, olderThan: number, keep: (name: string) => boolean) => {
		if (!existsSync(dir)) return;
		for (const name of readdirSync(dir)) {
			if (keep(name)) continue;
			const entry = join(dir, name);
			const stat = statSync(entry, { throwIfNoEntry: false });
			if (!stat || now - stat.mtimeMs < olderThan) continue;
			bytes += remove(entry);
			removed += 1;
		}
	};
	for (const cache of PRUNED_CACHES)
		sweep(join(root, cache), idleMs, (name) => name.includes('.building-'));
	sweep(join(root, 'runs'), leftoverMs, (name) => !/^(run|chunk)-/.test(name));
	return { removed, bytes };
}
