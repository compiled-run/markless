import type { Children } from '@markless/core';
import { Html } from '@markless/router';

// Each page's head is chosen by its URL, the way a migrated site writes one per page.
const heads: Record<string, { readonly title: string; readonly scripts: readonly string[]; readonly inline?: string }> = {
	'/': { title: 'Plain page', scripts: [] },
	'/library': {
		title: 'Library page',
		scripts: ['/library.js'],
		inline: 'window.__order = ["head-inline"];',
	},
};

// Every page's head: longer than a name for it, so a page moved to in place names it.
const SITE_SCRIPT = 'window.__siteRuns = (window.__siteRuns || 0) + 1; window.__site = "the script every page of this site carries in its head, word for word";';
const SITE_STYLE = '[data-page] { --site-style: carried-by-every-page; } [data-page]::selection { color: rgb(1, 2, 3); background: rgb(4, 5, 6); }';

export default function Document({
	url,
	children,
}: {
	readonly url?: { readonly pathname: string };
	readonly children?: Children;
}) @{
	const head = heads[url?.pathname ?? '/'] ?? heads['/']!;

	<Html lang="en">
		<head>
			<meta charset="utf-8" />
			<title>{head.title}</title>
			<script>{SITE_SCRIPT}</script>
			<style>{SITE_STYLE}</style>
			@if (head.inline) {
				<script>{head.inline}</script>;
			}
			@for (const script of head.scripts; key script) {
				<script src={script}></script>;
			}
		</head>
		<body>
			{children}
			<script src="/shell.js"></script>
		</body>
	</Html>
}
