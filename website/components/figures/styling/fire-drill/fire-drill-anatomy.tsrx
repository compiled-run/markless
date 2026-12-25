// An office block whose middle floor is let to a tenant from another file: the alarm's --alarm reaches every floor, the landlord's .door paint stops at the tenant's doors.
import { state } from '@markless/core';
import { describeAlarm, describeCoat, other, RESET, START, type Coat } from './model.ts';
import { art } from './fire-drill.art.ts';

export default function FireDrillAnatomy() @{
	let alarm = state(false);
	let coat = state<Coat>(START);
	let beat = state('rest');
	let said = state('');

	function pull() {
		alarm = !alarm;
		said = describeAlarm(alarm);
	}
	function paint() {
		coat = other(coat);
		beat = beat === 'odd' ? 'even' : 'odd';
		said = describeCoat(coat);
	}
	function press(event: KeyboardEvent, act: () => void) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		act();
	}
	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		alarm = false;
		coat = START;
		beat = 'rest';
		said = RESET;
	}

	<figure
		class="anatomy fire-drill"
		data-alarm={alarm ? 'on' : 'off'}
		data-coat={coat}
		data-beat={beat}
		style={'--alarm:' + (alarm ? 1 : 0)}
		onKeyDown={reset}
	>
		<svg viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="An office block with a tenant on the middle floor">
			<g aria-hidden="true">
				<path class="pencil" d={art.building.pencil} />
				<path class="ink faint" d={art.sky} />
				<path class="hatch" d={art.ground.hatch} />
				<path class="rule" d={art.ground.kerb} />
				<path class="ink" d={art.ground.ink} />
				<path class="paper" d={art.building.tab.paper} />
				<path class="ink" d={art.building.tab.ink} />
				<text class="tab-name" x={art.building.tabText.x} y={art.building.tabText.y}>building.tsrx</text>
				<path class="paper" d={art.building.paper} />
				<path class="hatch" d={art.building.tone} />
				<path class="sheet" d={art.tenant.paper} />
				<path class="rule faint" d={art.tenant.stripes} />
				<path class="leaf" d={art.tenant.plant} />
				<path class="kraft" d={art.tenant.pot} />
				<path class="hatch" d={art.tenant.potTone} />
				<path class="tenant-door" d={art.tenant.doors.fill} />
				<path class="hatch on-door" d={art.tenant.doors.tone} />
				<path class="ink on-door" d={art.tenant.doors.ink} />
				<path class="landlord-door" d={art.landlord.fill} />
				<path class="hatch on-door" d={art.landlord.tone} />
				<path class="ink on-door" d={art.landlord.ink} />
				<path class="flood" d={art.light.flood} />
				<path class="glow" d={art.light.glow} />
				<path class="ink" d={art.tenant.ink} />
				<path class="ink" d={art.building.ink} />
				<path class="beacon" d={art.light.fill} />
				<path class="ink" d={art.light.ink} />
				<path class="rays" d={art.light.rays} />
				<path class="paper" d={art.tenant.tab.paper} />
				<path class="ink" d={art.tenant.tab.ink} />
				<text class="tab-name" x={art.tenant.tabText.x} y={art.tenant.tabText.y}>tenant.tsrx</text>
				<path class="kraft" d={art.roller.tray} />
				<path class="hatch" d={art.roller.trayTone} />
				<path class="coat-purple" d={art.roller.wellA} />
				<path class="coat-yellow" d={art.roller.wellB} />
				<path class="ink" d={art.roller.trayInk} />
				<text class="label" x={art.roller.text.x} y={art.roller.text.y}>.door</text>
			</g>
			<g
				class="pull"
				tabindex="0"
				role="button"
				aria-pressed={alarm ? 'true' : 'false'}
				aria-label="The fire alarm. Pull it, or press again to reset it"
				onClick={pull}
				onKeyDown={(event) => press(event, pull)}
			>
				<path class="hit" d={art.alarm.hit} />
				<path class="press" d={art.alarm.body} />
				<path class="slot" d={art.alarm.slot} />
				<path class="ink on-press" d={art.alarm.ink} />
				<text class="label on-press" x={art.alarm.text.x} y={art.alarm.text.y}>--alarm</text>
				<g class="handle" style={'--pull:' + art.alarm.pull + 'px'}>
					<path class="bar" d={art.alarm.bar} />
					<path class="ink on-press" d={art.alarm.barInk} />
				</g>
			</g>
			<g
				class="roller"
				tabindex="0"
				role="button"
				aria-label="The landlord's paint roller. Paint his doors"
				style={'--well-a:' + art.roller.wells[0] + ';--well-b:' + art.roller.wells[1]}
				onClick={paint}
				onKeyDown={(event) => press(event, paint)}
			>
				<g class="lift">
					<path class="hit" d={art.roller.hit} />
					<path class="press" d={art.roller.grip} />
					<path class="hatch on-press" d={art.roller.gripTone} />
					<path class="ink on-press" d={art.roller.gripInk} />
					<path class="ink" d={art.roller.frame} />
					<path class="sleeve" d={art.roller.sleeve} />
					<path class="ink on-door" d={art.roller.sleeveInk} />
				</g>
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of an office block, front-on with its front wall cut away. Its file tab reads building.tsrx. The top and ground floors are the landlord's, and he has painted every door
			purple. The middle floor is let to a tenant whose sheet has its own tab, tenant.tsrx, with striped wallpaper, a plant and green doors. Each floor has an alarm light on its ceiling. On the
			ground floor is a pink fire alarm labelled --alarm; on the street, the landlord's roller sits in a tray of purple and yellow paint labelled .door. Pull the alarm: the red light comes on and
			flashes slowly on every floor, the tenant's too. Press the roller: the landlord's doors take the other colour, and the tenant's doors stay green.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.fire-drill {
				margin: var(--space-m) 0;
				user-select: none;
				-webkit-user-select: none;
			}

			.fire-drill > svg {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.ink {
				fill: var(--ink);
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.sheet {
				fill: var(--raised);
			}

			.kraft {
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
				opacity: 0.7;
			}

			.rule.faint {
				opacity: 0.3;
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

			.leaf {
				fill: color-mix(in srgb, var(--green-soft) 70%, var(--cream));
			}

			.tenant-door {
				fill: color-mix(in srgb, var(--green-soft) 85%, var(--cream));
			}

			.landlord-door,
			.coat-purple {
				fill: color-mix(in srgb, var(--purple) 60%, var(--cream));
			}

			.fire-drill[data-coat='yellow'] .landlord-door,
			.coat-yellow {
				fill: color-mix(in srgb, var(--yellow) 85%, var(--cream));
			}

			.sleeve {
				fill: color-mix(in srgb, var(--yellow) 85%, var(--cream));
			}

			.fire-drill[data-coat='yellow'] .sleeve {
				fill: color-mix(in srgb, var(--purple) 60%, var(--cream));
			}

			html.dark .on-door {
				fill: var(--on-accent);
			}

			html.dark .hatch.on-door {
				fill: none;
				stroke: var(--on-accent);
			}

			.flood {
				fill: var(--figure-error);
				opacity: calc(var(--alarm) * 0.22);
				mix-blend-mode: multiply;
			}

			.glow {
				fill: none;
				stroke: var(--figure-error);
				stroke-width: 0.5;
				stroke-linecap: round;
				opacity: calc(var(--alarm) * 0.7);
			}

			html.dark .flood {
				display: none;
			}

			.beacon {
				fill: var(--figure-sheet);
			}

			.fire-drill[data-alarm='on'] .beacon {
				fill: color-mix(in srgb, var(--figure-error) 70%, var(--cream));
			}

			.rays {
				fill: var(--figure-error);
				opacity: var(--alarm);
			}

			.press {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.slot {
				fill: var(--on-accent);
			}

			.bar {
				fill: color-mix(in srgb, var(--pink) 20%, var(--cream));
			}

			.faint {
				opacity: 0.6;
			}

			html.dark .on-press {
				fill: var(--on-accent);
			}

			html.dark .hatch.on-press {
				fill: none;
				stroke: var(--on-accent);
			}

			.hit {
				fill: transparent;
			}

			.pull,
			.roller {
				cursor: pointer;
				outline: none;
			}

			.pull:focus-visible .hit,
			.roller:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 0.5;
				stroke-dasharray: 1.6 1.6;
			}

			.fire-drill[data-alarm='on'] .handle {
				translate: 0 var(--pull);
			}

			.roller {
				translate: var(--well-b);
			}

			.fire-drill[data-coat='yellow'] .roller {
				translate: var(--well-a);
			}

			@media (prefers-reduced-motion: no-preference) {
				.handle {
					transition: translate 160ms ease-out;
				}

				.roller {
					transition: translate 200ms ease-in-out;
				}

				.landlord-door,
				.sleeve {
					transition: fill 200ms ease-out 80ms;
				}

				.flood,
				.glow,
				.rays {
					transition: opacity 200ms ease-out;
				}

				.fire-drill[data-alarm='on'] :is(.flood, .glow, .rays) {
					animation: fire-drill-flash 2.4s ease-in-out 200ms infinite alternate;
				}

				.fire-drill[data-beat='odd'] .lift {
					animation: fire-drill-dip-a 200ms ease-out;
				}

				.fire-drill[data-beat='even'] .lift {
					animation: fire-drill-dip-b 200ms ease-out;
				}
			}

			@keyframes fire-drill-flash {
				to {
					opacity: calc(var(--alarm) * 0.25);
				}
			}

			@keyframes fire-drill-dip-a {
				50% {
					translate: 0 -8px;
				}
			}

			@keyframes fire-drill-dip-b {
				50% {
					translate: 0 -8px;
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
