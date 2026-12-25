import type { Children } from '@markless/core';
import MarklessMug from '../mascot/markless-mug.tsrx';
import PageMeta from '../page-meta.tsrx';
import { PagerArrows } from './pager.tsrx';
import Sparkles from './sparkles.tsrx';
import Subtitle from './subtitle.tsrx';

/**
 * The landing page's title block: the title on the left with the mug standing beside it,
 * then the reading line with the next-page arrow under the mug, then the subtitle.
 * `children` is the page's `# title`.
 */
export default function LandingHero({
	time,
	assumes,
	subtitle,
	terms,
	children,
}: {
	readonly time: string;
	readonly assumes: string;
	readonly subtitle: string;
	readonly terms?: string;
	readonly children?: Children;
}) @{
	<header class="landing-hero">
		<style>
			.landing-hero {
				display: grid;
				grid-template-columns: minmax(0, 1fr) auto;
				column-gap: var(--space-s);
			}

			.title {
				text-wrap: balance;
			}

			.mug {
				grid-area: 1 / 2;
				align-self: end;
				display: flex;
				margin-bottom: calc(var(--step-5) * 0.55);
			}

			.meta {
				grid-area: 2 / 1;
			}

			.next {
				grid-area: 2 / 2;
				justify-self: center;
				translate: 0 -0.45rem;
			}

			.sub {
				grid-column: 1 / -1;
			}

			/* On a phone the title needs the whole width, so the mug and the arrow share a row above it. */
			@media (max-width: 40rem) {
				.mug {
					grid-area: 1 / 1;
					justify-self: start;
					margin-bottom: 0;
				}

				.next {
					grid-area: 1 / 2;
					align-self: center;
					translate: none;
				}

				.title,
				.meta {
					grid-area: auto / 1 / auto / -1;
				}
			}
		</style>
		<div class="title">
			<Sparkles>{children}</Sparkles>
		</div>
		<span class="mug">
			<MarklessMug variant="hero" size="calc(var(--step-5) * 2.5)" mood="hello" />
		</span>
		<div class="meta">
			<PageMeta time={time} assumes={assumes} pathname="/" />
		</div>
		<div class="next">
			<PagerArrows pathname="/" inline />
		</div>
		<div class="sub">
			<Subtitle text={subtitle} terms={terms} />
		</div>
	</header>
}
