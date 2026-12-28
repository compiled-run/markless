// Writes a file a run makes for itself. Two runs may start at once: each swaps a whole file in, and leaves a file that is already right alone.
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** True when the file was missing or held something else. */
export function writeGenerated(file: string, source: string): boolean {
	try {
		if (readFileSync(file, 'utf8') === source) return false;
	} catch {}
	mkdirSync(dirname(file), { recursive: true });
	const temporary = file + '.' + randomUUID() + '.tmp';
	writeFileSync(temporary, source);
	renameSync(temporary, file);
	return true;
}
