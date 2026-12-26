import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clearCompileCache } from '@markless/compiler';
import { rolldown } from 'rolldown';
import { afterEach, expect, test } from 'vitest';
import { marklessServer } from '../src/rolldown.ts';

afterEach(() => clearCompileCache());

const TOOLS = `export const hi = () => 'Ada';
export const user = 'Ada';
export class Counter { n = 0; bump() { this.n++; } reads() { return this.n; } }
`;
const page = (initial: string, call: string) => `import { state } from '@markless/core';
import { Counter, hi, user } from './tools.ts';
export default function Page() @{
	let name = state(${initial});
	let counter = state<Counter | null>(null);
	<button onClick={() => { if (counter) ${call}; else counter = new Counter(); }}>{String(name)}</button>
}`;

async function build(source: string) {
	const directory = await realpath(await mkdtemp(join(tmpdir(), 'markless-imported-state-')));
	try {
		await writeFile(join(directory, 'tools.ts'), TOOLS);
		await writeFile(join(directory, 'Page.tsui'), source);
		const bundle = await rolldown({
			input: join(directory, 'Page.tsui'),
			external: [/^@markless\//],
			plugins: [marklessServer({ rootDir: directory })],
		});
		try {
			await bundle.generate({ format: 'es' });
		} finally {
			await bundle.close();
		}
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}

test('a build reads the imported file and refuses a function in state and a method that changes the instance', async () => {
	await expect(build(page('hi', 'counter.reads()'))).rejects.toThrow(/MARKLESS_STATE_FUNCTION_UNSERIALIZABLE/);
	await expect(build(page('user', 'counter.bump()'))).rejects.toThrow(/MARKLESS_STATE_CLASS_METHOD_CALL/);
	await expect(build(page('user', 'counter.reads()'))).resolves.toBeUndefined();
});
