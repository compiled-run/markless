import { describe, expect, it } from 'vitest';
import { addSyntaxTips } from './syntax-tips.ts';
import { CONSTRUCT_DOCS } from './tsui-docs.ts';
import { loadParsers } from './docs-data.ts';

const tips = async (source: string) => addSyntaxTips(source, (await loadParsers()).mdxToHast);
const count = (text: string, part: string) => text.split(part).length - 1;

describe('syntax tips in prose', () => {
	it('explains the first mention of a construct in a section with the code-block wording', async () => {
		const out = await tips('Use `@if` here, and `@if` again.\n');
		expect(count(out, 'class="tsui-hover"')).toBe(1);
		expect(out).toContain('tabindex="0"');
		expect(out).toContain('<code>@if</code>');
		const tree = (await loadParsers()).mdxToHast(out) as { children: unknown[] };
		const text = JSON.stringify(tree);
		expect(text).toContain(JSON.stringify(CONSTRUCT_DOCS['@if']!.doc));
		expect(count(text, '"value":"@if"')).toBe(3);
	});

	it('starts again after each heading', async () => {
		const out = await tips('`@for` once.\n\n## Next\n\n`@for` and `@for`.\n\n### Deeper\n\n`@for`\n');
		expect(count(out, 'class="tsui-hover"')).toBe(3);
	});

	it('marks each construct on its own, and the prose spelling of @{', async () => {
		const out = await tips('`@try`, `@pending`, `@catch`, `@{ }` and `@try`.\n');
		expect(count(out, 'class="tsui-hover"')).toBe(4);
		expect(out).toContain('&#123;');
	});

	it('leaves code that is not exactly a construct, code in headings, links and fences alone', async () => {
		const source = '## About `@if`\n\n`@if (x)` and [`@for`](/x) and `state()`.\n\n```tsui\n@if (a) {}\n```\n';
		expect(await tips(source)).toBe(source);
	});

	it('keeps what is around the chip byte for byte', async () => {
		const out = await tips('Before é `@switch` after.\n');
		expect(out.startsWith('Before é <span')).toBe(true);
		expect(out.endsWith('</span> after.\n')).toBe(true);
	});

	it('opens a link that leaves the site in a new tab, and leaves site links alone', async () => {
		const out = await tips('See [the *array* methods](https://developer.mozilla.org/Array#x) and [State](/concepts/state) and [home](https://markless.dev/start).\n');
		expect(out).toContain('<a href="https://developer.mozilla.org/Array#x" target="_blank" rel="noopener">the *array* methods</a>');
		expect(out).toContain('[State](/concepts/state)');
		expect(out).toContain('[home](https://markless.dev/start)');
		const tree = JSON.stringify((await loadParsers()).mdxToHast(out));
		expect(tree).toContain('"name":"target","value":"_blank"');
		expect(tree).toContain('"tagName":"em"');
	});
});

it('wraps the same words when an emoji comes before them', async () => {
	const source = 'Use `@if` here.\n';
	expect(await tips(`🎉 Done\n\n${source}`)).toBe(`🎉 Done\n\n${await tips(source)}`);
	expect(await tips(source)).not.toBe(source);
});
