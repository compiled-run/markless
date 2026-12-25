// A street with a cottage from another file in it: the lamp puts the class night on the street, the cottage's own .night rule lights its windows, the street's curtains stop at the cottage.
import { state } from '@markless/core';
import { describeNight, RESET } from './model.ts';
import { art } from './night-street.art.ts';

export default function NightStreetAnatomy() @{
	let night = state(false);
	let said = state('');

	function flip() {
		night = !night;
		said = describeNight(night);
	}
	function press(event: KeyboardEvent) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		flip();
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		night = false;
		said = RESET;
	}

	<figure class="anatomy night-street" onKeyDown={reset}>
		<svg
			class={night ? 'street night' : 'street'}
			viewBox={'0 0 ' + art.width + ' ' + art.height}
			role="group"
			aria-label="A street of houses with a cottage from another file"
		>
			<g aria-hidden="true">
				<path class="paper" d={art.street.tab.paper} />
				<path class="ink" d={art.street.tab.ink} />
				<text class="tab-name" x={art.street.tabText.x} y={art.street.tabText.y}>street.tsrx</text>
				<path class="paper" d={art.street.paper} />
				<path class="sky" d={art.street.sky} />
				<path class="dusk" d={art.street.dusk} />
				<path class="pencil" d={art.street.pencil} />
				<g class="sun">
					<path class="sun-fill" d={art.sun.fill} />
					<path class="ink" d={art.sun.ink} />
				</g>
				<g class="moon">
					<path class="moon-fill" d={art.moon.fill} />
					<path class="ink" d={art.moon.ink} />
					<path class="ink" d={art.moon.stars} />
				</g>
				<path class="hatch" d={art.street.road} />
				<path class="rule" d={art.street.slabs} />
				<path class="ink" d={art.street.ink} />
				<path class="cone" d={art.lamp.cone} />
				<path class="rays" d={art.lamp.rays} />
				<path class="house" d={art.houses.fill} />
				<path class="kraft" d={art.houses.door} />
				<path class="hatch" d={art.houses.tone} />
				<path class="glass" d={art.houses.glass} />
				@for (const curtain of art.curtains; key curtain.id) {
					<g class="curtain">
						<path class="half from-left" d={curtain.left} />
						<path class="half from-right" d={curtain.right} />
						<path class="ink folds" d={curtain.folds} />
					</g>
				}
				<path class="ink" d={art.houses.frames} />
				<path class="ink" d={art.houses.ink} />
				<path class="ink faint" d={art.cottage.sheet} />
				<path class="paper" d={art.cottage.tab.paper} />
				<path class="ink" d={art.cottage.tab.ink} />
				<text class="tab-name" x={art.cottage.tabText.x} y={art.cottage.tabText.y}>cottage.tsrx</text>
				<path class="cottage" d={art.cottage.fill} />
				<path class="hatch" d={art.cottage.tone} />
				<path class="kraft" d={art.cottage.door} />
				<path class="glass" d={art.cottage.windows} />
				<path class="lit" d={art.cottage.glow} />
				<path class="ink" d={art.cottage.ink} />
				<path class="paper" d={art.lamp.post} />
				<path class="ink" d={art.lamp.ink} />
				<path class="lantern" d={art.lamp.head} />
				<path class="ink" d={art.lamp.headInk} />
				<path class="paper" d={art.lamp.plate} />
				<path class="ink" d={art.lamp.plateInk} />
				<text class="label" x={art.lamp.plateText.x} y={art.lamp.plateText.y}>street</text>
				<g class="tag">
					<path class="sign" d={art.lamp.night} />
					<path class="ink on-sign" d={art.lamp.nightInk} />
					<text class="label on-sign" x={art.lamp.nightText.x} y={art.lamp.nightText.y}>night</text>
				</g>
			</g>
			<g
				class="switch"
				tabindex="0"
				role="button"
				aria-pressed={night ? 'true' : 'false'}
				aria-label="The street lamp's switch. Switch the lamp on, or off again"
				onClick={flip}
				onKeyDown={press}
			>
				<path class="hit" d={art.lamp.hit} />
				<path class="press" d={art.lamp.box} />
				<path class="ink on-press" d={art.lamp.boxInk} />
				<g style={'transform:' + art.lamp.pivot}>
					<g class="lever">
						<path class="paper" d={art.lamp.lever} />
						<path class="ink" d={art.lamp.leverInk} />
					</g>
				</g>
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a street in daylight, on a sheet whose file tab reads street.tsrx: three town houses, a lamp post with a sign reading street, and between the houses a cottage with a
			thatched roof standing on its own sheet, with its own tab reading cottage.tsrx. Press the pink switch on the lamp post: the lamp comes on, a second sign reading night hangs under the first,
			and the sky goes dark with a moon and stars. The curtains close in the town houses' windows but not in the cottage's, and the cottage's own windows light up yellow. Press the switch again for
			day.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.night-street {
				margin: var(--space-m) 0;
				user-select: none;
				-webkit-user-select: none;
			}

			.street {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.ink {
				fill: var(--ink);
			}

			.faint {
				opacity: 0.7;
			}

			.paper,
			.house,
			.cottage {
				fill: var(--figure-sheet);
			}

			.kraft,
			.half {
				fill: var(--figure-kraft);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				opacity: 0.4;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.3;
				stroke-dasharray: 1 1.4;
			}

			.tab-name,
			.label {
				fill: var(--ink);
				font: 700 7.4px 'Shantell Sans', system-ui, sans-serif;
			}

			.label {
				font-size: 6.6px;
				text-anchor: middle;
			}

			.sky {
				fill: transparent;
			}

			.dusk {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.32;
				stroke-linecap: round;
				opacity: 0;
			}

			.sun-fill {
				fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
			}

			.moon-fill,
			.lit {
				fill: color-mix(in srgb, var(--yellow) 85%, var(--cream));
			}

			.moon,
			.tag,
			.lit,
			.cone,
			.rays {
				opacity: 0;
			}

			.glass {
				fill: var(--raised);
			}

			.lantern {
				fill: var(--figure-sheet);
			}

			.cone {
				fill: var(--yellow);
				mix-blend-mode: multiply;
			}

			.rays {
				fill: none;
				stroke: var(--highlight);
				stroke-width: 0.5;
				stroke-linecap: round;
			}

			.sign {
				fill: color-mix(in srgb, var(--yellow) 85%, var(--cream));
			}

			html.dark .on-sign,
			html.dark .on-press {
				fill: var(--on-accent);
			}

			.curtain .half {
				transform-box: fill-box;
				scale: 0 1;
			}

			.from-left {
				transform-origin: left;
			}

			.from-right {
				transform-origin: right;
			}

			.folds {
				opacity: 0;
			}

			.night .dusk {
				opacity: 0.75;
			}

			.night .sun {
				opacity: 0;
			}

			.night :is(.moon, .tag, .lit) {
				opacity: 1;
			}

			.night .cone {
				opacity: 0.4;
			}

			.night .rays {
				opacity: 0.8;
			}

			.night .lantern {
				fill: color-mix(in srgb, var(--yellow) 85%, var(--cream));
			}

			.night .curtain .half {
				scale: 1 1;
			}

			.night .folds {
				opacity: 1;
			}

			html.dark .cone {
				display: none;
			}

			html.dark .night .sky {
				fill: var(--slab);
			}

			html.dark .night .dusk {
				opacity: 0.18;
			}

			.press {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.lever {
				rotate: 150deg;
			}

			.night .lever {
				rotate: 30deg;
			}

			.hit {
				fill: transparent;
			}

			.switch {
				cursor: pointer;
				outline: none;
			}

			.switch:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 0.5;
				stroke-dasharray: 1.6 1.6;
			}

			@media (prefers-reduced-motion: no-preference) {
				.dusk,
				.sun,
				.moon,
				.lit,
				.cone,
				.rays,
				.folds,
				.sky {
					transition:
						opacity 220ms ease-out,
						fill 220ms ease-out;
				}

				.curtain .half,
				.lever {
					transition:
						scale 200ms ease-out,
						rotate 160ms ease-out;
				}

				.night .tag {
					animation: night-street-hang 220ms ease-out;
				}
			}

			@keyframes night-street-hang {
				from {
					translate: 0 -6px;
					opacity: 0;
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
