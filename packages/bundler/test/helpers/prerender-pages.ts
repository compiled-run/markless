import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { promisify } from 'node:util';
import { resolve } from 'pathe';
import { afterAll, beforeAll } from 'vitest';

export type PrerenderPage = {
	readonly page: string;
	/** Whether the page wakes from prerender records. */
	readonly wake?: boolean;
};

const exec = promisify(execFile);
const fixture = resolve(import.meta.dirname, '../../fixtures/vite-prerender-multi-child');
const script = resolve(import.meta.dirname, 'build-prerender-pages.ts');
// Each further page keeps about 100 MB of native memory until its process ends.
const PAGES_PER_PROCESS = 2;

/**
 * Builds a test file's pages of vite-prerender-multi-child before its tests, two to a process, and
 * returns where each page was built. `folder` keeps two files' builds of one page apart.
 */
export function prerenderPages(
	folder: string,
	pages: readonly PrerenderPage[],
): (page: string) => Promise<string> {
	const root = resolve(fixture, 'node_modules', folder);
	const dist = (page: string) => resolve(root, page.replace(/\W/g, '-'));
	beforeAll(async () => {
		const builds = pages.map((each) => ({ ...each, dist: dist(each.page) }));
		for (let at = 0; at < builds.length; at += PAGES_PER_PROCESS) {
			const group = JSON.stringify(builds.slice(at, at + PAGES_PER_PROCESS));
			await exec(process.execPath, ['--max-semi-space-size=4', script, group], { cwd: fixture });
		}
	}, 240_000);
	afterAll(() => rm(root, { force: true, recursive: true }));
	return async (page) => {
		if (!pages.some((each) => each.page === page))
			throw new Error(`${page} is not in this file's prerenderPages list, so it was not built`);
		const failed = resolve(dist(page), 'failed.txt');
		if (existsSync(failed)) throw new Error(`${page} did not build:\n${await readFile(failed, 'utf8')}`);
		return dist(page);
	};
}
