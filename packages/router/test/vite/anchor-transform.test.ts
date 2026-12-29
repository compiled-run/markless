import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'pathe';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { throwIfBlocked } from '@markless/bundler/rolldown';
import { __marklessRouteHref } from '../../src/vite/entries/route-href.ts';
import { anchorTransformPlugin, transformAnchorSource } from '../../src/vite/anchor-transform.ts';
import { discoverPageFiles } from '../../src/vite/route-typegen.ts';
import { parseSource } from '../../src/vite/tsrx-ast.ts';

const routePatterns = new Map([
	['/blog/[slug]', [{ name: 'slug', kind: 'dynamic' }]],
	['/docs/[...slug]', [{ name: 'slug', kind: 'catch-all' }]],
]);

let project = '';

beforeAll(async () => {
	project = await mkdtemp(join(tmpdir(), 'markless-anchors-'));
	await mkdir(join(project, 'pages/blog'), { recursive: true });
	await writeFile(join(project, 'pages/blog/[slug].tsui'), '');
});

afterAll(() => rm(project, { recursive: true, force: true }));

describe('anchor transform', () => {
	it.each(['@markless/router', '@markless/core/router'])(
		'compiles data-driven Link anchors from %s',
		async (entry) => {
			const source = `import { Link as RouteLink } from '${entry}';
export default function Menu({ pages, replace, scroll }) @{
	@for (const page of pages; key page.href) {
		<RouteLink href={page.href} class={page.active ? 'active' : 'link'} replace={replace} scroll={scroll} prefetch={false}><span>{page.title}</span></RouteLink>
	}
}`;
			const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
			const handler = (plugin.transform as { handler: Function }).handler;
			(plugin.configResolved as Function)({ root: project });
			const result = await handler.call({}, source, '/project/menu.tsui');
			expect(result?.code).toContain('<a data-markless-router-link');
			expect(result?.code).toContain('href={page.href}');
			expect(result?.code).toContain("class={page.active ? 'active' : 'link'}");
			expect(result?.code).toContain(
				"data-markless-router-replace={(replace) ? '' : undefined}",
			);
			expect(result?.code).toContain(
				"data-markless-router-scroll={(scroll) === false ? 'manual' : undefined}",
			);
			expect(result?.code).toContain('<span>{page.title}</span></a>');
			expect(result?.code).toContain('data-markless-router-prefetch="none"');
			expect(result?.code).not.toMatch(/\sprefetch=/);
		},
	);
	it('lowers per-link prefetch choices to a data attribute', async () => {
		const source = `import { Link } from '@markless/router';
export default function Nav({ mode }) @{
	<nav>
		<Link href="/a" prefetch={true}>A</Link>
		<Link href="/b" prefetch={false}>B</Link>
		<Link href="/c" prefetch>C</Link>
		<Link href="/d" prefetch={mode}>D</Link>
		<Link href="/e" prefetch="intent">E</Link>
		<Link href="/f" prefetch={'viewport'}>F</Link>
	</nav>
}`;
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		const handler = (plugin.transform as { handler: Function }).handler;
		(plugin.configResolved as Function)({ root: project });
		const result = await handler.call({}, source, '/project/nav.tsui');
		expect(result?.code).toContain('<a data-markless-router-link href="/a">A</a>');
		expect(result?.code).toContain(
			'<a data-markless-router-link href="/b" data-markless-router-prefetch="none">B</a>',
		);
		expect(result?.code).toContain('<a data-markless-router-link href="/c">C</a>');
		expect(result?.code).toContain(
			'<a data-markless-router-link href="/e" data-markless-router-prefetch="intent">E</a>',
		);
		expect(result?.code).toContain(
			'<a data-markless-router-link href="/f" data-markless-router-prefetch="viewport">F</a>',
		);
		expect(result?.code).toContain(
			'data-markless-router-prefetch={__marklessPrefetchAttribute(mode)}',
		);
		// A dynamic value is read once, through one helper import.
		expect(result?.code.match(/\(mode\)|\bmode\b(?=\))/g)).toHaveLength(1);
		expect(result?.code).toMatch(
			/^import \{ __marklessPrefetchAttribute \} from "@markless\/router";/,
		);
	});

	async function lowered(source: string) {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		const handler = (plugin.transform as { handler: Function }).handler;
		(plugin.configResolved as Function)({ root: project });
		return handler.call({}, source, '/project/nav.tsui');
	}

	it('lowers prefetch on a plain anchor the way it does on Link', async () => {
		const result = await lowered(`export default function Nav({ mode }) @{
	<nav>
		<a href="/b" prefetch={false}>B</a>
		<a href="/c" prefetch>C</a>
		<a href="/d" prefetch={mode}>D</a>
	</nav>
}`);
		expect(result?.code).toContain('<a href="/b" data-markless-router-prefetch="none">B</a>');
		expect(result?.code).toContain('<a href="/c">C</a>');
		expect(result?.code).toContain(
			'<a href="/d" data-markless-router-prefetch={__marklessPrefetchAttribute(mode)}>D</a>',
		);
	});

	it('lowers prefetch on a component for the compiler to check it reaches an anchor', async () => {
		const result = await lowered(`import { navbar } from '@markless/ui';
export default function Nav() @{
	<navbar.root>
		<navbar.itemlink href="/" prefetch={false}>Home</navbar.itemlink>
		<HomeLink href="/" prefetch={false}>Home</HomeLink>
	</navbar.root>
}`);
		expect(result?.code).toContain(
			'<navbar.itemlink href="/" data-markless-router-prefetch="none">Home</navbar.itemlink>',
		);
		expect(result?.code).toContain(
			'<HomeLink href="/" data-markless-router-prefetch="none">Home</HomeLink>',
		);
	});

	it('refuses prefetch on an element that is not an anchor', async () => {
		await expect(
			lowered(`export default function Nav() @{
	<button prefetch={false}>Theme</button>
}`),
		).rejects.toThrow(
			/MARKLESS_ELEMENT_ONLY_ATTRIBUTE_MISPLACED: `prefetch=\{false\}` on <button> does nothing/,
		);
	});

	it('lowers an href-less Link with data-driven children to the anchor the component renders', async () => {
		const source = `import { Link } from '@markless/router';
export default function Tag({ tag }) @{
	<Link class="nav-link"><i class="icon"></i>{tag}</Link>
}`;
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		const handler = (plugin.transform as { handler: Function }).handler;
		(plugin.configResolved as Function)({ root: project });
		const result = await handler.call({}, source, '/project/tag.tsui');
		expect(result?.code).toContain(
			'<a data-markless-router-link href="#" class="nav-link"><i class="icon"></i>{tag}</a>',
		);
	});

	it('lowers native route-pattern anchors and preserves normal props', () => {
		const source = `export default () => {
  const slug = "hello";

  return (
    <a class="post" href="/blog/[slug]" params={{ slug }} target="_self" aria-current="page" onClick={() => {}}>
      Post
    </a>
  );
};
`;

		const transformed = transform(source);

		expect(transformed).toContain(
			'import { __marklessRouteHref } from "virtual:markless-router/route-href";',
		);
		expect(transformed).toContain(
			'<a class="post" href={__marklessRouteHref("/blog/[slug]", { slug })} target="_self" aria-current="page" onClick={() => {}}>',
		);
		expect(transformed).not.toContain('params=');
	});

	it('does not rewrite static anchors or expression hrefs', () => {
		const source = `export default () => {
  const slug = "hello";

  return (
    <nav>
      <a href="/about">About</a>
      <a href={\`/blog/\${slug}\`}>Blog</a>
    </nav>
  );
};
`;

		expect(transform(source)).toBe(source);
	});

	it('lowers imported Link route patterns and preserves Link runtime props', () => {
		const source = `import { Link } from "@markless/router";

export default () => {
  const slug = "hello";

  return (
    <Link class="post" href="/blog/[slug]" params={{ slug }} prefetch={false} replace scroll={false}>
      Blog
    </Link>
  );
};
`;

		const transformed = transform(source);

		expect(transformed).toContain(
			'import { __marklessRouteHref } from "virtual:markless-router/route-href";',
		);
		expect(transformed).toContain(
			'<Link class="post" href={__marklessRouteHref("/blog/[slug]", { slug })} prefetch={false} replace scroll={false}>',
		);
		expect(transformed).not.toContain('params=');
	});

	it('keeps every line where it was written, so the build reports the line the author wrote', () => {
		const source = `import { Link } from "@markless/router";

export default () => <Link href="/blog/[slug]" params={{ slug: "a" + "b" }}>Blog</Link>;
`;
		const transformed = transform(source);
		expect(transformed).toContain('__marklessRouteHref("/blog/[slug]"');
		expect(transformed.split('\n')).toHaveLength(source.split('\n').length);
		expect(transformed.split('\n')[2]).toContain('<Link href={__marklessRouteHref(');
	});

	it('keeps the line breaks of a Link written over several lines', () => {
		const source = `import { Link } from "@markless/router";

export default ({ slug }) => (
	<Link
		href="/blog/[slug]"
		params={{ slug }}
	>
		Blog
	</Link>
);
`;
		const transformed = transform(source);
		expect(transformed).not.toContain('params=');
		expect(transformed.split('\n')).toHaveLength(source.split('\n').length);
		expect(transformed.split('\n')[7]).toContain('Blog');
	});

	it('lowers imported Link route patterns from the public markless/router entry', () => {
		const source = `import { Link } from "@markless/core/router";

export default function Home() {
	const slug = ["getting-started"];

	return <Link href="/docs/[...slug]" params={{ slug }}>
		Docs
	</Link>;
}
`;

		const transformed = transform(source);

		expect(transformed).toContain(
			'import { __marklessRouteHref } from "virtual:markless-router/route-href";',
		);
		expect(transformed).toContain(
			'<Link href={__marklessRouteHref("/docs/[...slug]", { slug })}>',
		);
		expect(transformed).not.toContain('params=');
	});

	it('runs as a Vite transform for TSUI modules', () => {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		expect(transformsId(plugin, '/project/pages/index.tsui')).toBe(true);
		expect(transformsId(plugin, '/project/pages/index.tsui?markless-symbols')).toBe(true);
	});

	it('leaves virtual modules, whose ids can end in .tsui, to the plugin that made them', () => {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);

		expect(
			transformsId(plugin, '\0virtual:markless:render-data:pages%2Fdocs%2Findex.tsui'),
		).toBe(false);
		expect(transformsId(plugin, '\0virtual:markless:payload:pages%2Fdocs%2Findex.tsui')).toBe(
			false,
		);
	});

	it('transforms route-pattern markup from ids with package-cache-looking segments', async () => {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		const transformHandler = (
			plugin.transform as {
				handler: (
					this: object,
					code: string,
					id: string,
				) => Promise<{ code: string; map: null } | undefined>;
			}
		).handler;
		const id = '/project/node_modules/.deno/cache/app/page.tsx';
		const source = `export default () => <a href="/blog/[slug]" params={{ slug: "hello" }}>Post</a>;`;

		(plugin.configResolved as ((config: { root: string }) => void) | undefined)?.({
			root: project,
		});
		const result = await transformHandler.call({}, source, id);

		expect(result?.code).toContain('href="/blog/hello"');
		expect(result?.code).not.toContain('virtual:markless-router/route-href');
		expect(result?.code).not.toContain('params=');
	});

	it('puts every Link and every link with params in the folder the app is served in', async () => {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		const { handler } = plugin.transform as { handler: Function };
		(plugin.configResolved as Function)({ root: project, nitro: { baseURL: '/shop/' } });
		const lowered = async (link: string, file = 'menu.tsui') => {
			const source = `import { Link } from '@markless/router';\nexport default function Menu({ page, rest }) @{\n\t${link}\n}`;
			const result = await handler.call({}, source, `/project/${file}`);
			return (result?.code ?? source).split('\n')[2].trim();
		};
		const link = (href: string) => `<a data-markless-router-link href=${href}>Go</a>`;

		expect(await lowered('<Link href="/teas">Go</Link>')).toBe(link('"/shop/teas"'));
		expect(await lowered('<Link href="/">Go</Link>')).toBe(link('"/shop/"'));
		expect(await lowered("<Link href={'/teas?a=1&b=2'}>Go</Link>")).toBe(link("{'/shop/teas?a=1&b=2'}"));
		expect(await lowered('<Link href={page.href}>Go</Link>')).toBe(
			link('{__marklessFolderHref("/shop", (page.href))}'),
		);
		for (const elsewhere of ['https://example.com/teas', '//example.com', '#top', '?sort=name', 'next'])
			expect(await lowered(`<Link href="${elsewhere}">Go</Link>`)).toBe(link(`"${elsewhere}"`));

		const both = `import { Link } from '@markless/router';\nexport default function Menu({ page }) @{\n\t<p><Link href={page.href}>A</Link><a href="/blog/[slug]" params={page}>B</a></p>\n}`;
		expect((await handler.call({}, both, '/project/both.tsui')).code).toContain(
			'import { __marklessFolderHref, __marklessRouteHref } from "virtual:markless-router/route-href";',
		);

		const params = 'href="/blog/[slug]?full" params={{ slug: "tea" }}';
		expect(await lowered(`<Link ${params}>Go</Link>`)).toBe(link('"/shop/blog/tea?full"'));
		expect(await lowered(`<a ${params}>Go</a>`)).toBe('<a href="/shop/blog/tea?full">Go</a>');
		expect(await lowered('<a href="/blog/[slug]" params={page}>Go</a>')).toBe(
			'<a href={"/shop" + __marklessRouteHref("/blog/[slug]", page)}>Go</a>',
		);

		expect(await lowered('<a href="/teas">Go</a>')).toBe('<a href="/teas">Go</a>');
		// These stay components, and the build may render them before any server runs.
		expect(await lowered('<Link href="/teas" {...rest}>Go</Link>')).toBe(
			'<Link href="/shop/teas" {...rest}>Go</Link>',
		);
		expect(await lowered('<Link href="/teas" children="Go" />')).toBe(
			'<Link href="/shop/teas" children="Go" />',
		);
		const tsx = `import { Link } from '@markless/router';\nexport default () => <Link href="/teas">Go</Link>;`;
		expect((await handler.call({}, tsx, '/project/menu.tsx')).code).toContain('<Link href="/shop/teas">Go</Link>');
	});

	it('leaves every address as written when the app is served from the root', async () => {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		const { handler } = plugin.transform as { handler: Function };
		(plugin.configResolved as Function)({ root: project, nitro: { baseURL: '/' } });
		const source = `import { Link } from '@markless/router';\nexport default function Menu({ page }) @{\n\t<p><Link href="/teas">A</Link><Link href={page.href}>B</Link></p>\n}`;
		const { code } = await handler.call({}, source, '/project/menu.tsui');
		expect(code).toContain('href="/teas"');
		expect(code).toContain('href={page.href}');
	});

	it('leaves a tag alone whose name another declaration in the file takes over', async () => {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		const handler = (plugin.transform as { handler: Function }).handler;
		(plugin.configResolved as Function)({ root: project, nitro: { baseURL: '/shop/' } });
		const lowered = async (setup: string, link: string) => {
			const source = `import { Link } from '@markless/router';
import { Card } from './card.tsui';
export function Own() @{
	${setup}<p>${link}</p>
}
export default function Menu() @{
	<Link href="/teas">Menu</Link>
}`;
			return (await handler.call({}, source, '/project/menu.tsui')).code as string;
		};
		const menu = '<a data-markless-router-link href="/shop/teas">Menu</a>';
		for (const link of [
			'<Link href="/teas">Own</Link>',
			'<Link href="/blog/[slug]" params={{ slug: 1 }} />',
		]) {
			const own = await lowered('const Link = Card;\n\t', link);
			expect(own).toContain(`<p>${link}</p>`);
			expect(own).toContain(menu);
		}
		expect(await lowered('', '<Link href="/teas">Own</Link>')).toContain(
			'<p><a data-markless-router-link href="/shop/teas">Own</a></p>',
		);
	});

	it('does not rewrite static Links or unrelated Link components', () => {
		const source = `import { Link } from "@markless/router";
import { Link as DesignLink } from "./design";

export default () => {
  return (
    <nav>
      <Link href="/about">About</Link>
      <DesignLink href="/blog/[slug]" params={{ slug: "hello" }}>Design</DesignLink>
    </nav>
  );
};
`;

		expect(transform(source)).toBe(source);
	});

	it('rejects route-pattern anchors that do not match pages', () => {
		expect(() =>
			transform(`export default () => <a href="/missing/[slug]" params={{ slug: "x" }} />;`),
		).toThrow('Typed route error: /missing/[slug] does not match any route in pages/.');
	});

	it('rejects route-pattern Links that do not match pages', () => {
		expect(() =>
			transform(
				`import { Link } from "@markless/router";

export default () => <Link href="/missing/[slug]" params={{ slug: "x" }} />;`,
			),
		).toThrow('Typed route error: /missing/[slug] does not match any route in pages/.');
	});

	it.each([
		['a letter swapped', '/blgo/[slug]', ' Did you mean /blog/[slug]?'],
		['another parameter name', '/blog/[id]', ' Did you mean /blog/[slug]?'],
		['one segment for a catch-all', '/docs/[slug]', ' Did you mean /docs/[...slug]?'],
		['nothing like it', '/missing/[slug]', ''],
	])('suggests the nearest route for a mistyped link: %s', (_, href, suggestion) => {
		const message = `Typed route error: ${href} does not match any route in pages/.${suggestion}`;
		expect(() =>
			transform(`export default () => <a href="${href}" params={{ slug: "x" }} />;`),
		).toThrow(expect.objectContaining({ message }));
	});

	it.each([
		[
			'an unknown route',
			`href="/blgo/[slug]" params={{ slug: 'x' }}`,
			'Typed route error: /blgo/[slug] does not match any route in pages/. Did you mean /blog/[slug]? (/project/pages/index.tsui:4:6)',
			'Write `href="/blog/[slug]"`, or add a page for /blgo/[slug] to pages/.',
		],
		[
			'a route with nothing like it',
			`href="/missing/[slug]" params={{ slug: 'x' }}`,
			'Typed route error: /missing/[slug] does not match any route in pages/. (/project/pages/index.tsui:4:6)',
			'Add a page for /missing/[slug] to pages/, or link to a page that is there.',
		],
		[
			'no params',
			`href="/blog/[slug]"`,
			'Typed route error: /blog/[slug] requires params:\n- slug (/project/pages/index.tsui:4:6)',
			'Write `params={{ slug: ... }}`.',
		],
		[
			'a wrong param',
			`href="/blog/[slug]" params={{ id: 'x' }}`,
			'Typed route error: /blog/[slug] does not define param:\n- id (/project/pages/index.tsui:4:26)',
			'Write `params={{ slug: ... }}`.',
		],
	])('names the file, line, fix and page of a refused link: %s', async (_, attributes, message, fix) => {
		const plugin = anchorTransformPlugin(discoverPageFiles, throwIfBlocked);
		(plugin.configResolved as Function)({ root: project });
		await expect(
			(plugin.transform as { handler: Function }).handler.call(
				{},
				`export default function Home() @{
	<main>
		<h1>Home</h1>
		<a ${attributes}>Post</a>
	</main>
}
`,
				'/project/pages/index.tsui?markless-symbols',
			),
		).rejects.toThrow(
			`MARKLESS_LINK_ROUTE_MISMATCH: ${message}\nAn address with a [name] in it names a page file in pages/, and params gives each name its value.\n${fix}\nhttps://markless.dev/errors/MARKLESS_LINK_ROUTE_MISMATCH`,
		);
	});

	it('rejects route-pattern anchors without params', () => {
		expect(() => transform(`export default () => <a href="/blog/[slug]">Blog</a>;`)).toThrow(
			'Typed route error: /blog/[slug] requires params:\n- slug',
		);
	});

	it('rejects route-pattern anchors with unknown object literal params', () => {
		expect(() =>
			transform(`export default () => <a href="/blog/[slug]" params={{ id: "hello" }} />;`),
		).toThrow('Typed route error: /blog/[slug] does not define param:\n- id');
	});

	it('rejects route-pattern anchors with missing object literal params', () => {
		expect(() =>
			transform(`export default () => <a href="/blog/[slug]" params={{}} />;`),
		).toThrow('Typed route error: /blog/[slug] requires params:\n- slug');
	});

	it('checks params written through parentheses or a type', () => {
		expect(
			transform(`<a href="/blog/[slug]" params={({ slug: 'a' }) as const}>Post</a>`),
		).toContain('href="/blog/a"');
		expect(() => transform(`<a href="/blog/[slug]" params={({ post: 'a' })}>Post</a>`)).toThrow(
			'does not define param',
		);
	});

	it('keeps a query written after a route pattern and fills only the path', () => {
		expect(
			transform(
				`export default () => <a href="/blog/[slug]?tab=notes" params={{ slug: "hello" }} />;`,
			),
		).toContain('href="/blog/hello?tab=notes"');
		expect(
			transform(
				`export default ({ slug }) => <a href="/blog/[slug]?tab=notes" params={{ slug }} />;`,
			),
		).toContain('href={__marklessRouteHref("/blog/[slug]", { slug }) + "?tab=notes"}');
		expect(() =>
			transform(
				`export default () => <a href="/missing/[slug]?tab=notes" params={{ slug: "x" }} />;`,
			),
		).toThrow('Typed route error: /missing/[slug] does not match any route in pages/.');
	});

	it('leaves a static link whose query holds brackets as written', () => {
		const source = `export default () => <a href="/about?ids[]=1">About</a>;`;
		expect(transform(source)).toBe(source);
	});

	it('encodes dynamic and catch-all params', () => {
		expect(__marklessRouteHref('/blog/[slug]', { slug: 'hello world' })).toBe(
			'/blog/hello%20world',
		);
		expect(__marklessRouteHref('/blog/[slug]', { slug: 'a/b' })).toBe('/blog/a%2Fb');
		expect(__marklessRouteHref('/docs/[...slug]', { slug: 'guides/getting-started' })).toBe(
			'/docs/guides/getting-started',
		);
		expect(
			__marklessRouteHref('/docs/[...slug]', {
				slug: ['guides', 'getting started'],
			}),
		).toBe('/docs/guides/getting%20started');
	});

	it('never holds the dev server for a new page list, and links wait for it', async () => {
		let list = (): Promise<string[]> => Promise.reject(new Error('a refused page file'));
		const plugin = anchorTransformPlugin(() => list());
		const { handler } = plugin.transform as { handler: Function };
		(plugin.configResolved as Function)({ root: project });
		await expect((plugin.buildStart as Function)()).rejects.toThrow('a refused page file');

		let answer: ((pages: string[]) => void) | undefined;
		list = () => new Promise((done) => (answer = done));
		await (plugin.watchChange as Function)('pages/blog/[slug].tsui', { event: 'create' });
		const linked = handler.call(
			{},
			'export default () => <a href="/blog/[slug]" params={{ slug: "hello" }}>Post</a>;',
			'/project/menu.tsx',
		);
		await vi.waitFor(() => expect(answer).toBeDefined());
		answer?.(['/pages/blog/[slug].tsui']);
		expect((await linked).code).not.toContain('params=');
	});

	it('rejects empty catch-all params', () => {
		expect(() => __marklessRouteHref('/docs/[...slug]', { slug: '' })).toThrow(
			'Typed route error: /docs/[...slug] requires a non-empty catch-all param.',
		);
		expect(() => __marklessRouteHref('/docs/[...slug]', { slug: [] })).toThrow(
			'Typed route error: /docs/[...slug] requires a non-empty catch-all param.',
		);
	});
});

function transform(source: string) {
	return transformAnchorSource(
		source,
		parseSource(source, '/project/page.tsx'),
		routePatterns,
	);
}

function transformsId(plugin: ReturnType<typeof anchorTransformPlugin>, id: string): boolean {
	const { include, exclude } = (
		plugin.transform as { filter: { id: { include: RegExp; exclude: RegExp } } }
	).filter.id;
	return include.test(id) && !exclude.test(id);
}
