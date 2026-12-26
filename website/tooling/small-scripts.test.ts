import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { smallScript, smallScripts } from './small-scripts.ts';

test('the client build writes each public script smaller under its own name, and the server build writes nothing', () => {
	const dir = mkdtempSync(join(tmpdir(), 'small-scripts-'));
	try {
		writeFileSync(join(dir, 'a.js'), '// A note.\n(() => {\n\tconst longName = 1;\n\tdocument.title = `n${longName}`;\n})();\n');
		writeFileSync(join(dir, 'robots.txt'), 'x');
		const generateBundle = smallScripts(dir).generateBundle as (this: unknown) => void;
		const emitted = (consumer: string) => {
			const written: { fileName: string; source: string }[] = [];
			generateBundle.call({ environment: { config: { consumer } }, emitFile: (file: { fileName: string; source: string }) => written.push(file) });
			return written;
		};
		const [script, ...others] = emitted('client');
		expect(others).toEqual([]);
		expect(script!.fileName).toBe('a.js');
		expect(script!.source).not.toContain('A note');
		const document = { title: '' };
		new Function('document', script!.source)(document);
		expect(document.title).toBe('n1');
		expect(emitted('server')).toEqual([]);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('a script that does not parse stops the build and is named', () => {
	expect(() => smallScript('broken.js', 'const = 1;')).toThrow('broken.js');
});
