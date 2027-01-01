import { expect, test } from 'vitest';
import { readValuesApart } from '../../src/vite/markdown-values.ts';

const found = async () => true;

test.each([
	[
		"import { frontmatter } from './a.mdx';",
		'import { frontmatter } from "./a.mdx.frontmatter.js";',
	],
	[
		"import Post, { frontmatter as details, md } from './a.mdx';",
		'import Post from "./a.mdx"; import { frontmatter as details } from "./a.mdx.frontmatter.js"; import { md } from "./a.mdx.text.js";',
	],
	[
		"export { default as Post, md as text } from './a.mdx';",
		'export { default as Post } from "./a.mdx"; export { md as text } from "./a.mdx.text.js";',
	],
])('%s', async (code, read) => {
	expect(await readValuesApart(`${code}\nlater();`, '/app/posts.ts', found)).toBe(`${read}\nlater();`);
});

test('no line moves, and imports with nothing to read apart stay as written', async () => {
	expect(await readValuesApart("import {\n\tmd,\n} from './a.mdx';\nlater();", '/app/posts.ts', found)).toBe(
		'import { md } from "./a.mdx.text.js";\n\n\nlater();',
	);
	for (const code of [
		"import Post from './a.mdx';",
		"import * as post from './a.mdx';",
		"import type { frontmatter } from './a.mdx';",
		"import md from './a.mdx?raw';",
		"import { md } from './a.ts';",
	])
		expect(await readValuesApart(code, '/app/posts.ts', found)).toBe(code);
	const missing = "import { md } from './a.mdx';";
	expect(await readValuesApart(missing, '/app/posts.ts', async () => false)).toBe(missing);
});
