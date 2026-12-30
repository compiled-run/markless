import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { unreportedEdits } from '../src/vite/unreported-edits.ts';

let folder = '';
beforeEach(async () => {
	folder = await mkdtemp(join(tmpdir(), 'markless-unreported-'));
});
afterEach(() => rm(folder, { recursive: true, force: true }));

test('only a file whose text differs from its last compile is refreshed, and only once', async () => {
	const refreshed: string[] = [];
	const edits = unreportedEdits(async (file) => {
		refreshed.push(file);
		watchChange(file);
	});
	const { handler } = edits.plugin.transform as { handler: (code: string, id: string) => void };
	const watchChange = edits.plugin.watchChange as (file: string) => void;
	const word = join(folder, 'word.ts');
	const card = join(folder, 'card.tsui');
	const refreshes = async () => {
		await edits.look();
		return refreshed.splice(0);
	};
	const save = async (file: string, text: string) => {
		await writeFile(file, text);
		return text;
	};

	handler(await save(word, 'export const word = 1;'), word);
	handler(await save(card, 'first'), `${card}?markless-symbols`);
	// The text of a file asked for as a string is not the file's own.
	handler('export default "first"', `${card}?raw`);
	expect(await refreshes()).toEqual([]);

	const second = await save(card, 'second');
	expect(await refreshes()).toEqual([card]);
	handler(second, card);
	expect(await refreshes()).toEqual([]);

	// A save the system did report is not refreshed a second time.
	await save(card, 'third');
	watchChange(card);
	expect(await refreshes()).toEqual([]);

	// Another plugin hands over its own text for a file: that alone is no save.
	handler('made of word', word);
	expect(await refreshes()).toEqual([word]);
	handler('made of word', word);
	expect(await refreshes()).toEqual([]);
	await save(word, 'export const word = 2;');
	expect(await refreshes()).toEqual([word]);

	await rm(card);
	expect(await refreshes()).toEqual([]);
});
