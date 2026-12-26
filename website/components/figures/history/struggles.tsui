// Five pairs: what teams struggled with, an arrow, and what Markless tries for it, each with its drawing.
import { PAIRS } from './history.ts';
import INK from './history.ink.svg?url';

export default function Struggles() @{
	<div class="lessons">
		@for (const pair of PAIRS; key pair.hard.art) {
			<div class="lesson">
				<figure>
					<svg class="art" aria-hidden="true">
						<use href={INK + '#' + pair.hard.art} width="100%" height="100%" />
					</svg>
					<figcaption>{pair.hard.caption}</figcaption>
				</figure>
				<svg class="arrow" aria-hidden="true">
					<use href={INK + '#arrow'} width="100%" height="100%" />
				</svg>
				<figure class="fix">
					<svg class="art" aria-hidden="true">
						<use href={INK + '#' + pair.fix.art} width="100%" height="100%" />
					</svg>
					<figcaption>{pair.fix.caption}</figcaption>
				</figure>
			</div>
		}

		<style>
			.lessons {
				container-type: inline-size;
				margin-block: 2.6rem;
				--history-yellow: var(--yellow);
				--history-pink: var(--pink);
				--history-wash-opacity: 0.9;

				html.dark & {
					--history-yellow: color-mix(in srgb, var(--yellow) 60%, var(--cream));
					--history-pink: color-mix(in srgb, var(--pink) 60%, var(--cream));
					--history-wash-opacity: 1;
					--history-on-wash: var(--on-accent);
					--history-on-wash-display: inline;
				}
			}

			.lesson {
				display: grid;
				grid-template-columns: minmax(0, 1fr) 2.2rem minmax(0, 1fr);
				gap: 0.6rem;
				align-items: center;
				padding: 1.4rem 0;
				border-top: 1px solid color-mix(in oklch, var(--ink) 30%, transparent);
			}

			.lesson:last-child {
				border-bottom: 1px solid color-mix(in oklch, var(--ink) 30%, transparent);
			}

			.lesson figure {
				margin: 0;
				min-width: 0;
				display: flex;
				align-items: center;
				gap: 1rem;
			}

			.lesson figure:not(.fix) {
				opacity: 0.72;
			}

			.lesson figcaption {
				font: 700 1.1rem/1.2 'Joy Elia', sans-serif;
				min-width: 0;
				overflow-wrap: normal;
				word-break: normal;
			}

			.art {
				flex: none;
				width: 8.5rem;
				aspect-ratio: 140 / 90;
				overflow: visible;
				color: var(--ink);
			}

			.arrow {
				width: 2.8rem;
				height: 1.7rem;
				overflow: visible;
				color: var(--ink);
			}

			@container (max-width: 30rem) {
				.lesson {
					grid-template-columns: 1fr;
					gap: 0.3rem;
				}

				.arrow {
					rotate: 90deg;
					margin-left: 2.5rem;
				}
			}
		</style>
	</div>
}
