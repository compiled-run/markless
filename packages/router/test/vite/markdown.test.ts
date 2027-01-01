import { expect, test } from 'vitest';
import { parseSync } from 'rolldown/utils';
import {
	isMarkdownPage,
	markdownPagesPlugin,
	transformMarkdownPage,
} from '../../src/vite/markdown.ts';
import { transformMdxRoute } from '../../src/vite/mdx.ts';

const htmlOf = async (source: string) => {
	const code = await transformMarkdownPage(source, '/app/pages/a.md');
	expect(parseSync('page.js', code).errors).toEqual([]);
	const parts = /^const marklessMdxParts = (.*);$/m.exec(code)![1]!;
	return (JSON.parse(parts) as { html: string }[]).map((part) => part.html).join('');
};

test('code-like text in an .md page is text', async () => {
	expect(
		await htmlOf(
			"Write {braces} and a < b to <jo@example.com>.\n\nimport tea from 'pot'\n\nexport const cup = 1\n",
		),
	).toBe(
		`<p>Write {braces} and a &#x3C; b to <a href="mailto:jo@example.com">jo@example.com</a>.</p>
<p>import tea from 'pot'</p>
<p>export const cup = 1</p>`,
	);
});

test('HTML in an .md page is elements, with Markdown inside them', async () => {
	expect(
		await htmlOf('One<br>two.\n\n<details open>\n<summary>More</summary>\n\n**bold** {x}\n\n</details>\n'),
	).toBe(
		'<p>One<br>two.</p>\n<details open>\n<summary>More</summary>\n<p><strong>bold</strong> {x}</p>\n</details>',
	);
});

test('an .md page whose text is also MDX becomes the very module the .mdx page does', async () => {
	const source = `---
title: Tea
---

# Tea & more

| Tea | Cups |
| --- | ---: |
| Mint | 2 |

- [x] boil
- [ ] pour

~~Cold~~ https://example.com [Home](/)

\`\`\`ts title="a.ts"
const a = { b: 1 };
\`\`\`
`;
	const code = await transformMarkdownPage(source, '/app/pages/a.md');
	expect(code).toBe(await transformMdxRoute(source, '/app/pages/a.mdx'));
	expect(code).not.toContain('title: Tea');
	expect(code).toContain('<table>');
});

test('a <template>, whose content the parser drops, stops the build', async () => {
	await expect(
		transformMarkdownPage('<div>\n\n<template><b>x</b></template>\n\n</div>\n', '/app/pages/a.md'),
	).rejects.toThrow('remove the `<template>` from this page');
	expect(await htmlOf('`<template>`\n')).toBe('<p><code>&#x3C;template></code></p>');
});

test('only page files under pages/ are taken, and never another reader of the file', async () => {
	for (const query of ['', '?markless-route', '?markless-route&markless-reached-from=x'])
		expect(isMarkdownPage(`/app/pages/guide/[slug].md${query}`, '/app'), query).toBe(true);
	for (const id of [
		'/app/pages/a.md?raw',
		'/app/pages/a.md?url',
		'/app/pages/a.md?html',
		'/app/notes/a.md',
		'/app/content/pages/a.md',
		'/other/pages/a.md',
		'/app/pages/a.mdx',
	])
		expect(isMarkdownPage(id, '/app'), id).toBe(false);

	const plugin = markdownPagesPlugin();
	(plugin.configResolved as Function)({ root: '/app' });
	const { handler } = plugin.transform as { handler: Function };
	expect(await handler('# A', '/app/notes/a.md')).toBeUndefined();
	expect((await handler('# A', '/app/pages/a.md')).code).toContain('<h1>A</h1>');
});
