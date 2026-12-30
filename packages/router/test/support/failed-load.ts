import { cp, mkdir, mkdtemp, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'pathe';
import { expect } from 'vitest';

export const FAILED_LOAD_PAGES = ['uncaught', 'uncaught-late', 'caught', 'caught-late'];
const packagesRoot = resolve(import.meta.dirname, '../../..');

export async function copyFailedLoadApp(): Promise<string> {
	const root = await mkdtemp(join(tmpdir(), 'markless-failed-load-app-'));
	await cp(resolve(import.meta.dirname, '../fixtures/failed-load-app'), root, { recursive: true });
	await mkdir(join(root, 'node_modules/@markless'), { recursive: true });
	for (const pkg of ['core', 'router'])
		await symlink(join(packagesRoot, pkg), join(root, 'node_modules/@markless', pkg), 'dir');
	return root;
}

/** The log from the line that names the page on; the failure is in it once, and the query nowhere. */
export async function loggedFailure(output: () => string, page: string): Promise<string[]> {
	const said = `The orders are gone (${page}).`;
	await expect.poll(output).toContain(said);
	expect(output()).not.toContain('from=mail');
	const lines = output().split('\n');
	expect(lines.filter((line) => line.includes(said))).toHaveLength(1);
	return lines.slice(lines.findIndex((line) => line.includes(`a load failed on /${page}:`)));
}
