import { mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { createBuilder, type Plugin } from 'vite';
import { markless } from '../src/vite/index.ts';
import { marklessSourceAliases } from './helpers.ts';

const roots: string[] = [];
afterEach(async () => {
	for (const root of roots.splice(0)) await rm(root, { force: true, recursive: true });
});

const markdownModules: Plugin = {
	name: 'app-markdown',
	enforce: 'pre',
	transform: {
		filter: { id: /\.mdx$/ },
		handler: (code) => ({
			code: `export const frontmatter = { title: ${JSON.stringify(`made from ${code.trim()}`)} };`,
			map: null,
		}),
	},
};

test.each([
	['a file of the app', './post.mdx'],
	['a file a package exports alone', 'posts/post.mdx'],
])('%s that another plugin turns into a module keeps its named exports in an app without the router', async (_, specifier) => {
	const root = await realpath(await mkdtemp(join(tmpdir(), 'markless-other-markdown-')));
	roots.push(root);
	await mkdir(join(root, 'src'));
	await mkdir(join(root, 'node_modules/posts'), { recursive: true });
	for (const [file, text] of [
		[
			'index.html',
			'<html><body><div id="app"></div><script type="module" src="/src/main.ts"></script></body></html>',
		],
		[
			'src/main.ts',
			"import { render } from '@markless/core';\nimport { App } from './root.tsui';\nawait render(App, { target: document.querySelector('#app')! });\n",
		],
		['src/post.mdx', 'the words'],
		['node_modules/posts/post.mdx', 'the words'],
		[
			'node_modules/posts/package.json',
			'{"name":"posts","type":"module","exports":{"./post.mdx":"./post.mdx"}}',
		],
		[
			'src/root.tsui',
			`import { state } from '@markless/core';\nimport { frontmatter } from '${specifier}';\n\nexport function App() @{\n\tlet shown = state('');\n\t<button onClick={() => (shown = frontmatter.title)}>{shown}</button>\n}\n`,
		],
	] as const)
		await writeFile(join(root, file), text);
	const builder = await createBuilder({
		root,
		configFile: false,
		logLevel: 'silent',
		resolve: { alias: marklessSourceAliases(resolve(import.meta.dirname, '../../..')) },
		plugins: [markdownModules, markless()],
	});
	await builder.buildApp();
	const files = await readdir(join(root, 'dist'), { recursive: true });
	const scripts = await Promise.all(
		files.filter((file) => file.endsWith('.js')).map((file) => readFile(join(root, 'dist', file), 'utf8')),
	);
	expect(scripts.join('\n')).toContain('made from the words');
});
