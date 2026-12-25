import type { Children } from '@markless/core';
import { headFor, siteOrigin } from './nav.ts';
import { findError } from './components/docs/errors/lookup.ts';
import { findApp } from './components/docs/showcase/view.ts';
import { asset } from './site-base.ts';
import Pager, { PagerArrows } from './components/docs/pager.tsrx';
import stylesheet from './styles/global.css?url';
import brandStylesheet from './styles/brand.css?url';
import { FONT_FACES, PRELOADED_FONTS } from './styles/fonts.ts';
import { maskUrls } from './styles/masks.ts';
import { FIRST_SECTION } from './first-screen.ts';
import { INK_PALETTE } from './components/docs/code/ink-paths.ts';

export default function Document({
	url,
	children,
}: {
	readonly url?: { readonly pathname: string };
	readonly children?: Children;
}) @{
	const pathname = (url?.pathname ?? '/').replace(/\/+$/, '') || '/';
	const head = headFor(pathname, findError, findApp);
	const canonical = `${siteOrigin}${pathname}`;
	const examplePage = pathname.startsWith('/examples/accordion/');
	const previewTheme = examplePage ? 'light' : undefined;
	const firstSection = FIRST_SECTION[pathname];

	<html lang="en" data-theme={previewTheme} class={previewTheme}>
		<head>
			<meta charset="utf-8" />
			<meta name="viewport" content="width=device-width, initial-scale=1" />
			<meta name="theme-color" content="#f4eadb" media="(prefers-color-scheme: light)" />
			<meta name="theme-color" content="#1a1812" media="(prefers-color-scheme: dark)" />
			@if (previewTheme) {
				<meta name="color-scheme" content="light" />;
			}
			<title>{head.title}</title>
			<meta name="description" content={head.description} />
			<link rel="canonical" href={canonical} />
			<meta property="og:type" content="website" />
			<meta property="og:site_name" content="Markless" />
			<meta property="og:title" content={head.title} />
			<meta property="og:description" content={head.description} />
			<meta property="og:url" content={canonical} />
			<meta name="twitter:card" content="summary" />
			<link rel="icon" href={asset('favicon-mug.svg')} type="image/svg+xml" />
			<link rel="apple-touch-icon" href={asset('markless-mug-icon.png')} />
			@for (const font of PRELOADED_FONTS; key font) {
				<link rel="preload" href={font} as="font" type="font/woff2" crossorigin="anonymous" />
			}
			@if (firstSection) {
				<link rel="expect" href={'#' + firstSection} blocking="render" />;
			}
			<link rel="stylesheet" href={stylesheet} />
			<link rel="stylesheet" href={brandStylesheet} />
			@for (const mask of maskUrls; key mask) {
				<link rel="preload" href={mask} as="image" fetchpriority="high" crossorigin="anonymous" />
			}
			<script src={asset('theme.js')} data-ink-palette={asset(INK_PALETTE)} data-fonts={JSON.stringify(FONT_FACES)}></script>
			@if (import.meta.env.DEV) {
				<>
					<link rel="stylesheet" href={asset('trials/switches.css')} />
					<script src={asset('trials/switches.js')}></script>
				</>;
			}
			<script defer src={asset('mascot.js')}></script>
			<script type="module" src={asset('outline.js')}></script>
			<script type="module" src={asset('navbar.js')}></script>
			<script type="module" src={asset('reading.js')}></script>
			<script type="module" src={asset('warm.js')}></script>
			@if (examplePage) {
				<script type="module" src={asset('accordion-preview.js')}></script>;
			}
		</head>
		<body>
			<style>
				/* Unconditional rules first, the narrow-viewport media queries last: a query adds no specificity. */
				.site-shell {
					padding-inline: var(--space-s-l);
					padding-block-start: var(--navbar-clear);
				}
				.example-shell { width:100%; margin:0; padding:0; }

				/* Room is measured in the reader's text size: a media query's rem ignores text zoom in Safari, a container query's does not. */
				.docs-shell { container: docs / inline-size; }

				@container docs (max-width: 114rem) {
					.site-shell {
						padding-left: calc(16rem + 2 * var(--space-s-l));
						padding-right: calc(11rem + 2 * var(--space-s-l));
					}
				}

				/* The tracks beside the article, for what grows into its width; the closed attribute is painted before content, so the first frame is already right. */
				@media (min-width: 70.01rem) {
					.site-shell {
						--sidebar-track: calc(16rem + var(--space-s-l));
						--rail-track: calc(11rem + var(--space-s-l));
					}

					/* Closed, the article sits centred on the page wherever it fits at full measure, as it does open on a wide screen,
					   so a wide screen sees nothing move; narrower, the left margin gives way down to the reopen button. */
					html[data-sidebar='closed'] .site-shell {
						--sidebar-track: calc(16rem + var(--space-s-l));
						--rail-track: calc(16rem + var(--space-s-l));
						padding-left: max(
							calc(var(--space-s-l) + 3rem),
							min(calc(11rem + 2 * var(--space-s-l)), calc(100% - 11rem - 2 * var(--space-s-l) - 68ch))
						);
						padding-right: calc(11rem + 2 * var(--space-s-l));
					}

					/* Only enlarged text gets here: the article fills its track, so it keeps a line's clearance from the reopen button. */
					@container docs (max-width: 70rem) {
						html[data-sidebar='closed'] .site-shell {
							padding-left: calc(2 * var(--space-s-l) + 3.5rem);
						}
					}
				}

				@container docs (min-width: 114.01rem) {
					.site-shell {
						--rail-track: calc(16rem + var(--space-s-l));
					}
				}

				/* Below this the outline would crowd a playground, so it is hidden (global.css) and its room goes to the article. */
				@media (min-width: 70.01rem) {
					@container docs (max-width: 89.99rem) {
						.site-shell,
						html[data-sidebar='closed'] .site-shell {
							--rail-track: 0rem;
							padding-right: var(--space-s-l);
						}
					}
				}

				@media (max-width: 70rem) {
					.site-shell {
						padding-inline: var(--space-s-l);
					}
				}
			</style>
			@if (examplePage) {
				<main class="example-shell">{children}</main>;
			} @else {
				<div class="docs-shell">
					<div class="site-shell">
						<main class="prose">
							@if (pathname !== '/') {
								<PagerArrows pathname={pathname} />
							}
							{children}
							<Pager />
						</main>
					</div>
				</div>;
			}
		</body>
	</html>;
}
