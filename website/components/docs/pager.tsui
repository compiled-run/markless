import { pagerFor } from '../../nav.ts';
import { asset } from '../../site-base.ts';
import { PAGER_DOODLES } from './ink-marks.ts';

const doodles = [
	{ name: 'receipt', size: '3.4em' },
	{ name: 'mug', size: '2.2em' },
	{ name: 'bean', size: '2em' },
	{ name: 'sugar', size: '1.8em' },
	{ name: 'spoon', size: '2.4em' },
	{ name: 'croissant', size: '2.1em' },
	{ name: 'cup', size: '2em' },
	{ name: 'moka', size: '2.6em' },
];

export default function Pager() @{
	const sprite = asset(PAGER_DOODLES) + '#';

	<div class="pager">
		<style>
			.pager {
				display: flex;
				gap: var(--space-s);
				flex-wrap: wrap;
				justify-content: center;
				align-items: center;
				margin-top: var(--space-xl);
				padding-top: var(--space-m);
				border-top: 2px dashed var(--code-edge);
			}

			.pager-doodles {
				display: flex;
				align-items: center;
				flex: none;
				color: var(--ink);
				--doodle-wash-opacity: 0.75;
				--doodle-wash-blend: multiply;

				html.dark & {
					--doodle-wash-opacity: 0.9;
					--doodle-wash-blend: normal;
				}
			}

			/* The row's gap is padding on each doodle, so pointing near one counts as pointing at it. */
			.pager-doodle {
				position: relative;
				display: inline-flex;
				padding-inline: 0.225em;
			}

			.pager-doodle:first-child,
			.pager-doodle:last-child {
				padding-inline: 0;
			}

			.pager-doodle::before {
				content: '';
				position: absolute;
				inset-block: -0.5em;
				inset-inline: 0;
			}

			.pager-doodle svg {
				display: block;
				width: var(--doodle-size);
				height: var(--doodle-size);
				overflow: visible;
				transition: transform 320ms cubic-bezier(0.34, 1.56, 0.64, 1);
			}

			.pager-doodle:nth-child(1):hover svg {
				transform: rotate(-7deg) translateY(-0.25rem);
			}

			.pager-doodle:nth-child(2):hover svg {
				transform: rotate(-12deg) translateY(-5px);
			}

			.pager-doodle:nth-child(3):hover svg {
				transform: rotate(180deg) scale(1.25);
			}

			.pager-doodle:nth-child(4):hover svg {
				animation: doodle-plop 380ms ease-in-out;
			}

			.pager-doodle:nth-child(5):hover svg {
				animation: doodle-stir 420ms ease-in-out;
			}

			.pager-doodle:nth-child(6):hover svg {
				transform: rotate(-10deg) scale(1.15);
			}

			.pager-doodle:nth-child(7):hover svg {
				transform: translateY(-6px) rotate(6deg);
			}

			.pager-doodle:nth-child(8):hover svg {
				animation: doodle-rattle 360ms ease-in-out;
			}

			@keyframes doodle-plop {
				0%,
				100% {
					transform: translateY(0) scale(1);
				}
				40% {
					transform: translateY(-8px) scale(0.95, 1.05);
				}
				75% {
					transform: translateY(0) scale(1.12, 0.88);
				}
			}

			@keyframes doodle-stir {
				0%,
				100% {
					transform: rotate(0deg);
				}
				25% {
					transform: rotate(-16deg);
				}
				75% {
					transform: rotate(16deg);
				}
			}

			@keyframes doodle-rattle {
				0%,
				100% {
					transform: translateX(0) rotate(0deg);
				}
				20% {
					transform: translateX(-2px) rotate(-4deg);
				}
				40% {
					transform: translateX(2px) rotate(4deg);
				}
				60% {
					transform: translateX(-2px) rotate(-3deg);
				}
				80% {
					transform: translateX(1px) rotate(2deg);
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.pager-doodle svg {
					transition: none;
				}

				.pager-doodle:nth-child(n):hover svg {
					animation: none;
					transform: none;
				}
			}

			@media (max-width: 40rem) {
				.pager-doodles {
					display: none;
				}
			}

			.pager-credit {
				flex-basis: 100%;
				margin: 0;
				font-size: var(--step--1, 0.85rem);
				text-align: center;
				opacity: 0.75;
			}
		</style>
		<span class="pager-doodles" aria-hidden="true">
			@for (const doodle of doodles; key doodle.name) {
				<span class="pager-doodle" style={'--doodle-size:' + doodle.size}>
					<svg>
						<use href={sprite + doodle.name} />
					</svg>
				</span>
			}
		</span>
		<p class="pager-credit">
			{"Button sounds are from Josh Comeau's "}
			<a href="https://buttons.joshwcomeau.com/" target="_blank" rel="noopener">Button Sounds</a>
			{' library.'}
		</p>
	</div>
}

/** Previous and next as two arrows at the top right of the article, beside the title. */
export function PagerArrows({
	pathname,
	inline,
}: {
	readonly pathname: string;
	/** Sits where the caller places it instead of floating beside the title; an end of the run takes no room. */
	readonly inline?: boolean;
}) @{
	const steps = pagerFor(pathname);

	<nav class={inline ? 'pager-top is-inline' : 'pager-top'} aria-label="Page navigation">
		<style>
			.pager-top {
				/* Above a positioned title wrapper, which would otherwise take the click. */
				position: relative;
				z-index: 1;
				float: right;
				display: flex;
				gap: 0.7rem;
				/* Centred on the title's first line: the h1's 0.67em top margin, then half of what its 115% line has over the 2.1rem arrow. */
				margin: calc(var(--step-5) * 1.245 - 1.05rem) 0 0.5em 1.2rem;
			}

			.pager-top.is-inline {
				float: none;
				margin: 0;
			}

			.pager-arrow {
				display: block;
				padding: 0.35rem;
				color: var(--ink);
				opacity: 0.65;
			}

			.pager-arrow:hover,
			.pager-arrow:focus-visible {
				opacity: 1;
			}

			/* An end of the run keeps its box so the other arrow stays put. */
			.pager-arrow.is-empty {
				visibility: hidden;
			}

			.is-inline .pager-arrow.is-empty {
				display: none;
			}

			.pager-arrow svg {
				display: block;
				width: 2.3rem;
				height: 1.4rem;
				fill: none;
				stroke: currentColor;
				stroke-width: 2.6;
				stroke-linecap: round;
				stroke-linejoin: round;
			}

			.pager-prev svg {
				scale: -1 1;
			}
		</style>
		<a
			class={steps.prevHref ? 'pager-arrow pager-prev' : 'pager-arrow pager-prev is-empty'}
			href={steps.prevHref || '/'}
			title={'Previous: ' + steps.prevTitle}
			aria-label={'Previous: ' + steps.prevTitle}
		>
			<svg viewBox="0 0 40 24" aria-hidden="true">
				<path d="M2 12 C12 9 22 14 35 12 M27 5 L36 12 L28 19" />
			</svg>
		</a>
		<a
			class={steps.nextHref ? 'pager-arrow pager-next' : 'pager-arrow pager-next is-empty'}
			href={steps.nextHref || '/'}
			title={'Next: ' + steps.nextTitle}
			aria-label={'Next: ' + steps.nextTitle}
		>
			<svg viewBox="0 0 40 24" aria-hidden="true">
				<path d="M2 12 C12 9 22 14 35 12 M27 5 L36 12 L28 19" />
			</svg>
		</a>
	</nav>
}
