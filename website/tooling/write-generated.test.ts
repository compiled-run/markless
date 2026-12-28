import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { writeGenerated } from './write-generated.ts';

let dir: string;
beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), 'write-generated-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

it('leaves a file that already holds the text alone', () => {
	const file = join(dir, 'new/list.ts');
	expect(writeGenerated(file, 'one')).toBe(true);
	const before = statSync(file);
	expect(writeGenerated(file, 'one')).toBe(false);
	expect(statSync(file).ino).toBe(before.ino);
	expect(writeGenerated(file, 'two')).toBe(true);
	expect(readFileSync(file, 'utf8')).toBe('two');
});

it('never shows a reader half a file while several processes write it', async () => {
	const file = join(dir, 'list.ts');
	const size = 2_000_000;
	writeGenerated(file, 'a'.repeat(size));
	const module = fileURLToPath(new URL('./write-generated.ts', import.meta.url));
	const script = `import { writeGenerated } from ${JSON.stringify(module)};
for (let i = 0; i < 40; i++) writeGenerated(${JSON.stringify(file)}, (i % 2 ? 'a' : process.argv[1]).repeat(${size}));`;
	let running = 3;
	const exits = ['b', 'c', 'd'].map(
		(letter) =>
			new Promise<number | null>((done, fail) => {
				spawn(process.execPath, ['--input-type=module', '-e', script, letter], { stdio: 'inherit' })
					.on('error', fail)
					.on('exit', (code) => {
						running--;
						done(code);
					});
			}),
	);
	const seen = new Set<string>();
	while (running > 0) {
		const text = readFileSync(file, 'utf8');
		seen.add(text === text[0]!.repeat(size) ? text[0]! : 'half a file');
		await new Promise((next) => setImmediate(next));
	}
	expect(await Promise.all(exits)).toEqual([0, 0, 0]);
	expect(seen).not.toContain('half a file');
	expect(seen.size).toBeGreaterThan(1);
	expect(readdirSync(dir)).toEqual(['list.ts']);
}, 60_000);
