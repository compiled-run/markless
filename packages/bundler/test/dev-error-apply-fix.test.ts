import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { applyIssuedFix, applyRefusal } from '../src/dev-error/apply-fix.ts';
import { issueFix } from '../src/dev-error/issued-fixes.ts';

const roots: string[] = [];
afterEach(async () => {
	await Promise.all(roots.splice(0).map((path) => rm(path, { force: true, recursive: true })));
});

async function project() {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-apply-fix-')));
	roots.push(root);
	await mkdir(join(root, 'src'));
	const file = join(root, 'src/list.tsrx');
	const source = 'a\nb\n';
	await writeFile(file, source);
	const edits = [
		{ filename: file, start: 2, end: 2, text: '<span>' },
		{ filename: file, start: 3, end: 3, text: '</span>' },
	];
	return { root, file, source, edits };
}

test('an issued fix is written exactly once while the file is unchanged', async () => {
	const { root, file, source, edits } = await project();
	const id = issueFix(file, source, edits);
	expect(await applyIssuedFix(id, root)).toEqual({ ok: true, path: 'src/list.tsrx' });
	expect(await readFile(file, 'utf8')).toBe('a\n<span>b</span>\n');
	expect(await applyIssuedFix(id, root)).toMatchObject({ ok: false });
	expect(await readFile(file, 'utf8')).toBe('a\n<span>b</span>\n');
});

test('a file changed since the diagnosis is refused and left as it is', async () => {
	const { root, file, source, edits } = await project();
	const id = issueFix(file, source, edits);
	await writeFile(file, 'a\nb changed\n');
	const result = await applyIssuedFix(id, root);
	expect(result).toMatchObject({ ok: false });
	expect(result.ok ? '' : result.reason).toMatch(/changed since this error was found/);
	expect(await readFile(file, 'utf8')).toBe('a\nb changed\n');
});

test('only ids the server issued are accepted, never paths or text from the browser', async () => {
	const { root, file } = await project();
	for (const id of [undefined, 42, file, 'not-an-issued-id', { filename: file, text: 'x' }])
		expect(await applyIssuedFix(id, root)).toMatchObject({ ok: false });
	expect(await readFile(file, 'utf8')).toBe('a\nb\n');
});

test('a fix for a file outside the project root is not written', async () => {
	const { root, file, source, edits } = await project();
	const id = issueFix(file, source, edits);
	expect(await applyIssuedFix(id, join(root, 'src/elsewhere'))).toMatchObject({ ok: false });
	expect(await readFile(file, 'utf8')).toBe(source);
});

test('apply is refused when the dev server lets other sites reach its socket', () => {
	const safe = {
		server: { allowedHosts: [], cors: { origin: /^https?:\/\/localhost/ } },
	} as const;
	expect(applyRefusal(safe)).toBeUndefined();
	expect(applyRefusal({ ...safe, legacy: { skipWebSocketTokenCheck: true } })).toMatch(
		/skipWebSocketTokenCheck/,
	);
	expect(applyRefusal({ server: { allowedHosts: true, cors: false } })).toMatch(/allowedHosts/);
	expect(applyRefusal({ server: { allowedHosts: [], cors: true } })).toMatch(/server\.cors/);
	expect(applyRefusal({ server: { allowedHosts: [], cors: { origin: '*' } } })).toMatch(
		/server\.cors/,
	);
});
