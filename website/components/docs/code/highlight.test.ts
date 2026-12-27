import { beforeAll, describe, expect, it, vi } from 'vitest';
import { codePane, type CodeLine } from '../../../tooling/code-blocks.ts';
import { loadHighlighter } from './highlight.ts';

const counter = `import { state } from '@markless/core';

export default function Counter() @{
	let count = state(0);

	<>
		<button onClick={() => count++}>Count {count}</button>
		@if (count > 2) {
			<p class="many">That's {count}.</p>
		}
		<style>.many { color: teal; }</style>
	</>
}
`;

function decode(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (_, body: string) => {
		if (body[0] === '#')
			return String.fromCodePoint(
				body[1] === 'x' ? Number.parseInt(body.slice(2), 16) : Number(body.slice(1)),
			);
		return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[body.toLowerCase()] ?? body;
	});
}

/** One `char:style` per visible character, so two highlighters compare however they split runs. */
function painted(runs: readonly { readonly text: string; readonly style?: string }[]): string[] {
	return runs.flatMap((run) =>
		[...run.text].filter((char) => char.trim()).map((char) => `${char}:${run.style ?? ''}`),
	);
}

/** A pane line's runs in reading order, its bare text as unstyled runs. */
function paneRuns(line: CodeLine): { text: string; style?: string }[] {
	return [
		...line.runs.flatMap((run) => [...(run.lead ? [{ text: run.lead }] : []), { text: run.text, style: run.style }]),
		...(line.tail ? [{ text: line.tail }] : []),
	];
}

function runsOf(markup: string): { text: string; style?: string }[] {
	return [...markup.matchAll(/<span style="([^"]*)">([^<]*)<\/span>|([^<]+)/g)].map((match) =>
		match[3] === undefined
			? { text: decode(match[2]!), style: match[1] }
			: { text: decode(match[3]) },
	);
}

// Starting the highlighter takes up to 5 s on CI and belongs to no test, so each test keeps its own limit.
beforeAll(async () => {
	const [highlighter] = await Promise.all([
		loadHighlighter(['counter.tsui']),
		codePane({ name: 'counter.tsui', code: counter }),
	]);
	// The first line painted compiles the grammar.
	highlighter.lines(counter, 'counter.tsui');
}, 60_000);

describe('browser highlighter', () => {
	it('paints each line of a .tsui file as the build does, and returns one entry per line', async () => {
		const highlighter = await loadHighlighter(['counter.tsui']);
		const pane = await codePane({ name: 'counter.tsui', code: counter });
		const lines = highlighter.lines(pane.code, 'counter.tsui');
		expect(lines).toHaveLength(pane.code.split('\n').length);
		expect(lines.map((line) => painted(runsOf(line)))).toEqual(
			pane.lines.map((line) => painted(paneRuns(line))),
		);
	});

	it('keeps a trailing empty line, so a new last line has a row under the caret', async () => {
		const highlighter = await loadHighlighter(['x.ts']);
		expect(highlighter.lines('a\n', 'x.ts')).toHaveLength(2);
	});

	it('paints a .ts file as the build does, loading its grammar only for a block that has one', async () => {
		const code = 'const cast = <T,>(value: unknown) => value as T;\nexport type Pair = [number, string];\n';
		const pane = await codePane({ name: 'pair.ts', code });
		const highlighter = await loadHighlighter(['pair.ts']);
		expect(highlighter.lines(pane.code, 'pair.ts').map((line) => painted(runsOf(line)))).toEqual(
			pane.lines.map((line) => painted(paneRuns(line))),
		);
	});

	it('paints the same colours when the machine is slow', async () => {
		const code = 'export type Pair = [number, string];';
		const highlighter = await loadHighlighter(['pair.ts']);
		const quick = [highlighter.lines(code, 'pair.ts'), (await codePane({ name: 'pair.ts', code })).lines];
		let now = Date.now();
		const clock = vi.spyOn(Date, 'now').mockImplementation(() => (now += 600));
		try {
			expect([highlighter.lines(code, 'pair.ts'), (await codePane({ name: 'pair.ts', code })).lines]).toEqual(quick);
		} finally {
			clock.mockRestore();
		}
	});
});
