import { Link } from '@markless/core/router';
import ShowcaseMark from './showcase-mark.tsrx';
import ShowcaseSketch from './showcase-sketch.tsrx';
import ShowcaseStat from './showcase-stat.tsrx';
import { cards } from './view.ts';

export default function ShowcaseGrid() @{
	<ul class="showcase" aria-label="Apps moved with Markless Migrate">
		@for (const card of cards; key card.slug) {
			<li class="card">
				<Link href="/start/migrate/[app]" params={{ app: card.slug }} class="hit">
					<ShowcaseSketch sketch={card.sketch} shot={card.shot} placement={card.placement} size="card" alt={card.alt} lift={true} />
					<span class="name">{card.name}</span>
					<span class="quiet row">
						@if (card.mark) {
							<ShowcaseMark mark={{ logo: card.mark }} />
						} @else {
							<span></span>
						}
						<span>{'Built with ' + card.builtWith}</span>
					</span>
					@for (const stat of card.stats; key stat.id) {
						<span class="quiet">
							<ShowcaseStat stat={stat} dated={false} />
						</span>
					}
				</Link>
				@if (card.preview) {
					<p class="quiet row try">
						<ShowcaseMark mark={{ sprite: 'play' }} />
						<a href={card.preview} target="_blank" rel="noopener">Try the Markless version</a>
					</p>
				}
			</li>
		}
		<style>
			.showcase {
				display: grid;
				grid-template-columns: repeat(2, minmax(0, 1fr));
				gap: var(--space-l) var(--space-l);
				margin: var(--space-m) 0 var(--space-l);
				padding: 0;
				list-style: none;
			}

			.card {
				margin: 0;
				padding: 0;
			}

			.card::before {
				content: none;
			}

			.hit {
				display: flex;
				flex-direction: column;
				gap: 0.1em;
				color: var(--ink);
				text-decoration: none;
			}

			.hit:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 6px;
				border-radius: 6px;
			}

			.name {
				position: relative;
				margin: 0.35em 0 0.15em 0.2rem;
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: var(--step-2);
				font-weight: 700;
				line-height: 1.05;
				letter-spacing: 0.01em;
				transform: rotate(-1.5deg);
				transform-origin: left center;
				width: fit-content;
			}

			.quiet {
				padding-inline: 0.2rem;
				color: color-mix(in oklch, var(--ink) 66%, var(--paper));
				font-size: var(--step--1);
				line-height: 1.35;
			}

			.row {
				display: grid;
				grid-template-columns: 1.45em minmax(0, 1fr);
				align-items: start;
			}

			.try {
				margin: 0.1em 0 0;
			}

			@media (max-width: 40rem) {
				.showcase {
					grid-template-columns: minmax(0, 1fr);
				}
			}
		</style>
	</ul>
}
