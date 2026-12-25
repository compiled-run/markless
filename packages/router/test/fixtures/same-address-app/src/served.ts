import { appendFileSync, existsSync, readFileSync } from 'node:fs';

// Counted in a file, so every bundle of the built app, and the build's own render, sees one count.
const file = process.env.SERVED_FILE ?? '';
const count = (name: string) =>
	existsSync(file + name) ? readFileSync(file + name, 'utf8').length : 0;
const add = (name: string) => appendFileSync(file + name, '.');

export function serve(page: string): number {
	if (!file) return 0;
	add(page);
	return count(page);
}

export const served = (page: string) => count(page);
export const save = () => add('saved');
export const saved = () => count('saved');
export const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
