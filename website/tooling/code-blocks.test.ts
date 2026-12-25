import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { corpus } from '../components/docs/code/incremental-corpus.ts';
import { codeBlockKey } from '../components/docs/code/prefetch-key.ts';
import {
	codePane,
	FIRST_TAB,
	findCodeBlocks,
	PAGE_STYLE,
	rewriteCodeBlocks,
	scopedPageStyle,
} from './code-blocks.ts';
import { PLAIN_STYLE } from './shiki-surface.ts';
import { siteOrigin } from '../nav.ts';

const SHARED_SHEET = readFileSync(new URL('../components/docs/code/style.css', import.meta.url), 'utf8');

const PAGE = '/site/pages/concepts/demo.mdx';

const page = `import Sidebar from '../../components/docs/sidebar.tsrx';

# Demo

\`\`\`tsrx
<Code>
\`\`\`

<Code note="Try it">
\`\`\`tsrx title="Panel.tsrx"
import { label } from './text.ts';

export default function Panel() @{
	<p>{label}</p>
}
\`\`\`

\`\`\`ts title="text.ts"
export const label: string = 'hi';
\`\`\`
</Code>

After.
`;

describe('findCodeBlocks', () => {
	it('reads a <Code> whose note contains a > or quotes of the other kind', () => {
		const withArrow = page.replace('<Code note="Try it">', `<Code note="Type <b>{count}</b>, then watch 'it' > 0">`);
		const [block] = findCodeBlocks(withArrow, PAGE);
		expect(block?.attributes).toBe(`note="Type <b>{count}</b>, then watch 'it' > 0"`);
	});

	it('reads a braced attribute that nests objects and strings holding braces and backticks', () => {
		const steps = "showUpdates steps={[{ label: 'Show `{shots}` twice', rewrites: 2 }, { label: \"it's }\", shows: '>' }]}";
		const [block] = findCodeBlocks(page.replace('<Code note="Try it">', `<Code ${steps}>`), PAGE);
		expect(block?.attributes).toBe(steps);
	});

	it('reads each titled fence inside <Code> as a file and skips <Code> inside a fence', () => {
		const [block, ...rest] = findCodeBlocks(page, PAGE);
		expect(rest).toEqual([]);
		expect(block?.attributes).toBe('note="Try it"');
		expect(block?.files.map((file) => file.name)).toEqual(['Panel.tsrx', 'text.ts']);
		expect(block?.files[1]?.code).toBe("export const label: string = 'hi';\n");
		expect(page.split('\n')[block!.startLine]).toBe('<Code note="Try it">');
		expect(page.split('\n')[block!.endLine]).toBe('</Code>');
	});

	it.each([
		['an untitled fence', '<Code>\n```tsrx\nx\n```\n</Code>', /needs title=/],
		['prose inside the block', '<Code>\nhello\n</Code>', /only titled code fences/],
		['no .tsrx file', '<Code>\n```ts title="a.ts"\nx\n```\n</Code>', /at least one \.tsrx/],
		[
			'an entry that names no .tsrx fence',
			'<Code entry="C.tsrx">\n```tsrx title="A.tsrx"\nx\n```\n```ts title="C.ts"\nx\n```\n</Code>',
			/entry="C\.tsrx" names no \.tsrx fence/,
		],
		[
			'a fence titled like the generated module',
			'<Code>\n```tsrx title="block.tsrx"\nx\n```\n</Code>',
			/block\.tsrx/,
		],
		[
			'a repeated title',
			'<Code>\n```ts title="a.ts"\nx\n```\n```ts title="a.ts"\nx\n```\n</Code>',
			/both titled/,
		],
		['an unknown extension', '<Code>\n```js title="a.js"\nx\n```\n</Code>', /not a file name/],
		['a missing </Code>', '<Code>\n```tsrx title="A.tsrx"\nx\n```\n', /never closed/],
	])('rejects %s and names the line', (_, source, message) => {
		expect(() => findCodeBlocks(source, PAGE)).toThrow(message);
		expect(() => findCodeBlocks(source, PAGE)).toThrow(/demo\.mdx:\d+:/);
	});
});

const twoFiles = `<Code note="Edit the card">
\`\`\`tsrx title="Page.tsrx"
import Card from './Card.tsrx';

export default function Page() @{
	<Card />
}
\`\`\`

\`\`\`tsrx title="Card.tsrx"
export default function Card() @{
	<p>card</p>
}
\`\`\`
</Code>
`;

// The first highlight stands up shiki and the quick-info TypeScript program, seconds on a cold runner.
beforeAll(() => codePane({ name: 'Warm.tsrx', code: 'export default function Warm() {}' }), 60_000);

describe('several .tsrx files in one block', () => {
	it('runs the first .tsrx fence when no entry is named', () => {
		const [block] = findCodeBlocks(twoFiles, PAGE);
		expect(block?.entry).toBe('Page.tsrx');
		expect(block?.files.map((file) => file.name)).toEqual(['Page.tsrx', 'Card.tsrx']);
	});

	it('runs the fence entry= names and keeps entry= off the component', async () => {
		const named = twoFiles.replace('<Code note="Edit the card">', '<Code entry="Card.tsrx" note="Edit the card">');
		const [block] = findCodeBlocks(named, PAGE);
		expect(block?.entry).toBe('Card.tsrx');
		expect(block?.attributes).toBe('note="Edit the card"');

		const written = new Map<string, string>();
		await rewriteCodeBlocks(named, PAGE, '/site', (path, text) => written.set(path, text));
		const dir = '/site/components/docs/code/generated/concepts-demo-1';
		const module = written.get(`${dir}/block.tsrx`) ?? '';
		expect(module).toContain('import Starter from "./Card.tsrx";');
		expect(module).toContain('<Code files={files} panes={panes} note="Edit the card" sharedStyle stylesheets={[sheet0]}>');
		const files = JSON.parse(/const files = (.*);/.exec(module)?.[1] ?? '[]') as { name: string }[];
		expect(files.map((file) => file.name)).toEqual(['Card.tsrx', 'Page.tsrx', PAGE_STYLE]);
		const panes = JSON.parse(/const panes = (.*);/.exec(module)?.[1] ?? '[]') as { name: string }[];
		expect(panes.map((pane) => pane.name)).toEqual(['Page.tsrx', 'Card.tsrx', PAGE_STYLE]);
		const tabs = JSON.parse(/const panes = (.*);/.exec(module)?.[1] ?? '[]') as { tab: string }[];
		expect(tabs.map((pane) => pane.tab)).toEqual([FIRST_TAB, 'Card.tsrx', PAGE_STYLE]);
	});

	it('writes every .tsrx file beside the module so the entry\'s relative imports resolve', async () => {
		const written = new Map<string, string>();
		await rewriteCodeBlocks(twoFiles, PAGE, '/site', (path, text) => written.set(path, text));
		const dir = '/site/components/docs/code/generated/concepts-demo-1';
		expect(written.get(`${dir}/Page.tsrx`)).toContain("import Card from './Card.tsrx';");
		expect(written.get(`${dir}/Card.tsrx`)).toContain('export default function Card()');
		expect(written.get(`${dir}/block.tsrx`)).toContain('import Starter from "./Page.tsrx";');
	});
});

const routed = (code: string) => `<Code ${code}>
\`\`\`tsrx title="pages/index.tsrx"
export default function Home() @{
	<a href="/kart">Kart</a>
}
\`\`\`

\`\`\`tsrx title="pages/racers/[name].tsrx"
export default function Racer({ params }: { params: { name: string } }) @{
	<h1>{params.name}</h1>
}
\`\`\`

\`\`\`ts title="api/laps.post.ts"
export default function ({ request }: { request: Request }) {
	return new Response(request.method);
}
\`\`\`
</Code>
`;

describe('a block with pages/ and api/ files', () => {
	it('takes file names with folders and brackets, and opens the page the router picks for its address', () => {
		const [block] = findCodeBlocks(routed('address="/racers/mo" note="Go"'), PAGE);
		expect(block?.files.map((file) => file.name)).toEqual(['pages/index.tsrx', 'pages/racers/[name].tsrx', 'api/laps.post.ts']);
		expect(block?.entry).toBe('pages/racers/[name].tsrx');
		expect(block?.route).toEqual({ address: '/racers/mo', params: { name: 'mo' }, status: 200 });
		expect(block?.attributes).toBe('note="Go"');
	});

	it('opens / when no address is given', () => {
		const [block] = findCodeBlocks(routed('note="Go"'), PAGE);
		expect(block?.entry).toBe('pages/index.tsrx');
		expect(block?.route).toEqual({ address: '/', params: {}, status: 200 });
	});

	it('matches the address on its path, as the frame does, and leaves the search to url', () => {
		const [block] = findCodeBlocks(routed('address="/racers/mo?lap=2#best"'), PAGE);
		expect(block?.entry).toBe('pages/racers/[name].tsrx');
		expect(block?.route).toEqual({ address: '/racers/mo?lap=2#best', params: { name: 'mo' }, status: 200 });
	});

	it.each([
		['an address no page answers', routed('address="/nowhere"'), '<Code address="/nowhere">', /No pages\/ file answers the address "\/nowhere"/],
		['two pages for one address', '<Code>\n```tsrx title="pages/[a].tsrx"\nx\n```\n```tsrx title="pages/[b].tsrx"\nx\n```\n</Code>', '', /Route conflict/],
		[
			'a link to a pattern none of its pages has',
			routed('address="/"').replace('<a href="/kart">', `<a href="/racer/[name]" params={{ name: 'mo' }}>`),
			'pages/index.tsrx',
			/Typed route error: \/racer\/\[name\] does not match any route in pages\//,
		],
	])('keeps what the router refuses in the block: %s', (_, source, file, message) => {
		const [block] = findCodeBlocks(source, PAGE);
		expect(block?.problems).toEqual([expect.objectContaining({ file, message: expect.stringMatching(message) })]);
		expect(block?.starters).toBeUndefined();
	});

	it("lowers a link to one of the block's own pages for the site's build, and leaves the tab's text as written", () => {
		const source = routed('address="/"').replace('<a href="/kart">', `<a href="/racers/[name]" params={{ name: 'mo' }}>`);
		const [block] = findCodeBlocks(source, PAGE);
		expect(block?.problems).toBeUndefined();
		expect(block?.starters?.find((file) => file.name === 'pages/index.tsrx')?.code).toContain('<a href="/racers/mo">');
		expect(block?.files.find((file) => file.name === 'pages/index.tsrx')?.code).toContain('<a href="/racers/[name]"');
	});

	it('leaves a block without pages/ or api/ files unrouted', () => {
		const [block] = findCodeBlocks(twoFiles, PAGE);
		expect(block?.route).toBeUndefined();
	});

	it.each([
		['an address without pages', twoFiles.replace('<Code note', '<Code address="/" note'), /address= needs pages\//],
		['a folder that climbs out', '<Code>\n```tsrx title="../A.tsrx"\nx\n```\n</Code>', /not a file name/],
	])('rejects %s', (_, source, message) => {
		expect(() => findCodeBlocks(source, PAGE)).toThrow(message);
	});

	it('wraps the starter page in the routed stage and hands it the props the frame gives a page', async () => {
		const written = new Map<string, string>();
		await rewriteCodeBlocks(routed('address="/racers/mo?lap=2"'), PAGE, '/site', (path, text) => written.set(path, text));
		const dir = '/site/components/docs/code/generated/concepts-demo-1';
		const module = written.get(`${dir}/block.tsrx`) ?? '';
		expect(module).toContain('import RoutedStage from "../../routed-stage.tsrx";');
		expect(module).toContain('import Starter from "./_pages/racers/[name].tsrx";');
		expect(module).toContain('<RoutedStage address={"/racers/mo?lap=2"}>');
		expect(module).toContain('import FirstPress from "../../first-press.tsrx";');
		expect(module).toMatch(/@\{\n\t<>\n\t<Code [^\n]*\n[\s\S]*<\/Code>\n\t<FirstPress \/>\n\t<\/>\n\}/);
		expect(module).toContain(`<Starter params={{"name":"mo"}} />`);
		expect(written.get(`${dir}/api/laps.post.ts`)).toContain('new Response(request.method)');
		expect([...written.keys()].filter((path) => path.startsWith(dir)).sort()).toEqual(
			['_pages/index.tsrx', '_pages/racers/[name].tsrx', 'api/laps.post.ts', 'block.tsrx', PAGE_STYLE].map((name) => `${dir}/${name}`),
		);
		const panes = JSON.parse(/const panes = (.*);/.exec(module)?.[1] ?? '[]') as { dir: string; stem: string; ext: string }[];
		expect(panes.map((pane) => pane.dir + pane.stem + pane.ext)).toEqual(['pages/index.tsrx', 'pages/racers/[name].tsrx', 'api/laps.post.ts', PAGE_STYLE]);
	});

	it.each([
		['takes them by name', '{ params, url, status }: { params: { name: string }; url: URL; status: number }'],
		['takes them whole', 'props: { params: { name: string }; url: URL; status: number }'],
	])('hands a page that %s the url and status the frame gives it', async (_, parameter) => {
		const written = new Map<string, string>();
		const source = routed('address="/racers/mo?lap=2"').replace('{ params }: { params: { name: string } }', parameter);
		await rewriteCodeBlocks(source, PAGE, '/site', (path, text) => written.set(path, text));
		const module = written.get('/site/components/docs/code/generated/concepts-demo-1/block.tsrx') ?? '';
		expect(module).toContain(`<Starter params={{"name":"mo"}} status={200} url={new URL("${siteOrigin}/racers/mo?lap=2")} />`);
	});

	it('writes a refused block with its problems and no starter, so the rest of the page renders', async () => {
		const written = new Map<string, string>();
		await rewriteCodeBlocks(routed('address="/nowhere"'), PAGE, '/site', (path, text) => written.set(path, text));
		const module = written.get('/site/components/docs/code/generated/concepts-demo-1/block.tsrx') ?? '';
		expect(module).not.toContain('import Starter');
		expect(module).toContain('<RoutedStage address={"/nowhere"} />');
		expect(module).toContain('import FirstPress from "../../first-press.tsrx";');
		expect(module).toMatch(/@\{\n\t<>\n\t<Code [^\n]*\n[\s\S]*<\/Code>\n\t<FirstPress \/>\n\t<\/>\n\}/);
		expect(module).toMatch(/ problems=\{\[\{"file":"<Code address=\\"\/nowhere\\">","line":0,"column":0,"message":"No pages\/ file answers/);
	});
});

const gated = (gate: string, extra = '') => `<Code>
\`\`\`ts title="middleware/gate.ts"
import type { MiddlewareHttpContext } from '@markless/router';

export default function gate(http: MiddlewareHttpContext) {
${gate}
}
\`\`\`

\`\`\`ts title="middleware/user.ts"
import type { MiddlewareHttpContext } from '@markless/router';

export default async function user(http: MiddlewareHttpContext) {
	await Promise.resolve();
	(http.locals as { user?: string }).user = 'nobody yet';
}
\`\`\`

\`\`\`tsrx title="pages/index.tsrx"
export default function Home({ http }: { http: { locals: { user?: string } } }) @{
	<p>Hello {http.locals.user}</p>
}
\`\`\`

\`\`\`tsrx title="pages/signin.tsrx"
export default function SignIn({ http }: { http: { locals: { user?: string } } }) @{
	<p>Sign in, {http.locals.user}</p>
}
\`\`\`
${extra}</Code>
`;

const redirectToSignin = `	if (http.url.pathname !== '/signin' && !http.request.headers.get('cookie')?.includes('user='))
		return new Response(null, { status: 303, headers: { location: '/signin' } });`;

describe('a routed block with middleware/ files', () => {
	const root = mkdtempSync(join(tmpdir(), 'code-blocks-middleware-'));
	afterAll(() => rmSync(root, { recursive: true, force: true }));
	const generated = (name: string) => readFileSync(join(root, 'components/docs/code/generated/concepts-demo-1', name), 'utf8');

	it('opens the starter where its middleware sends a first visit, with what it stored, importing the written files under Node', async () => {
		await rewriteCodeBlocks(gated(redirectToSignin), PAGE, root);
		const module = generated('block.tsrx');
		expect(module).toContain('<RoutedStage address={"/signin"}>');
		expect(module).toContain('import Starter from "./_pages/signin.tsrx";');
		expect(module).toContain('import { starterHttp } from "../../starter-http.ts";');
		expect(module).toContain(`<Starter http={starterHttp({"user":"nobody yet"}, "${siteOrigin}/signin")} />`);
		expect(generated('middleware/gate.ts')).toContain('export default function gate');
	});

	it('imports an edited middleware file again', async () => {
		await rewriteCodeBlocks(gated(''), PAGE, root);
		expect(generated('block.tsrx')).toContain('<RoutedStage address={"/"}>');
		expect(generated('block.tsrx')).toContain('import Starter from "./_pages/index.tsrx";');
	});

	it("shows an answer its middleware gives instead of a page as the frame shows it, with no page", async () => {
		await rewriteCodeBlocks(gated("\treturn new Response('Who are you?', { status: 401, statusText: 'Unauthorized' });"), PAGE, root);
		const module = generated('block.tsrx');
		expect(module).toContain('<RoutedStage address={"/"}>\n\t\t\t<pre class="code-response">{"401 Unauthorized\\n\\nWho are you?"}</pre>\n\t\t</RoutedStage>');
		expect(module).not.toContain('import Starter');
		expect(module).not.toContain('starterHttp');
	});

	it('keeps a middleware file that does not load as the block\'s problem', async () => {
		const written = new Map<string, string>();
		await rewriteCodeBlocks(gated(redirectToSignin), PAGE, '/site', (path, text) => written.set(path, text), async (path) => {
			throw new Error(`cannot load ${path.slice(path.lastIndexOf('/') + 1)}`);
		});
		const module = written.get('/site/components/docs/code/generated/concepts-demo-1/block.tsrx') ?? '';
		expect(module).toContain('<RoutedStage address={"/"} />');
		expect(module).toMatch(/problems=\{\[\{"file":"middleware\/gate\.ts","line":0,"column":0,"message":"cannot load gate\.ts"/);
	});

	it('hands no http to a page of a block without middleware unless it names it', async () => {
		const written = new Map<string, string>();
		const source = routed('address="/racers/mo"').replace('{ params }: { params: { name: string } }', '{ params, http }: { params: { name: string }; http: { url: URL } }');
		await rewriteCodeBlocks(source, PAGE, '/site', (path, text) => written.set(path, text));
		const module = written.get('/site/components/docs/code/generated/concepts-demo-1/block.tsrx') ?? '';
		expect(module).toContain(`<Starter params={{"name":"mo"}} http={starterHttp({}, "${siteOrigin}/racers/mo")} />`);
	});
});

describe('rewriteCodeBlocks', () => {
	it('swaps each block for a generated module and writes the starter files beside it', async () => {
		const written = new Map<string, string>();
		const next = await rewriteCodeBlocks(page, PAGE, '/site', (path, text) =>
			written.set(path, text),
		);
		expect(next).toMatch(
			/^import CodeBlock1 from "\.\.\/\.\.\/components\/docs\/code\/generated\/concepts-demo-1\/block\.tsrx";\n\n/,
		);
		expect(next).toContain('\n<CodeBlock1 />\n');
		expect(next).not.toContain('title="Panel.tsrx"');
		expect(next).toContain('```tsrx\n<Code>\n```');
		expect(next?.split('\n').length).toBe(page.split('\n').length + 2);

		const dir = '/site/components/docs/code/generated/concepts-demo-1';
		expect(written.get(`${dir}/text.ts`)).toBe("export const label: string = 'hi';\n");
		expect(written.get(`${dir}/Panel.tsrx`)).toContain('export default function Panel()');
		const module = written.get(`${dir}/block.tsrx`) ?? '';
		expect(module).toContain('import Code from "../../../code.tsrx";');
		expect(module).toContain('import Starter from "./Panel.tsrx";');
		expect(module).toContain('<Code files={files} panes={panes} note="Try it" sharedStyle stylesheets={[sheet0]}>');
		expect(module).toContain('<Starter />');
		expect(module).not.toContain('FirstPress');
	});

	it.each([
		['payload', true],
		['payload={true} warnings', true],
		['payloads', false],
		['payload={false}', false],
	])('links the first-press script beside a block written <Code %s> only when its payload starter is inert', async (written, links) => {
		const files = new Map<string, string>();
		await rewriteCodeBlocks(page.replace('<Code note="Try it">', `<Code ${written}>`), PAGE, '/site', (path, text) => files.set(path, text));
		const module = files.get('/site/components/docs/code/generated/concepts-demo-1/block.tsrx') ?? '';
		expect(module.includes('<FirstPress />')).toBe(links);
	});

	it('leaves a page without blocks alone and drops a now-unused Code import', async () => {
		expect(await rewriteCodeBlocks('# Plain\n', PAGE, '/site', () => {})).toBeUndefined();
		const withImport = `import Code from '../../components/docs/code.tsrx';\n\n${page}`;
		const next = await rewriteCodeBlocks(withImport, PAGE, '/site', () => {});
		expect(next).not.toMatch(/^import Code /m);
	});
});

describe('the shared style.css tab', () => {
	const dir = '/site/components/docs/code/generated/concepts-demo-1';
	const filesOf = (module: string) =>
		JSON.parse(/const files = (.*);/.exec(module)?.[1] ?? '[]') as { name: string; code: string }[];

	it('adds the site sheet as the last tab of a block without a .css fence and links its scoped copy', async () => {
		const written = new Map<string, string>();
		await rewriteCodeBlocks(page, PAGE, '/site', (path, text) => written.set(path, text));
		const module = written.get(`${dir}/block.tsrx`) ?? '';
		const files = filesOf(module);
		expect(files.map((file) => file.name)).toEqual(['Panel.tsrx', 'text.ts', PAGE_STYLE]);
		expect(files.at(-1)?.code).toBe(SHARED_SHEET);
		expect(written.get(`${dir}/${PAGE_STYLE}`)).toBe(SHARED_SHEET);
		expect(module).toContain('import sheet0 from "../page-style.css?url";');
		expect(written.get('/site/components/docs/code/generated/page-style.css')).toBe(scopedPageStyle(SHARED_SHEET));
	});

	it('leaves a block that brings its own .css fence with only its own sheet', async () => {
		const own = page.replace(
			'```ts title="text.ts"',
			'```css title="look.css"\np { color: red; }\n```\n\n```ts title="text.ts"',
		);
		const written = new Map<string, string>();
		await rewriteCodeBlocks(own, PAGE, '/site', (path, text) => written.set(path, text));
		const module = written.get(`${dir}/block.tsrx`) ?? '';
		expect(filesOf(module).map((file) => file.name)).toEqual(['Panel.tsrx', 'look.css', 'text.ts']);
		expect(module).toContain('import sheet0 from "./look.css?url";');
		expect(module).not.toContain('sharedStyle');
	});

	const pages = fileURLToPath(new URL('../pages/', import.meta.url));
	const everyPage = readdirSync(pages, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.mdx'));
	const listed = new Set(corpus.map((block) => codeBlockKey(block.files)));
	// Rewrites and highlights a page's blocks: a page with many takes over 5 s on a CI runner.
	it.each(everyPage)('names each block of %s by the key the prefetch manifest lists it under', async (file) => {
		const written = new Map<string, string>();
		await rewriteCodeBlocks(readFileSync(join(pages, file), 'utf8'), join(pages, file), '/site', (path, text) => written.set(path, text));
		const unlisted = [...written].filter(([path, module]) => path.endsWith('/block.tsrx') && !listed.has(codeBlockKey(filesOf(module))));
		expect(unlisted.map(([path]) => path)).toEqual([]);
	}, 30_000);

	it('confines the in-page copy to the result boxes of blocks without their own stylesheet, reading body as that box', () => {
		const scoped = scopedPageStyle('body {\n\tcolor: red;\n}\n\nh1,\nbody p {\n\tmargin: 0;\n}\n');
		expect(scoped).toBe('@scope (.code-stage[data-shared-style]) {\n:scope {\n\tcolor: red;\n}\n\nh1,\n:scope p {\n\tmargin: 0;\n}\n}\n');
	});

	it('fits the code column beside the preview', () => {
		const wide = SHARED_SHEET.split('\n').filter((line) => line.replaceAll('\t', '  ').length > 50);
		expect(wide).toEqual([]);
	});

	it('fits every file of every State page block in the code column', () => {
		const path = fileURLToPath(new URL('../pages/concepts/state.mdx', import.meta.url));
		const wide = findCodeBlocks(readFileSync(path, 'utf8'), path).flatMap((block) =>
			block.files.flatMap((file) =>
				file.code
					.split('\n')
					.filter((line) => line.replaceAll('\t', '  ').length > 50)
					.map((line) => `${file.name} (line ${block.startLine + 1}): ${line}`),
			),
		);
		expect(wide).toEqual([]);
	});
});

describe('codePane', () => {
	it('keeps every character of the file and colours runs with the site highlighter', async () => {
		const code =
			"import { state } from '@markless/core';\n\nexport default function A() @{\n\t<p>{1}</p>\n}\n";
		const pane = await codePane({ name: 'A.tsrx', code });
		const text = (line: (typeof pane.lines)[number]) =>
			line.runs.map((run) => (run.lead ?? '') + run.text).join('') + (line.tail ?? '');
		expect(pane.lines.map(text).join('\n')).toBe(code.replace(/\n$/, ''));
		expect(pane.lines[0]?.runs.some((run) => run.style.includes('--shiki-dark'))).toBe(true);
	});

	it('draws plain-coloured text and whitespace bare, and one span per stretch of one colour', async () => {
		const pane = await codePane({ name: 'A.tsrx', code: 'export default function A() @{\n\t<p class="x">{1}</p>\n}\n' });
		for (const line of pane.lines) {
			for (const run of line.runs) {
				expect(run.style).not.toBe(PLAIN_STYLE);
				expect(run.text.trim()).not.toBe('');
			}
			for (const [index, run] of line.runs.entries())
				if (index > 0 && !run.lead) expect(run.style).not.toBe(line.runs[index - 1]!.style);
		}
		expect(pane.lines[0]?.runs[0]?.text).toBe('export default function ');
		expect(pane.lines[1]?.runs[0]?.lead).toBe('\t<');
	});
});
