// The one implementation of BuildHost over a real disk; Node, Bun and Deno all provide these functions.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import type { BuildHost } from './build-host.ts';

export const runtimeHost: BuildHost = {
	readText: (file) => (runtimeHost.isFile(file) ? readFileSync(file, 'utf8') : undefined),
	// A plugin's own module may carry a null byte in its name, which no file can and `statSync` throws on.
	isFile: (file) =>
		!file.includes('\0') && (statSync(file, { throwIfNoEntry: false })?.isFile() ?? false),
	list: (folder) =>
		statSync(folder, { throwIfNoEntry: false })?.isDirectory()
			? readdirSync(folder).sort()
			: [],
};
