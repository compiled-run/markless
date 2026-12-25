import { describe, expect, it } from 'vitest';
import { HTML_ELEMENTS } from '../../../tooling/html-elements.ts';
import { CONSTRUCT_DOCS, HANDLER_DOC, IDENTIFIER_DOCS } from '../../../tooling/tsrx-docs.ts';
import { createCompleter } from './completion-facts.ts';
import type { CodeFile } from './protocol.ts';

const blocks = `import { state, computed as derived } from '@markless/core';
import Badge from './badge.tsrx';

export default function Shelf({ title }: { title: string }) @{
	let open = state(true);
	const twice = derived(() => open ? 2 : 1);
	const LIMIT = 3;
	function flip() {
		open = !open;
	}

	<div>
		@if (open) {
			<p onClick={flip} el={null}>{title}</p>
		} @else if (twice) {
			<Badge value={LIMIT} />
		} @else {
			<p>c</p>
		}
		@for (const x of [1]; key x) {
			<p>{x}</p>
		} @empty {
			<p>none</p>
		}
		@try {
			<p>t</p>
		} @pending {
			<p>p</p>
		} @catch (error) {
			<p>{String(error)}</p>
		}
		@switch (title) {
			@case 'a': {
				<p>a</p>
			}
			@default: {
				<p>d</p>
			}
		}
		@{
			const q = 1;
			<p>{q}</p>
		}
		<style>.x { color: red; }</style>
	</div>
}
`;
const badge = `export default function Badge({ value }: { value: number }) @{\n\t<b>{value}</b>\n}\n`;
const files: CodeFile[] = [
	{ name: 'shelf.tsrx', code: blocks },
	{ name: 'badge.tsrx', code: badge },
];

function infoAt(needle: string, delta = 0, nth = 0, source = blocks) {
	const completer = createCompleter();
	completer.observe(files);
	let at = -1;
	for (let index = 0; index <= nth; index++) at = source.indexOf(needle, at + 1);
	if (at < 0) throw new Error(`${needle} is not in the source`);
	return completer.infoAt('shelf.tsrx', source, at + delta);
}

describe('hover info for TSRX constructs', () => {
	const construct = (needle: string, token: string, delta = 1) => {
		const info = infoAt(needle, delta);
		expect(info, needle).toMatchObject({ token, kind: CONSTRUCT_DOCS[token]!.kind, doc: CONSTRUCT_DOCS[token]!.doc });
		return info!;
	};

	it('explains each block keyword with the sentence the static code blocks show', () => {
		const at = construct('@if', '@if');
		expect(blocks.slice(at.start, at.end)).toBe('@if');
		construct('@else if', '@else if', 2);
		construct('@else {', '@else', 2);
		construct('@for', '@for');
		construct('@empty', '@empty');
		construct('@try', '@try');
		construct('@pending', '@pending');
		construct('@catch', '@catch');
		construct('@switch', '@switch');
		construct('@case', '@case');
		construct('@default', '@default');
		construct('@{\n\t\t\tconst q', '@{');
	});

	it('explains <style>, documented attributes and handlers', () => {
		expect(infoAt('style>', 1)).toMatchObject({ token: 'style', doc: IDENTIFIER_DOCS.style!.doc });
		expect(infoAt('el={', 1)).toMatchObject({ token: 'el', doc: IDENTIFIER_DOCS.el!.doc });
		expect(infoAt('onClick', 2)).toMatchObject({ token: 'onClick', kind: HANDLER_DOC.kind, doc: HANDLER_DOC.doc });
		expect(infoAt('<p onClick', 1)).toMatchObject({ token: 'p', kind: 'HTML element', doc: HTML_ELEMENTS.p });
	});

	it('explains a framework call by what it is imported as, aliases included', () => {
		expect(infoAt('state(true)', 1)).toMatchObject({ token: 'state', kind: IDENTIFIER_DOCS.state!.kind, doc: IDENTIFIER_DOCS.state!.doc });
		expect(infoAt('derived(()', 1)).toMatchObject({ token: 'derived', kind: IDENTIFIER_DOCS.computed!.kind });
	});

	it('explains the names in the import list too, the imported name and the alias alike', () => {
		expect(infoAt('state, computed', 1)).toMatchObject({ token: 'state', doc: IDENTIFIER_DOCS.state!.doc });
		expect(infoAt('computed as', 1)).toMatchObject({ token: 'computed', doc: IDENTIFIER_DOCS.computed!.doc });
		expect(infoAt('derived }', 1)).toMatchObject({ token: 'derived', doc: IDENTIFIER_DOCS.computed!.doc });
	});
});

describe('hover info for names, from the analyzer', () => {
	it('says what each name is and where it is declared', () => {
		expect(infoAt('open ?', 1)).toMatchObject({ token: 'open', kind: IDENTIFIER_DOCS.state!.kind, declared: { file: 'shelf.tsrx', line: 5 } });
		expect(infoAt('twice) {', 1)).toMatchObject({ token: 'twice', kind: IDENTIFIER_DOCS.computed!.kind, declared: { file: 'shelf.tsrx', line: 6 } });
		expect(infoAt('LIMIT}', 1)).toMatchObject({ token: 'LIMIT', kind: 'constant', declared: { file: 'shelf.tsrx', line: 7 } });
		expect(infoAt('flip}', 1)).toMatchObject({ token: 'flip', kind: 'function', declared: { file: 'shelf.tsrx', line: 8 } });
		expect(infoAt('{title}', 1)).toMatchObject({ token: 'title', kind: 'parameter', declared: { file: 'shelf.tsrx', line: 4 } });
		expect(infoAt('{x}', 1)).toMatchObject({ token: 'x', declared: { file: 'shelf.tsrx', line: 20 } });
	});

	it('follows an import from another block file to its declaration, and names a package import’s source', () => {
		expect(infoAt('<Badge', 2)).toMatchObject({ token: 'Badge', kind: 'import', from: './badge.tsrx', declared: { file: 'badge.tsrx', line: 1 } });
		expect(infoAt('Badge from', 1)).toMatchObject({ token: 'Badge', from: './badge.tsrx' });
	});

	it('covers the whole name, wherever in it the offset falls', () => {
		for (let delta = 0; delta < 5; delta++) {
			const info = infoAt('LIMIT}', delta)!;
			expect(blocks.slice(info.start, info.end)).toBe('LIMIT');
		}
	});

	it('answers nothing for globals, member names, text and whitespace', () => {
		expect(infoAt('String(', 1)).toBeNull();
		expect(infoAt('>none<', 2)).toBeNull();
		expect(infoAt('\n\t<div>', 0)).toBeNull();
	});

	it('reads the last version that parsed for a place the edit since has not touched', () => {
		const broken = blocks.replace('<p>none</p>', '<p>none');
		const info = infoAt('LIMIT}', 1, 0, broken)!;
		expect(broken.slice(info.start, info.end)).toBe('LIMIT');
		expect(info.fromLastGood).toBe(true);
	});
});

describe('the span a diagnostic names', () => {
	const span = (source: string, offset: number) => {
		const completer = createCompleter();
		const range = completer.problemSpan('shelf.tsrx', source, offset);
		return range && source.slice(range[0], range[1]);
	};

	it('is the parser’s own span for a syntax error, wherever on its line the compiler starts it', () => {
		const broken = blocks.replace('{x}</p>', '{x}</q>');
		expect(span(broken, broken.indexOf('q>'))).toBe('</q>');
		expect(span(broken, broken.indexOf('</q>'))).toBe('</q>');
	});

	it('is the smallest node starting where the compiler’s span starts, on its first line', () => {
		expect(span(blocks, blocks.indexOf('LIMIT}'))).toBe('LIMIT');
		expect(span(blocks, blocks.indexOf('{flip}') + 1)).toBe('flip');
		expect(span(blocks, blocks.indexOf('() => open'))).toBe('() => open ? 2 : 1)'.slice(0, -1));
		expect(span(blocks, blocks.indexOf('function flip'))).toBe('function flip() {');
	});

	it('is one character for a span with no width, the one before it at a line end', () => {
		const unclosed = blocks.replace("@case 'a'", "@case 'a");
		const at = unclosed.indexOf("'a") + 2;
		expect(span(unclosed, at)?.length).toBe(1);
	});
});
