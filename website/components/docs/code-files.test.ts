import { renderToString, type SsrRenderable } from '@markless/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { codePane, type CodePane } from '../../tooling/code-blocks.ts';
import CodeFiles from './code-files.tsui';

const code = "import { state } from '@markless/core';\n\nexport default function A() @{\n\t<p class=\"x\">{1 < 2}</p>\n}\n";

// The first pane starts a worker with shiki and a TypeScript server: 3 to 5 s on CI, paid here so the test keeps its own limit.
let pane: CodePane;
beforeAll(async () => {
	pane = await codePane({ name: 'A.tsui', code });
}, 60_000);

describe('CodeFiles', () => {
	it('draws plain-coloured text as bare text in the line, so a line holds only its coloured spans', async () => {
		const html = await renderToString(CodeFiles as unknown as SsrRenderable, { props: { panes: [pane] } });
		const pre = /<pre[^>]*>([\s\S]*?)<\/pre>/.exec(html)?.[1] ?? '';
		const lines = [...pre.matchAll(/<span class="line[^"]*">((?:(?!<span class="line)[\s\S])*?)<\/span>(?=<span class="line|$)/g)].map((match) => match[1]!);
		expect(lines).toHaveLength(pane.lines.length);
		const decode = (text: string) => text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');
		expect(lines.map((line) => decode(line.replace(/<[^>]+>/g, ''))).join('\n')).toBe(code.replace(/\n$/, ''));
		expect(pre).not.toContain('color:var(--ink);--shiki-dark:var(--ink)');
		expect(pre).not.toContain('<!--');
		expect(lines[3]).toMatch(/^\t&lt;<span/);
	});
});
