import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'pathe';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { buildFixture } from '../support/fixture-build.ts';

// A helper the page's handler calls reads a file on the server through an import() behind import.meta.env.SSR. The
// browser build drops that branch, so it never reaches Node; reading the source to decide build-time calls must not
// count as reaching it.

const packagesRoot = resolve(import.meta.dirname, '../../..');

const FILES: Record<string, string> = {
	'pages/index.tsrx': [
		'import { state } from "@markless/core";',
		'import { loadNote } from "../notes/load.ts";',
		'export default function Notes() @{',
		'\tlet text = state("");',
		'\t<button type="button" onClick={async () => (text = await loadNote())}>Note {text}</button>',
		'}',
	].join('\n'),
	'notes/load.ts': [
		'export async function loadNote(): Promise<string> {',
		'\tif (import.meta.env.SSR) return (await import("./on-server.ts")).readNote();',
		'\treturn "in the browser";',
		'}',
	].join('\n'),
	'notes/on-server.ts': [
		'import { readFileSync } from "node:fs";',
		'export const readNote = () => readFileSync("note.txt", "utf8");',
	].join('\n'),
};

let root = '';

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), 'markless-server-import-'));
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const name of ['core', 'router'])
		await symlink(join(packagesRoot, name), join(root, 'node_modules/@markless', name), 'dir');
	for (const [file, source] of Object.entries(FILES)) {
		await mkdir(dirname(join(root, file)), { recursive: true });
		await writeFile(join(root, file), source);
	}
}, 60_000);

afterAll(async () => {
	if (root) await rm(root, { recursive: true, force: true });
});

test('an import() behind import.meta.env.SSR that reaches a Node built-in builds, and the browser output holds none of it', async () => {
	await buildFixture({ root });
	const output = join(root, '.output/public');
	const scripts = (await readdir(output, { recursive: true })).filter((file) => file.endsWith('.js'));
	expect(scripts.length).toBeGreaterThan(0);
	for (const file of scripts) expect(await readFile(join(output, file), 'utf8')).not.toContain('readFileSync');
}, 240_000);
