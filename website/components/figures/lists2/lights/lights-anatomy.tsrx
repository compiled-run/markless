// The lineup with the lights out: press a man and the witness's arm points at him; flick the light switch and the men swap places in the dark.
// The same line is drawn by two real @for blocks, one keyed by suspect.id and one by i. The pick is the row's own radio button, and the arm points at whichever spot holds the checked one.
import { element, state } from '@markless/core';
import { art as lineup } from '../lineup/lineup.art.ts';
import { describeKey, describePick, describeShuffle, shuffle, type Key, type Lights } from './model.ts';
import { inOrder, walk } from './motion.ts';
import KeyChoice from '../lineup/key-choice.tsrx';
import { art } from './lights.art.ts';

const START = lineup.suspects.map((man) => ({
	...man,
	glow: art.fright[man.id].wash,
	scared: art.fright[man.id].cover,
	scaredInk: art.fright[man.id].ink,
	scaredDark: art.fright[man.id].dark,
}));

export default function LightsAnatomy() @{
	let line = state(START.slice());

	let key = state<Key>('id');

	let lights = state<Lights>('on');

	let held = state(2);

	let picked = state('');

	let said = state('');

	const byId = element<HTMLFormElement>();

	const bySpot = element<HTMLFormElement>();

	const idRows = element<HTMLLabelElement[]>();

	const spotRows = element<HTMLLabelElement[]>();

	function rows(): HTMLLabelElement[] {
		return inOrder((key === 'id' ? idRows : spotRows) ?? []);
	}

	function chosen(): number {
		return rows().findIndex((row) => row.control instanceof HTMLInputElement && row.control.checked);
	}

	function pick(event: Event) {
		const box = event.target;
		if (!(box instanceof HTMLInputElement)) return;
		const row = rows().find((one) => one.control === box);
		said = describePick(row?.dataset.id ?? '');
	}

	function flick() {
		if (lights !== 'on') return;
		const spot = chosen();
		held = spot < 0 ? 2 : spot;
		picked = rows()[spot]?.dataset.id ?? '';
		lights = 'off';
		said = 'The lights go out.';
	}

	function dimmed() {
		if (lights === 'off') {
			lights = 'back';
			walk(key === 'id' ? byId : bySpot, rows, () => {
				line = shuffle(line);
			});
			return;
		}
		if (lights !== 'back') return;
		lights = 'on';
		const spot = chosen();
		said = describeShuffle(picked, rows()[spot]?.dataset.id ?? '', spot);
	}

	function choose(next: Key): boolean {
		if (lights !== 'on') return false;
		const named = byId;
		const placed = bySpot;
		key = next;
		named?.reset();
		placed?.reset();
		said = describeKey(key);
		return true;
	}

	function reset(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		if (lights !== 'on') return;
		line = START.slice();
		byId?.reset();
		bySpot?.reset();
		said = 'The lineup is back as it started, and nobody is picked.';
	}

	<figure
		class="anatomy lights"
		data-key={key}
		data-lights={lights}
		style={art.layout + ';--held:' + held}
		onKeyDown={reset}
	>
		<div class="scene" role="group" aria-label="A police lineup of five men, seen through the viewing glass">
			<svg class="wall" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
				<path class="paper" d={art.wall.paper} />
				<path class="hatch" d={art.wall.band} />
				<path class="pencil" d={art.wall.guides} />
				<path class="rule" d={art.wall.ruled} />
				<path class="rule thin" d={art.wall.ruledThin} />
				<path class="ink" d={art.wall.ink} />
				<path class="hatch" d={art.wall.floor} />
				<path class="ink" d={art.wall.tape} />
				<text class="spot" x={art.wall.numbers[0]} y={art.wall.numberY}>1</text>
				<text class="spot" x={art.wall.numbers[1]} y={art.wall.numberY}>2</text>
				<text class="spot" x={art.wall.numbers[2]} y={art.wall.numberY}>3</text>
				<text class="spot" x={art.wall.numbers[3]} y={art.wall.numberY}>4</text>
				<text class="spot" x={art.wall.numbers[4]} y={art.wall.numberY}>5</text>
				<path class="sill" d={art.glass.ledge} />
				<path class="hatch" d={art.glass.ledgeTone} />
				<path class="ink" d={art.glass.ledgeInk} />
				<path class="shade" d={art.glass.below} />
			</svg>

			<form el={byId} class="line" hidden={key !== 'id'} onChange={pick}>
				@for (const suspect of line; key suspect.id) {
					<label el={idRows} class="suspect" data-id={suspect.id}>
						<input type="radio" name="witness-by-id" aria-label={suspect.who} />
						<svg class="person" viewBox={art.box} aria-hidden="true">
							<path class="glow" d={suspect.glow} />
							<path class="shade" d={suspect.shadow} />
							<path class="paper" d={suspect.fill} />
							<path class="kraft" d={suspect.kraft} />
							<path class="hatch" d={suspect.tone} />
							<path class="ink" d={suspect.dark} />
							<path class="ink" d={suspect.ink} />
							<g class="fright">
								<path class="paper" d={suspect.scared} />
								<path class="ink" d={suspect.scaredInk} />
								<path class="ink" d={suspect.scaredDark} />
							</g>
						</svg>
					</label>
				}
			</form>

			<form el={bySpot} class="line" hidden={key !== 'i'} onChange={pick}>
				@for (const suspect of line; index i; key i) {
					<label el={spotRows} class="suspect" data-id={suspect.id}>
						<input type="radio" name="witness-by-spot" aria-label={suspect.who} />
						<svg class="person" viewBox={art.box} aria-hidden="true">
							<path class="glow" d={suspect.glow} />
							<path class="shade" d={suspect.shadow} />
							<path class="paper" d={suspect.fill} />
							<path class="kraft" d={suspect.kraft} />
							<path class="hatch" d={suspect.tone} />
							<path class="ink" d={suspect.dark} />
							<path class="ink" d={suspect.ink} />
							<g class="fright">
								<path class="paper" d={suspect.scared} />
								<path class="ink" d={suspect.scaredInk} />
								<path class="ink" d={suspect.scaredDark} />
							</g>
						</svg>
					</label>
				}
			</form>

			<button class="light-switch" type="button" aria-label="Turn the lights off" onClick={flick}>
				<svg viewBox={art.lightSwitch.view} aria-hidden="true">
					<path class="paper" d={art.lightSwitch.plate} />
					<path class="hatch" d={art.lightSwitch.plateTone} />
					<path class="ink" d={art.lightSwitch.plateInk} />
					<path class="ink" d={art.lightSwitch.slot} />
					<g class="lever" style={'--travel:' + art.lightSwitch.travel + 'px'}>
						<path class="disc" d={art.lightSwitch.lever} />
						<path class="on-disc" d={art.lightSwitch.leverInk} />
					</g>
				</svg>
			</button>

			<div class="dark" onAnimationEnd={dimmed} />

			<svg class="glints" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
				<path d={art.glass.glints} />
			</svg>

			<svg class="arm" viewBox={art.arm.view} aria-hidden="true">
				<path class="kraft" d={art.arm.kraft} />
				<path class="paper" d={art.arm.paper} />
				<path class="hatch" d={art.arm.tone} />
				<path class="ink" d={art.arm.ink} />
			</svg>
		</div>

		<KeyChoice value={key} onChoose={choose} />

		<figcaption class="sr">
			An ink drawing of a police lineup seen through the viewing glass: a wall with height lines and the spot numbers 1 to 5, five made-up men standing in front of it, and a light switch on the wall. Press a man and the witness's arm comes up from below the glass and points at him, and he looks frightened. Press the light switch: the room goes dark, the men swap places, and the lights come back. Under the drawing you choose how the men are told apart: by who he is, key suspect.id, or by where he stands, key i. By who he is, the arm points at the same man in his new spot. By where he stands, the arm stays on the same spot, and whoever now stands there looks frightened. Changing the choice clears the pick.
		</figcaption>

		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.lights {
				--aim: var(--held);
				margin: var(--space-m) 0;
				display: grid;
				justify-items: center;
				gap: var(--space-s, 0.6rem);
			}

			.scene {
				position: relative;
				width: 100%;
				overflow: hidden;
				user-select: none;
				-webkit-user-select: none;
			}

			.wall {
				display: block;
				width: 100%;
				height: auto;
			}

			.ink {
				fill: var(--ink);
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.kraft,
			.sill {
				fill: var(--figure-kraft);
			}

			.hatch,
			.shade,
			.glints path {
				fill: none;
				stroke-linecap: round;
			}

			.hatch {
				stroke: var(--ink);
				stroke-width: 0.3;
				opacity: 0.55;
			}

			.shade {
				stroke: var(--figure-hatch);
				stroke-width: 0.3;
				opacity: 0.7;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.35;
				stroke-dasharray: 1 1.4;
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.6;
				opacity: 0.8;
			}

			.rule.thin {
				stroke-width: 0.3;
				opacity: 0.6;
			}

			.spot {
				fill: var(--ink);
				font: 700 12px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
			}

			.line {
				position: absolute;
				left: 0;
				top: var(--row-top);
				width: var(--room);
				height: var(--row-h);
				margin: 0;
				display: flex;
			}

			.line[hidden] {
				display: none;
			}

			.lights:not([data-lights='on']) .line {
				pointer-events: none;
			}

			.suspect {
				position: relative;
				flex: 0 0 20%;
				cursor: pointer;
			}

			.suspect svg {
				position: absolute;
				inset: 0;
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
				pointer-events: none;
			}

			.suspect input {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				margin: 0;
				opacity: 0;
				cursor: inherit;
			}

			.suspect:has(:focus-visible) {
				outline: 1.5px dashed var(--ink);
				outline-offset: -2px;
				border-radius: 6px;
			}

			.fright,
			.glow {
				display: none;
				transform-box: fill-box;
				transform-origin: center;
			}

			.suspect:has(:checked) .fright,
			.suspect:has(:checked) .glow {
				display: inline;
			}

			.glow {
				fill: var(--yellow);
				mix-blend-mode: multiply;
				opacity: 0.8;

				html.dark & {
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.light-switch {
				position: absolute;
				left: var(--switch-l);
				top: var(--switch-t);
				width: var(--switch-w);
				height: var(--switch-h);
				min-width: 2.75rem;
				min-height: 2.75rem;
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.light-switch svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.light-switch:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
				border-radius: 6px;
			}

			.lever {
				translate: 0 0;
			}

			.lights:not([data-lights='on']) .lever {
				translate: 0 var(--travel);
			}

			.dark {
				position: absolute;
				inset: 0 0 auto;
				height: var(--glass);
				background: var(--slab);
				opacity: 0;
				pointer-events: none;
			}

			.lights[data-lights='off'] .dark {
				animation: dim 160ms linear both;
			}

			.lights[data-lights='back'] .dark {
				animation: undim 200ms linear 250ms both;
			}

			.glints {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				pointer-events: none;
			}

			.glints path {
				fill: var(--raised);
				opacity: 0.55;
			}

			.arm {
				position: absolute;
				left: 0;
				top: var(--arm-top);
				width: var(--arm-w);
				height: var(--arm-h);
				overflow: visible;
				translate: calc(var(--aim) * 100%) 105%;
				pointer-events: none;
			}

			.lights:has(.line:not([hidden]) :checked) .arm {
				translate: calc(var(--aim) * 100%) 0;
			}

			.lights[data-lights='on']:has(.line:not([hidden]) .suspect:nth-child(1 of .suspect) :checked) {
				--aim: 0;
			}

			.lights[data-lights='on']:has(.line:not([hidden]) .suspect:nth-child(2 of .suspect) :checked) {
				--aim: 1;
			}

			.lights[data-lights='on']:has(.line:not([hidden]) .suspect:nth-child(3 of .suspect) :checked) {
				--aim: 2;
			}

			.lights[data-lights='on']:has(.line:not([hidden]) .suspect:nth-child(4 of .suspect) :checked) {
				--aim: 3;
			}

			.lights[data-lights='on']:has(.line:not([hidden]) .suspect:nth-child(5 of .suspect) :checked) {
				--aim: 4;
			}

			.disc {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.on-disc {
				fill: var(--on-accent);
			}

			@keyframes dim {
				from {
					opacity: 0;
				}

				to {
					opacity: 0.93;
				}
			}

			@keyframes undim {
				0% {
					opacity: 0.93;
				}

				100% {
					opacity: 0;
				}
			}

			@keyframes gasp {
				from {
					scale: 0.5;
				}

				60% {
					scale: 1.15;
				}
			}

			@keyframes shiver {
				25% {
					translate: -1.5% 0;
				}

				75% {
					translate: 1.5% 0;
				}
			}

			@keyframes flicker {
				0% {
					opacity: 0.93;
				}

				30% {
					opacity: 0.2;
				}

				45% {
					opacity: 0.75;
				}

				70% {
					opacity: 0.1;
				}

				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.lights[data-lights='off'] .dark {
					animation-duration: 380ms;
					animation-timing-function: ease-in;
				}

				.lights[data-lights='back'] .dark {
					animation: flicker 520ms linear 1150ms both;
				}

				.lever {
					transition: translate 160ms ease-out;
				}

				.arm {
					transition: translate 480ms cubic-bezier(0.3, 1.3, 0.5, 1);
				}

				.lights[data-lights='on'] .suspect:has(:checked) .fright {
					animation: gasp 420ms ease-out;
				}

				.lights[data-lights='on'] .suspect:has(:checked) .person {
					animation: shiver 360ms linear 2;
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
