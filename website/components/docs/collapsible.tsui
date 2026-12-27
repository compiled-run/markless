import type { Children } from '@markless/core';
import { asset } from '../../site-base.ts';
import { INK_MARKS } from './ink-marks.ts';

export default function Collapsible({
	summary,
	text,
	sprite,
	children,
}: {
	readonly summary: string;
	/** One paragraph; pass children instead for several. */
	readonly text?: string;
	/** `thought-bubble` (the default), or an ink mark drawn beside the summary: `balance`, the scales for a comparison, or `bulb` for a question. */
	readonly sprite?: string;
	readonly children?: Children;
}) @{
	const mark = sprite === 'balance' || sprite === 'bulb' ? sprite : 'thought-bubble';

	<div class="collapsible">
		<details class="collapsible-note">
			<summary class="collapsible-summary">
				<svg class="collapsible-arrow" viewBox="0 0 24 24" aria-hidden="true">
					<path d="M8.4 5.1C10.6 7.4 13.4 9.9 15.8 12.3C13.5 14.6 11 16.7 8.9 19.1" />
					<path class="collapsible-retrace" d="M8.9 5.6C11 7.6 13.1 9.9 15.3 12C13.2 14.3 10.9 16.5 9.2 18.6" />
				</svg>
				@if (mark === 'balance') {
					<svg class="collapsible-sprite" viewBox="0 0 108 108" aria-hidden="true">
						<use href={asset(INK_MARKS) + '#balance'} />
					</svg>
				} @else if (mark === 'bulb') {
					<svg class="collapsible-sprite" viewBox="0 0 108 108" aria-hidden="true">
						<use href={asset(INK_MARKS) + '#bulb'} />
					</svg>
				} @else {
					<svg class="collapsible-mark" viewBox="0 0 24 24" aria-hidden="true">
						<path class="collapsible-wash" d="M6.4 15C3.8 15.2 2 13.4 2.4 11.1C2.7 9.3 4.3 8.4 5.8 8.6C6.1 6.2 8.2 4.6 10.6 5C12 5.2 13 6 13.6 7C14.8 5.9 16.8 5.8 18.1 6.9C19.4 7.9 19.7 9.5 19.1 10.8C20.7 11.4 21.5 13.1 20.9 14.6C20.3 16 18.9 16.7 17.5 16.4C16.6 17.7 14.8 18.2 13.3 17.5C12.1 18.5 10.2 18.6 9 17.7C8.1 17.1 7.6 16.1 7.6 15Z" />
						<path d="M7 15.5C4.4 15.7 2.6 13.9 3 11.6C3.3 9.8 4.9 8.9 6.4 9.1C6.7 6.7 8.8 5.1 11.2 5.5C12.6 5.7 13.6 6.5 14.2 7.5C15.4 6.4 17.4 6.3 18.7 7.4C20 8.4 20.3 10 19.7 11.3C21.3 11.9 22.1 13.6 21.5 15.1C20.9 16.5 19.5 17.2 18.1 16.9C17.2 18.2 15.4 18.7 13.9 18C12.7 19 10.8 19.1 9.6 18.2C8.7 17.6 8.2 16.6 8.2 15.5" />
						<path d="M5.3 18.2C4.4 18.4 4 19.6 4.7 20.2C5.4 20.8 6.6 20.4 6.6 19.4C6.6 18.6 6 18.1 5.3 18.2ZM2.6 21.5C2 21.8 2.2 22.7 2.9 22.7C3.5 22.6 3.6 21.8 3.1 21.5" />
						<path class="collapsible-retrace" d="M11.6 6C12.9 6.3 13.6 7 14 7.9M18.4 7.8C19.4 8.6 19.7 9.8 19.4 10.9" />
					</svg>
				}
				<span>{summary}</span>
			</summary>
			<div class="collapsible-body">
				@if (text) {
					<p>{text}</p>
				}
				{children}
			</div>
		</details>
		<style>
			/* An aside, not a card: one line closed, and open, the answer under a pencil rule down its left. */
			.collapsible {
				margin-block: var(--flow-note);
			}

			.collapsible-summary {
				display: flex;
				gap: 0.45em;
				align-items: center;
				inline-size: fit-content;
				max-inline-size: 100%;
				box-sizing: border-box;
				padding: 0.15em 0.4em 0.15em 0;
				border-radius: 6px;
				font-weight: 700;
				list-style: none;
				cursor: pointer;
				user-select: none;
				-webkit-user-select: none;
				-webkit-tap-highlight-color: transparent;
			}

			.collapsible-summary::-webkit-details-marker {
				display: none;
			}

			.collapsible-summary:focus-visible {
				outline: 2px dashed currentColor;
				outline-offset: 2px;
			}

			.collapsible-summary:hover .collapsible-wash {
				opacity: 0.9;
			}

			.collapsible-arrow,
			.collapsible-mark {
				flex: none;
				fill: none;
				stroke: currentColor;
				stroke-linecap: round;
				stroke-linejoin: round;
			}

			.collapsible-arrow {
				width: 1.1em;
				height: 1.1em;
				stroke-width: 2.2;
				transition: transform var(--spring-hover-ms) var(--spring-hover);
			}

			.collapsible-mark {
				width: 1.5em;
				height: 1.5em;
				stroke-width: 1.4;
				overflow: visible;
			}

			.collapsible-sprite {
				flex: none;
				width: 1.7em;
				height: 1.7em;
				overflow: visible;
			}

			.collapsible-wash {
				fill: var(--note-wash);
				stroke: none;
				opacity: 0.6;
				transition: opacity 160ms ease;
			}

			.collapsible-retrace {
				stroke-width: 0.8;
				opacity: 0.5;
			}

			.collapsible-note[open] .collapsible-arrow {
				transform: rotate(90deg);
			}

			/* The rows grow from 0fr, which every engine interpolates; align-content: start keeps the summary row from stretching into the free space between 0fr and 1fr. Hidden by visibility, not the UA's content-visibility, which WebKit drops at once on close. */
			.collapsible-note {
				display: grid;
				grid-template-columns: minmax(0, 1fr);
				grid-template-rows: auto 0fr;
				align-content: start;
				transition: grid-template-rows var(--spring-slide-ms) var(--spring-slide);
			}

			.collapsible-note[open] {
				grid-template-rows: auto 1fr;
			}

			.collapsible-note::details-content {
				min-block-size: 0;
				overflow: clip;
				content-visibility: visible;
				visibility: hidden;
				opacity: 0;
				transition:
					visibility var(--spring-slide-ms),
					opacity var(--spring-slide-ms) ease;
			}

			.collapsible-note[open]::details-content {
				visibility: visible;
				opacity: 1;
			}

			.collapsible-body {
				margin: 0.5em 0 0 0.5em;
				position: relative;
				padding: 0.1em 0 0.1em 1.1em;
			}

			/* A pencil rule down the left: two loose passes, stretched to the answer's height. */
			.collapsible-body::before {
				content: '';
				position: absolute;
				inset-block: 0;
				inset-inline-start: -3px;
				inline-size: 6px;
				background: color-mix(in oklch, var(--ink) 50%, transparent);
				mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 6 100' preserveAspectRatio='none'%3E%3Cpath d='M3.0 0.5 L2.2 7.0 L3.3 14.0 L2.1 21.0 L3.1 28.0 L2.7 35.0 L2.0 42.0 L3.0 49.0 L2.0 56.0 L2.9 63.0 L2.1 70.0 L2.1 77.0 L2.8 84.0 L3.7 91.0 L2.7 99.5' fill='none' stroke='black' stroke-width='1.3' stroke-linecap='round' stroke-linejoin='round' vector-effect='non-scaling-stroke'/%3E%3Cpath d='M3.0 0.5 L3.6 7.0 L3.0 14.0 L3.0 21.0 L2.8 28.0 L4.1 35.0 L2.5 42.0 L2.2 49.0 L2.5 56.0 L2.5 63.0 L2.6 70.0 L2.5 77.0 L2.1 84.0 L2.6 91.0 L3.1 99.5' fill='none' stroke='black' stroke-width='0.7' stroke-linecap='round' stroke-linejoin='round' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center / 100% 100% no-repeat;
			}

			.collapsible-body > :last-child {
				margin-bottom: 0;
			}

			.collapsible-body > :first-child {
				margin-top: 0;
			}

			.collapsible-body > :last-child {
				margin-bottom: 0;
			}

			@media (prefers-reduced-motion: reduce) {
				.collapsible-arrow,
				.collapsible-note,
				.collapsible-note::details-content {
					transition: none;
				}
			}
		</style>
	</div>
}
