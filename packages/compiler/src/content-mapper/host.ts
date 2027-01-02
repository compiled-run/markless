// TypeScript starts this file through `typescript.contentMapper` in package.json; standard output carries only the protocol.
import { Console } from 'node:console';
import {
	closeSync,
	fstatSync,
	openSync,
	readdirSync,
	readFileSync,
	statSync,
	type Stats,
} from 'node:fs';
import process from 'node:process';
import { connect } from './connection.ts';
import { ContentMapper } from './mapper.ts';
import type { ProjectFiles, Stamp } from './project.ts';

const files: ProjectFiles = {
	list: (folder) =>
		(attempt(() => readdirSync(folder, { withFileTypes: true })) ?? []).map((entry) => ({
			name: entry.name,
			isFolder: entry.isDirectory(),
		})),
	read: (file) =>
		attempt(() => {
			const opened = openSync(file, 'r');
			try {
				const stamp = stampOf(fstatSync(opened));
				return { bytes: readFileSync(opened), stamp };
			} finally {
				closeSync(opened);
			}
		}),
	stamp: (path) => {
		const found = statSync(path, { throwIfNoEntry: false });
		return found && stampOf(found);
	},
};

/** Some disks keep time in steps of up to two seconds, so a second change within one step would look like none. */
const SETTLED_MS = 2000;
const stampOf = ({ ctimeMs, size }: Stats): Stamp =>
	Date.now() - ctimeMs > SETTLED_MS ? `${ctimeMs} ${size}` : null;

/** A file can go away between two reads, which is the same as no file. */
function attempt<T>(read: () => T): T | undefined {
	try {
		return read();
	} catch {
		return undefined;
	}
}

globalThis.console = new Console(process.stderr);
process.stdin.on(
	'data',
	connect(new ContentMapper(files), (bytes) => process.stdout.write(bytes)),
);
