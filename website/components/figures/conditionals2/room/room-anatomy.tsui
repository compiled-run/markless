// A corridor, its door, and the room behind it: the room is on the page only while you are inside, so leaving takes it away and coming back builds it new, pots whole again.
// Each pot is a plain checkbox with no state behind it, so a smashed pot lives in the element alone and goes when the room goes.
import { state } from '@markless/core';
import { describeRoom, SMASHED } from './model.ts';
import { art } from './room.art.ts';

export default function RoomAnatomy() @{
	let inside = state(false);
	let touched = state('rest');
	let smashed = state(0);
	let said = state('');
	function walk() {
		touched = 'yes';
		inside = !inside;
		said = describeRoom(inside, smashed);
		smashed = 0;
	}
	const at = (p: number[]) => 'transform: translate(' + p[0] + 'px, ' + p[1] + 'px)';

	<figure class="anatomy room">
		<div
			class="scene"
			data-touched={touched}
			data-inside={inside ? 'yes' : 'no'}
			data-smashed={smashed}
			onChange={(event) => {
				const pot = event.target;
				if (!(pot instanceof HTMLInputElement)) return;
				if (!pot.checked) {
					pot.checked = true;
					return;
				}
				smashed = smashed + 1;
				said = SMASHED;
			}}
		>
			<svg viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A dungeon corridor seen from above, with a door at its end">
				<g aria-hidden="true">
					<path class="floor" d={art.corridor.floor} />
					<path class="hatch" d={art.corridor.stones} />
					<path class="ink faint" d={art.corridor.flags} />
					<path class="ink" d={art.corridor.ink} />
					<path class="pencil-ink hint" d={art.hint} />
				</g>
				@if (inside) {
					<g class="built" aria-hidden="true">
						<path class="floor" d={art.room.paper} />
						<path class="wash" d={art.room.wash} />
						<path class="hatch" d={art.room.walls} />
						<path class="ink" d={art.room.ink} />
					</g>
				}
				<g
					class="door"
					tabindex="0"
					role="button"
					aria-label={inside ? 'The door. Go back out to the corridor' : 'The door. Go into the room'}
					onClick={walk}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						walk();
					}}
				>
					<path class="hit" d={art.door.hit} />
					<path class="pencil" d={art.door.swing} />
					<path class="leaf" d={art.door.paper} />
					<path class="leaf-wash" d={art.door.wash} />
					<path class="ink on-leaf" d={art.door.ink} />
				</g>
				<g class="hero" aria-hidden="true" style={at(inside ? art.inside : art.outside)}>
					<path class="cloak" d={art.hero.paper} />
					<path class="hatch" d={art.hero.hatch} />
					<path class="ink" d={art.hero.ink} />
				</g>
			</svg>
			@if (inside) {
				<div class="pots">
					<label class="pot" style={'left:' + art.pots[0]!.x * 100 + '%;top:' + art.pots[0]!.y * 100 + '%;width:' + art.pots[0]!.size * 100 + '%'}>
						<input
							type="checkbox"
							aria-label="A clay pot. Smash it"
						/>
						<svg viewBox={-art.pot.r + ' ' + -art.pot.r + ' ' + art.pot.r * 2 + ' ' + art.pot.r * 2} aria-hidden="true">
							<g class="whole">
								<path class="clay" d={art.pot.whole.paper} />
								<path class="hatch" d={art.pot.whole.hatch} />
								<path class="ink" d={art.pot.whole.ink} />
							</g>
							<g class="broken">
								<path class="clay" d={art.pot.broken.paper} />
								<path class="ink" d={art.pot.broken.ink} />
							</g>
						</svg>
					</label>
					<label class="pot" style={'left:' + art.pots[1]!.x * 100 + '%;top:' + art.pots[1]!.y * 100 + '%;width:' + art.pots[1]!.size * 100 + '%'}>
						<input
							type="checkbox"
							aria-label="A clay pot. Smash it"
						/>
						<svg viewBox={-art.pot.r + ' ' + -art.pot.r + ' ' + art.pot.r * 2 + ' ' + art.pot.r * 2} aria-hidden="true">
							<g class="whole">
								<path class="clay" d={art.pot.whole.paper} />
								<path class="hatch" d={art.pot.whole.hatch} />
								<path class="ink" d={art.pot.whole.ink} />
							</g>
							<g class="broken">
								<path class="clay" d={art.pot.broken.paper} />
								<path class="ink" d={art.pot.broken.ink} />
							</g>
						</svg>
					</label>
				</div>
			}
		</div>
		<figcaption class="sr">
			An ink drawing, seen from above, of a dungeon corridor with a hooded hero in it and a pink door at its end. Beyond the door is bare paper. Press the door: the hero steps through and the room
			behind it is drawn, with two clay pots you can smash. Smash one, then press the door to leave: the whole room is gone from the page, not darkened. Go back in: the room is built new and both pots
			are whole again.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.room {
				margin: var(--space-m) 0;
			}

			.scene {
				position: relative;
				user-select: none;
				-webkit-user-select: none;
			}

			.scene > svg {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.ink {
				fill: var(--ink);
			}

			.faint {
				opacity: 0.6;
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.4;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.5;
				stroke-dasharray: 1.5 1.5;
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.scene:not([data-touched='rest']) .hint {
				opacity: 0;
			}

			.floor {
				fill: var(--figure-sheet);
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.35;
				mix-blend-mode: multiply;

				html.dark & {
					display: none;
				}
			}

			.leaf {
				fill: var(--figure-sheet);
			}

			.leaf-wash {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			html.dark .on-leaf {
				fill: var(--on-accent);
			}

			.cloak {
				fill: color-mix(in srgb, var(--purple) 45%, var(--cream));
			}

			html.dark .hero :is(.ink) {
				fill: var(--on-accent);
			}

			html.dark .hero .hatch {
				stroke: var(--on-accent);
			}

			.hit {
				fill: transparent;
			}

			.door {
				cursor: pointer;
				outline: none;
			}

			.door:focus-visible .hit {
				stroke: var(--ink);
				stroke-dasharray: 2 2;
				stroke-width: 0.6;
			}

			.hero {
				transition: transform 380ms cubic-bezier(0.4, 0, 0.3, 1);
			}

			.scene[data-inside='no'] .hero {
				transition-duration: 300ms;
			}

			.scene:not([data-touched='rest']) .built {
				animation: build 520ms cubic-bezier(0.3, 0.6, 0.4, 1) both;
			}

			.scene:not([data-touched='rest']) .pot {
				animation: show 220ms 380ms both;
			}

			@keyframes build {
				from {
					clip-path: inset(0 100% 0 0);
				}
				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes show {
				from {
					opacity: 0;
				}
			}

			.pots {
				position: absolute;
				inset: 0;
				z-index: 1;
				pointer-events: none;
			}

			.pot {
				position: absolute;
				aspect-ratio: 1;
				translate: -50% -50%;
				cursor: pointer;
				pointer-events: auto;
			}

			.pot:has(:checked) {
				cursor: default;
				pointer-events: none;
			}

			.pot input {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				margin: 0;
				opacity: 0;
				cursor: inherit;
			}

			.pot svg {
				display: block;
				width: 100%;
				height: 100%;
				overflow: visible;
				pointer-events: none;
			}

			.pot:has(:focus-visible) svg {
				outline: 1.5px dashed var(--ink);
				outline-offset: 2px;
				border-radius: 50%;
			}

			.clay {
				fill: var(--figure-kraft);
			}

			.broken,
			.pot:has(:checked) .whole {
				display: none;
			}

			.pot:has(:checked) .broken {
				display: inline;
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
