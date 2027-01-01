import { expect, test } from 'vitest';
import { buildSemanticGraph } from '../src/passes/semantic-graph/index.ts';

const drawn = async (tag: string, source = './launch.mdx') =>
	(
		await buildSemanticGraph({
			filename: 'src/App.tsui',
			source: `
import Launch from '${source}';
export default function App(given: { readonly tone: string }) @{
	const more = { tone: 'calm' };
	<main>${tag}</main>
}`,
		})
	).diagnostics.filter((item) => item.code === 'MARKLESS_MARKDOWN_TAKES_NO_PROPS');

test.each([
	['<Launch tone="calm" />', '`tone`'],
	['<Launch {...given} />', 'spread props'],
	['<Launch>words</Launch>', 'children'],
	['<Launch tone={more.tone}><b>words</b></Launch>', '`tone`, children'],
])('%s is an error that names what would be lost', async (tag, given) => {
	expect(await drawn(tag)).toMatchObject([
		{
			severity: 'error',
			message: `<Launch> is drawn from ./launch.mdx and is given ${given}. A Markdown file takes no props or children, so none of it would show.`,
			primarySpan: { filename: 'src/App.tsui' },
		},
	]);
});

test('a .md file is drawn by the same rule', async () => {
	expect(await drawn('<Launch tone="calm" />', './launch.md')).toHaveLength(1);
	expect(await drawn('<Launch />', './launch.md')).toEqual([]);
});

test('a Markdown file drawn with nothing, and a component given props, are fine', async () => {
	expect(await drawn('<Launch />')).toEqual([]);
	expect(await drawn('<Launch tone="calm">words</Launch>', './launch.tsui')).toEqual([]);
});

test('each named import of a Markdown file is read from a module of its own', async () => {
	const { moduleImports } = await buildSemanticGraph({
		filename: 'src/App.tsui',
		source: `
import Launch, { frontmatter as details, md } from './launch.mdx';
import { frontmatter } from './helpers.ts';
export default function App() @{
	<main title={details.title + frontmatter}>{md}<Launch /></main>
}`,
	});
	expect(moduleImports.map(({ localName, source }) => [localName, source])).toEqual([
		['Launch', './launch.mdx'],
		['details', './launch.mdx.frontmatter.js'],
		['md', './launch.mdx.text.js'],
		['frontmatter', './helpers.ts'],
	]);
});
