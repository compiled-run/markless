import { docsData } from './tooling/docs-data.ts';
import { errors } from './tooling/errors.ts';
import { markless } from '@markless/core/vite';
import { ui } from '@markless/ui/vite';
import { router } from '@markless/router/vite';
import type { UserConfig } from 'vite';
import type { NitroConfig } from 'nitro/types';
import type { OxlintConfig } from 'vite-plus/lint';
import { highlightMdx } from './tooling/highlight-mdx.ts';
import { uiDemos } from './tooling/ui-demos.ts';
import { pageProps } from './tooling/page-props.ts';
import { anatomy } from './tooling/anatomy.ts';
import { keyboard } from './tooling/keyboard.ts';
import { codeBlocks } from './tooling/code-blocks.ts';
import { codeClient } from './tooling/code-client.ts';
import { seoFiles } from './tooling/seo-files.ts';
import { pressScriptFile } from './tooling/press-script.ts';
import { publishedPages } from './tooling/published-pages.ts';
import { smallScripts } from './tooling/small-scripts.ts';
import { docsSearch } from './tooling/docs-search.ts';
import { brandFont } from './tooling/brand-font.ts';
import { siteBase } from './site-base.ts';
import { flatNav } from './nav.ts';
import tooling from './vitest.tooling.config.ts';

// On Cloudflare every page and its fragment URL is a static file, so a page view never runs the Worker.
const cloudflare = (process.env.NITRO_PRESET ?? '').startsWith('cloudflare');
const prerendered = Object.fromEntries(
	flatNav.flatMap(({ href }) => [
		[href, { prerender: true }],
		[`/_markless/fragment${href === '/' ? '/' : href}`, { prerender: true }],
	]),
);

// Tooling tests run on their own config: under router(), Nitro's wasm resolve condition hands shiki's raw onig.wasm to Node.
const tests = {
	projects: [
		'./vitest.tooling.config.ts',
		{
			extends: true,
			test: {
				name: 'website',
				exclude: [
					...tooling.test.include.map((glob) => glob.replace('components/figures/**', 'components/figures/!(kit)/**')),
					'**/node_modules/**',
				],
			},
		},
	],
};

export default {
	base: siteBase,
	// Masks inlined back into global.css would be render-blocking bytes again.
	build: { assetsInlineLimit: (file: string) => (file.includes('/styles/masks/') ? false : undefined) },
	test: tests,
	nitro: {
		baseURL: siteBase,
		...(cloudflare ? { routeRules: prerendered, compressPublicAssets: false } : {}),
	},
	// pageProps, codeBlocks and uiDemos run before router(): they rewrite the .mdx source router() parses.
	// highlightMdx runs after router(): it rewrites the module router() emits. docsSearch reads what highlightMdx wrote.
	lint: {
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: [
						{
							name: '@markless/ui',
							importNames: ['*'],
							allowTypeImports: true,
							message: "import { family } from '@markless/ui'",
						},
					],
					patterns: [
						{
							group: ['@markless/ui/*', '!@markless/ui/vite'],
							allowTypeImports: true,
							message: "import { family } from '@markless/ui'",
						},
					],
				},
			],
		},
	},
	// Found only when a block with a .ts file opens, and Vite's reload then breaks the page that asked.
	optimizeDeps: { include: ['shiki/langs/typescript.mjs', 'shiki/langs/css.mjs'] },
	plugins: [
		brandFont(),
		errors(),
		ui(),
		pageProps(),
		codeBlocks(),
		codeClient(),
		docsData(),
		uiDemos(),
		anatomy(),
		keyboard(),
		markless(),
		router(),
		highlightMdx(),
		...docsSearch(),
		seoFiles(),
		pressScriptFile(),
		smallScripts(),
		publishedPages(),
	],
} satisfies UserConfig & { nitro: NitroConfig; lint: OxlintConfig; test: typeof tests };
