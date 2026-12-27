import { beforeAll, expect, test } from 'vitest';
import {
	addQuickInfoHovers,
	addTsuiHovers,
	disposeHighlighter,
	getHighlighter,
	renderFence,
	signaturePainter,
} from './highlight-code.ts';
import { LIGHT_THEME } from './shiki-surface.ts';
import { plainDoc } from './twoslash-quickinfo.ts';
import { ColourTable, DocRegistry, paneLines } from './ui-code-runs.ts';

// Starting the highlighter takes up to 5 s on CI and belongs to no test, so each test keeps its own limit.
beforeAll(async () => {
	await getHighlighter();
}, 60_000);

test('dark code is painted only in the site palette, never in a theme hex colour', async () => {
	const html = (await renderFence("const x = 'a'; // note\nfunction f(n: number) { return <div class={n}>{1}</div>; }", 'tsx'))!;
	const dark = [...new Set([...html.matchAll(/--shiki-dark:([^;"]+)/g)].map((match) => match[1]))].sort();
	expect(dark).toEqual([
		'var(--ink)',
		'var(--syntax-comment)',
		'var(--syntax-fn)',
		'var(--syntax-kw)',
		'var(--syntax-num)',
		'var(--syntax-str)',
		'var(--syntax-tag)',
		'var(--syntax-var)',
	]);
});

test('a type hover paints its signature in the code colours, and the doc stays plain text', async () => {
	const paint = signaturePainter(await getHighlighter());
	const html = addQuickInfoHovers(
		'<span style="color:#24292E">count</span>',
		'count',
		[{ start: 0, length: 5, signature: 'const count: number', doc: 'How many.' }],
		paint,
	);
	const title = /<span class="tsui-tip-title">(.*?)<\/span><span class="tsui-tip-body">/.exec(
		html,
	)![1]!;
	expect(title).toContain(
		'<span class="tsui-tip-code" style="color:#D73A49;--shiki-dark:var(--syntax-kw)">const</span>',
	);
	expect(title.replace(/<[^>]*>/g, '')).toBe('const count: number');
	expect(html).toContain('<span class="tsui-tip-body">How many.</span>');
	expect(html).toContain('aria-label="const count: number. How many."');
});

test('a token named in a painted signature does not grow a hover of its own inside the tip', async () => {
	const paint = signaturePainter(await getHighlighter());
	const typed = addQuickInfoHovers(
		'<span style="color:#24292E">x</span>',
		'x',
		[{ start: 0, length: 1, signature: 'const x: typeof state', doc: '' }],
		paint,
	);
	expect(addTsuiHovers(typed).match(/class="tsui-hover"/g)).toHaveLength(1);
});

test('a tag hover shows the tag in the code face beside the kind of element, not a painted type', async () => {
	const paint = signaturePainter(await getHighlighter());
	const html = addQuickInfoHovers(
		'<span style="color:#24292E">&lt;</span><span style="color:#22863A">section</span><span style="color:#24292E">&gt;</span>',
		'<section>',
		[{ start: 1, length: 7, signature: '<section>', kind: 'HTML element', doc: 'A section.' }],
		paint,
	);
	expect(html).toContain(
		'<span class="tsui-tip-title"><span class="tsui-tip-code">&lt;section&gt;</span> · HTML element</span>',
	);
	expect(html).toContain('data-doc-title="&lt;section&gt; · HTML element"');
	expect(html).toContain('aria-label="&lt;section&gt; · HTML element. A section."');
});

test('a TSUI keyword hover shows the keyword in the code face beside its kind', () => {
	const html = addTsuiHovers('<span style="color:#D73A49">state</span>');
	expect(html).toMatch(
		/<span class="tsui-tip-title"><span class="tsui-tip-code">state<\/span> · [^<]+<\/span>/,
	);
});

test('a doc comment reads as plain sentences, with its backticked names in the code face', async () => {
	const doc = plainDoc(
		'The **`ResizeObserver`** interface reports changes.\n\n[MDN Reference](https://developer.mozilla.org/docs/Web/API/ResizeObserver)',
	);
	expect(doc).toBe('The `ResizeObserver` interface reports changes.');
	expect(plainDoc('See [the guide](https://x.dev/g) first.')).toBe('See the guide first.');
	const html = addQuickInfoHovers(
		'<span style="color:#24292E">ro</span>',
		'ro',
		[{ start: 0, length: 2, signature: 'var ro: ResizeObserver', doc }],
		signaturePainter(await getHighlighter()),
	);
	expect(html).toContain(
		'<span class="tsui-tip-body">The <span class="tsui-tip-code">ResizeObserver</span> interface reports changes.</span>',
	);
	expect(html).toContain(
		'aria-label="var ro: ResizeObserver. The ResizeObserver interface reports changes."',
	);
});

test('a card hover keeps its signature colours as runs, and the tip copy still never becomes code', () => {
	const registry = new DocRegistry('t');
	const colours = new ColourTable();
	const html =
		'<pre><code><span style="color:#24292E"><span class="tsui-hover" tabindex="0" role="img" aria-label="x" data-doc-title="const x: number" data-doc="">x' +
		'<span class="tsui-tip" aria-hidden="true"><span class="tsui-tip-title"><span class="tsui-tip-code" style="color:#D73A49;--shiki-dark:var(--syntax-kw)">const</span>' +
		'<span class="tsui-tip-code" style="color:var(--ink);--shiki-dark:var(--ink)"> x: number</span></span><span class="tsui-tip-body"></span></span></span></span></code></pre>';
	const lines = paneLines(html, registry, colours);
	expect(lines[0]!.runs.map((run) => run.text)).toEqual(['x']);
	expect(registry.docs[0]!.sig).toEqual([
		{
			id: 's0',
			text: 'const',
			class: `${colours.classFor('color:#D73A49;--shiki-dark:var(--syntax-kw)')} tsui-tip-code`,
		},
		{
			id: 's1',
			text: ' x: number',
			class: `${colours.classFor('color:var(--ink);--shiki-dark:var(--ink)')} tsui-tip-code`,
		},
	]);
});

test('a doc pointed at twice keeps one copy of its title runs', () => {
	const registry = new DocRegistry('t');
	const token =
		'<span class="tsui-hover" data-doc-title="state · Watched value" data-doc="d">state<span class="tsui-tip"><span class="tsui-tip-title"><span class="tsui-tip-code">state</span> · Watched value</span><span class="tsui-tip-body">d</span></span></span>';
	paneLines(`<pre><code>${token} ${token}</code></pre>`, registry, new ColourTable());
	expect(registry.docs[0]!.sig).toEqual([
		{ id: 's0', text: 'state', class: 'tsui-tip-code' },
		{ id: 's1', text: ' · Watched value' },
	]);
});

test('a closed dev server gives its highlighter back, and the next fence gets a working one', async () => {
	const closed = await getHighlighter();
	await disposeHighlighter();
	expect(() => closed.codeToHtml('let a = 1', { lang: 'tsui', theme: LIGHT_THEME })).toThrow('disposed');
	const next = await getHighlighter();
	expect(next.codeToHtml('let a = 1', { lang: 'tsui', theme: LIGHT_THEME })).toContain('let');
});
