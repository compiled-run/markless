import { describe, expect, it } from 'vitest';
import { compileRuns } from '../../../../packages/compiler/src/compile-cache.ts';
import { createBlockCompiler } from './compile.ts';
import { nodeSourceHost } from './node-sources.ts';
import { piecesOf } from './pieces.ts';
import type { CodeFile } from './protocol.ts';

const metronome = `import { state } from '@markless/core';

export default function Metronome() @{
	let bpm = state(90);

	<section class="metronome">
		<p class="tempo">{bpm} beats a minute</p>
		@if (bpm >= 160) {
			<p class="fast">Presto!</p>
		}
		<button onClick={() => (bpm -= 10)}>Slower</button>
		<button onClick={() => (bpm += 10)}>Faster</button>
	</section>
}
`;

async function piecesFor(code: string) {
	const compiler = createBlockCompiler(nodeSourceHost(), 'pieces-test');
	const files: CodeFile[] = [{ name: 'metronome.tsrx', code }];
	const outcome = await compiler.compile(files);
	if (!outcome.ok) return { outcome, pieces: undefined };
	const before = compileRuns();
	const compiled = await compiler.entryCompile(files);
	expect(compileRuns(), 'the pieces come from the build compile, not a second one').toBe(before);
	return { outcome, pieces: piecesOf(compiled!.result, compiled!.manifest, 'metronome.tsrx') };
}

const spanText = (code: string, piece: { start?: number; end?: number }) => (piece.start === undefined ? undefined : code.slice(piece.start, piece.end));

describe('the pieces a block compiles to', () => {
	it('names each node and symbol the build made, at the span it came from, and each symbol ships in a module the build served', async () => {
		const { outcome, pieces } = await piecesFor(metronome);
		expect(outcome.ok).toBe(true);
		expect(pieces!.pieces.map((p) => [p.id, p.kind, spanText(metronome, p)])).toEqual([
			['state:bpm', 'state', 'bpm'],
			['symbol:2', 'dom-update', 'bpm'],
			['computed:templateExpression:0', 'computed', '@if'],
			['symbol:3', 'sync-computed-derive', '@if'],
			['symbol:4', 'branch-update', '@if'],
			['symbol:0', 'event-handler', '() => (bpm -= 10)'],
			['symbol:1', 'event-handler', '() => (bpm += 10)'],
		]);
		const served = new Set(outcome.ok ? outcome.modules.map((m) => m.id) : []);
		for (const piece of pieces!.pieces.filter((p) => !p.node)) expect(served).toContain(piece.module);
	});

	it('loses the branch piece when the @if goes, and gains an update for a second shown value', async () => {
		const plain = metronome.replace(/\t\t@if[\s\S]*?\n\t\t\}\n/, '').replace('Faster</button>', 'Faster {bpm}</button>');
		const { pieces } = await piecesFor(plain);
		const kinds = pieces!.pieces.map((p) => p.kind);
		expect(kinds).not.toContain('branch-update');
		expect(kinds.filter((k) => k === 'dom-update')).toHaveLength(2);
	});

	it('gives no pieces for code that does not build', async () => {
		const { outcome, pieces } = await piecesFor(metronome.replace('<section', '<section <'));
		expect(outcome.ok).toBe(false);
		expect(pieces).toBeUndefined();
	});
});
