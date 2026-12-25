// One hand-written tracklist on a mixtape card; every button runs the array method it names on `songs`, and the lines re-ink to match.
import { computed, state } from '@markless/core';
import MethodButton from './method-button.tsrx';
import { describe, GAP, type Method, press, readout, refusal, slotClass, slotText, startOf, TRACKS } from './model.ts';
import { art } from './trial-array.art.ts';

export default function TracklistAnatomy() @{
	const T = art.tracklist;
	let view = state(startOf(TRACKS));
	let said = state('');
	const shown = computed(() => readout(TRACKS, view.items));
	const full = computed(() => refusal(TRACKS, view, 'push') !== '');
	const empty = computed(() => view.items.length === 0);
	const strike = computed(() => T.strikes[view.gone] ?? T.strikes['So What']);
	const strikeAt = computed(() => 'translate(0 ' + T.rows[Math.max(0, view.before.length - 1)].y + ')');
	const strikeClass = computed(() => (view.method === 'pop' && view.beat !== 'rest' ? 'strike strike-' + view.beat : 'strike'));
	function act(method: Method) {
		const no = refusal(TRACKS, view, method);
		if (no !== '') {
			said = no;
			return;
		}
		const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const next = press(TRACKS, view, method, performance.now(), calm ? 0 : GAP);
		if (next === view) return;
		view = next;
		said = describe(TRACKS, view);
	}

	<figure
		class="anatomy tracklist"
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			view = startOf(TRACKS);
			said = describe(TRACKS, view);
		}}
	>
		<svg class="scene" viewBox={'0 0 ' + T.width + ' ' + T.height} aria-hidden="true">
			<path class="pencil" d={T.pencil} />
			<path class="shade" d={T.shadow} />
			<path class="hatch" d={T.shadowHatch} />
			<path class="card" d={T.card} />
			<path class="spine" d={T.spine} />
			<path class="hatch" d={T.spineHatch} />
			<path class="ink" d={T.ink} />
			<path class="ink faint" d={T.rules} />
			<text class="name" x={T.title.x} y={T.title.y}>songs</text>
			@for (const row of T.rows; key row.i) {
				<g class={slotClass(view, row.i)}>
					<path class="wash" d={row.wash} />
					<text class="index" x={T.indexX} y={row.y}>{row.i}</text>
					<text class="song" x={T.songX} y={row.y}>{slotText(TRACKS, view, row.i)}</text>
				</g>
			}
			<path class={strikeClass} d={strike.path} transform={strikeAt} style={'--len: ' + strike.len} />
		</svg>
		<p class="array"><code>{shown}</code></p>
		<div class="buttons" role="group" aria-label="Array methods on songs">
			<MethodButton name="push" off={full} onPress={() => act('push')} />
			<MethodButton name="pop" off={empty} onPress={() => act('pop')} />
			<MethodButton name="reverse" onPress={() => act('reverse')} />
			<MethodButton name="sort" onPress={() => act('sort')} />
		</div>
		<figcaption class="sr">
			An ink drawing of a mixtape card with a hand-written tracklist, its lines numbered from 0. The buttons run array methods on songs:
			push writes a new song on the next line, pop strikes out the last line, and reverse and sort re-write the lines in their new
			order; the lines that changed get a yellow wash. Escape starts again.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.tracklist {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				--card: color-mix(in oklch, var(--paper) 55%, white);

				html.dark & {
					--card: var(--figure-sheet);
				}
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.6;
				opacity: 0.5;
			}

			.shade {
				fill: var(--figure-shade);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.7;
				stroke-linecap: round;
				opacity: 0.45;
			}

			.ink {
				fill: var(--ink);
			}

			.faint {
				opacity: 0.35;
			}

			.card {
				fill: var(--card);
			}

			.spine {
				fill: var(--figure-kraft);
			}

			.name {
				fill: var(--ink);
				font: 700 22px var(--font-mono);
			}

			.index {
				fill: var(--ink);
				font: 600 15px var(--font-mono);
				opacity: 0.55;
			}

			.song {
				fill: var(--ink);
				font: 500 21px 'Shantell Sans', system-ui, sans-serif;
			}

			.wash {
				fill: var(--yellow);
				opacity: 0;
				mix-blend-mode: multiply;

				html.dark & {
					mix-blend-mode: normal;
				}
			}

			html.dark .reink .song {
				fill: var(--on-accent);
			}

			.slot:not(.on, .struck) :is(.index, .song) {
				opacity: 0;
			}

			.struck .index {
				opacity: 0;
			}

			.reink .wash {
				opacity: 0.75;
			}

			html.dark .reink .wash {
				fill: color-mix(in oklch, var(--yellow) 70%, var(--cream));
				opacity: 1;
			}

			.reink-odd .song {
				animation: write-a 560ms ease-out;
			}

			.reink-even .song {
				animation: write-b 560ms ease-out;
			}

			.reink-odd .wash {
				animation: wash-a 560ms ease-out;
			}

			.reink-even .wash {
				animation: wash-b 560ms ease-out;
			}

			.struck .song {
				opacity: 0;
			}

			.struck-odd .song {
				animation: rub-a 720ms linear;
			}

			.struck-even .song {
				animation: rub-b 720ms linear;
			}

			.strike {
				fill: none;
				stroke: var(--ink);
				stroke-width: 2.4;
				stroke-linecap: round;
				opacity: 0;
				stroke-dasharray: calc(var(--len) * 1px);
			}

			.strike-odd {
				animation: strike-a 720ms linear;
			}

			.strike-even {
				animation: strike-b 720ms linear;
			}

			@keyframes write-a {
				from {
					clip-path: inset(0 100% 0 0);
				}

				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes write-b {
				from {
					clip-path: inset(0 100% 0 0);
				}

				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes wash-a {
				from {
					opacity: 0;
				}
			}

			@keyframes wash-b {
				from {
					opacity: 0;
				}
			}

			@keyframes rub-a {
				0%,
				65% {
					opacity: 1;
				}

				100% {
					opacity: 0;
				}
			}

			@keyframes rub-b {
				0%,
				65% {
					opacity: 1;
				}

				100% {
					opacity: 0;
				}
			}

			@keyframes strike-a {
				0% {
					opacity: 1;
					stroke-dashoffset: calc(var(--len) * 1px);
				}

				45%,
				65% {
					opacity: 1;
					stroke-dashoffset: 0;
				}

				100% {
					opacity: 0;
					stroke-dashoffset: 0;
				}
			}

			@keyframes strike-b {
				0% {
					opacity: 1;
					stroke-dashoffset: calc(var(--len) * 1px);
				}

				45%,
				65% {
					opacity: 1;
					stroke-dashoffset: 0;
				}

				100% {
					opacity: 0;
					stroke-dashoffset: 0;
				}
			}

			.array {
				margin: var(--space-xs, 0.5rem) 0 var(--space-s, 0.75rem);
				text-align: center;
			}

			.array code {
				padding: 0;
				background: none;
				font-size: 0.8rem;
			}

			.buttons {
				display: flex;
				flex-wrap: wrap;
				justify-content: center;
				gap: 0.5rem;
			}

			@media (prefers-reduced-motion: reduce) {
				.scene * {
					animation: none !important;
					transition: none !important;
				}
			}

			.sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		</style>
	</figure>
}
