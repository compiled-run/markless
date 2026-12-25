import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPainter, isLoaded } from '../lib/code-colours.ts';

const CODE = 'const a = `x\ny`; // b\n\n/* c\n d */ clamp(-3, "é");\n';

test('code that grows is painted as the whole is, at every length', async () => {
	await new Promise<void>((resolve) => isLoaded('ts', resolve));
	const growing = createPainter('ts');
	const joined = (runs: readonly { readonly text: string; readonly color: string }[]) => runs.map((run) => `${run.color}:${run.text}`).join('|');
	for (let end = 1; end <= CODE.length; end++) {
		const cut = CODE.slice(0, end);
		assert.equal(growing.paint(cut).map((run) => run.text).join(''), cut);
		assert.equal(joined(growing.paint(cut)), joined(createPainter('ts').paint(cut)), JSON.stringify(cut));
	}
	assert.ok(new Set(growing.paint(CODE).map((run) => run.color)).size > 3);
});

test('a language nobody knows is shown as plain text', async () => {
	await new Promise<void>((resolve) => isLoaded('no-such-language', resolve));
	assert.equal(createPainter('no-such-language').paint('a b').map((run) => run.text).join(''), 'a b');
});
