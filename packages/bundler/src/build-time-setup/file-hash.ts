import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';

const hashByFile = new Map<
	string,
	{ readonly mtimeMs: number; readonly size: number; readonly hash: string }
>();

/** A file's sha256, read once until the file changes. */
export function fileHashOf(file: string): string {
	const stat = statSync(file);
	const cached = hashByFile.get(file);
	if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached.hash;
	const hash = createHash('sha256').update(readFileSync(file)).digest('hex');
	hashByFile.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, hash });
	return hash;
}
