// The first scene was set behind the curtain before it went up; press GO and the stagehand changes the scene on stage while you watch and wait. The rope brings the curtain down and up again on scene 1, already set.
import { computed, state } from '@markless/core';
import { CUE, CURTAIN_DOWN, describeScene, FIRST_SCENE, pieceOf, RAISED, ROPE, STILL_CHANGING, type After, type Phase } from './model.ts';
import { art } from './curtain.art.ts';
import { THINGS } from '../../../docs/sound.ts';

const BLANK = { fill: '', wash: '', hatch: '', ink: '' };

export default function CurtainAnatomy() @{
	let scene = state(FIRST_SCENE);
	let phase = state<Phase>('rest');
	let after = state<After>('start');
	let said = state('');
	const onStage = computed(() => art.sets[pieceOf(scene)] ?? BLANK);
	const coming = computed(() => art.sets[pieceOf(scene + 1)] ?? BLANK);
	const leaving = computed(() => art.sets[pieceOf(scene - 1)] ?? BLANK);

	function busy(): boolean {
		if (phase === 'change') said = STILL_CHANGING;
		if (phase === 'curtain') said = CURTAIN_DOWN;
		return phase !== 'rest';
	}
	function go() {
		if (busy()) return;
		phase = 'change';
		said = CUE;
	}
	function changed(event: AnimationEvent) {
		if (event.target !== event.currentTarget || phase !== 'change') return;
		scene = scene + 1;
		after = 'change';
		phase = 'rest';
		said = describeScene(scene);
	}
	function pull() {
		if (busy()) return;
		phase = 'curtain';
		said = ROPE;
	}
	function raised(event: AnimationEvent) {
		if (event.target !== event.currentTarget || phase !== 'curtain') return;
		scene = FIRST_SCENE;
		after = 'curtain';
		phase = 'rest';
		said = RAISED;
	}
	function escape(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		pull();
	}

	<figure
		class="anatomy curtain"
		data-phase={phase}
		data-after={after}
		style={'--start:' + art.moves.start + 'px;--beside:' + art.moves.beside + 'px;--off:' + art.moves.off + 'px;--rise:' + art.curtain.rise + 'px'}
		onKeyDown={escape}
	>
		<div class="scene">
			<svg viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
				<path class="paper" d={art.stage.cloth} />
				<path class="hatch faint" d={art.stage.clothHatch} />
				<path class="ink soft" d={art.stage.painted} />
				<path class="wood" d={art.stage.wood} />
				<path class="rule" d={art.stage.boards} />
				<path class="ink" d={art.stage.ink} />
				<g class="leaving">
					<path class="paper" d={leaving.fill} />
					<path class="wash" d={leaving.wash} />
					<path class="hatch on-wash" d={leaving.hatch} />
					<path class="ink on-wash" d={leaving.ink} />
				</g>
				<g class="on-stage">
					<path class="paper" d={onStage.fill} />
					<path class="wash" d={onStage.wash} />
					<path class="hatch on-wash" d={onStage.hatch} />
					<path class="ink on-wash" d={onStage.ink} />
				</g>
				<g class="crew">
					<g class="coming">
						<path class="paper" d={coming.fill} />
						<path class="wash" d={coming.wash} />
						<path class="hatch on-wash" d={coming.hatch} />
						<path class="ink on-wash" d={coming.ink} />
					</g>
					<g class="stagehand">
						<path class="dark" d={art.stagehand.clothes} />
						<path class="hatch" d={art.stagehand.hatch} />
						<path class="paper" d={art.stagehand.skin + art.stagehand.socks} />
						<path class="ink" d={art.stagehand.shoes} />
						<path class="ink" d={art.stagehand.ink} />
					</g>
				</g>
				<path class="dark" d={art.stage.legs} />
				<path class="hatch" d={art.stage.legHatch} />
				<path class="ink" d={art.stage.legInk} />
				<g class="feet" onAnimationEnd={raised}>
					<path class="paper" d={art.feet.socks} />
					<path class="ink" d={art.feet.shoes} />
					<path class="ink" d={art.feet.ink} />
				</g>
				<g class="house-curtain">
					<path class="drape" d={art.curtain.fill} />
					<path class="hatch on-drape" d={art.curtain.hatch} />
					<path class="ink on-drape" d={art.curtain.ink} />
				</g>
				<path class="drape" d={art.pelmet.fill} />
				<path class="hatch on-drape" d={art.pelmet.hatch} />
				<path class="ink on-drape" d={art.pelmet.ink} />
				<path class="frame" d={art.arch.frame} />
				<path class="paper" d={art.arch.crest} />
				<path class="hatch" d={art.arch.hatch} />
				<path class="ink" d={art.arch.ink} />
				<path class="paper" d={art.cue.card} />
				<path class="ink" d={art.cue.cardInk} />
				<text class="number" x={art.cue.number[0]} y={art.cue.number[1]} style={'font-size:' + art.cue.numberSize + 'px'}>{scene}</text>
				<path class="slab" d={art.cue.panel} />
				<path class="paper" d={art.cue.bulb} />
				<path class="bulb" d={art.cue.bulb} onAnimationEnd={changed} />
				<path class="ink" d={art.cue.panelInk} />
				<g class="go">
					<path class="press" d={art.cue.button} />
					<path class="ink on-press" d={art.cue.buttonInk} />
					<text class="go-word" x={art.cue.go[0]} y={art.cue.go[1]} style={'font-size:' + art.cue.goSize + 'px'}>GO</text>
				</g>
				<path class="ink" d={art.rope.ink} />
				<g class="grip">
					<path class="press" d={art.rope.grip} />
					<path class="ink on-press" d={art.rope.gripInk} />
				</g>
				<path class="dark" d={art.front.stalls} />
				<path class="hatch faint" d={art.front.stallsHatch} />
				<path class="paper" d={art.front.apron} />
				<path class="paper" d={art.front.lights} />
				<path class="ink" d={art.front.apronInk} />
				<path class="head" d={art.front.heads} />
				<path class="hatch" d={art.front.headHatch} />
				<path class="ink" d={art.front.headInk} />
				<path class="pencil-ink hint" d={art.cue.hint + art.rope.hint} />
			</svg>
			<button
				class="control"
				type="button"
				style={'left:' + art.goHit.x * 100 + '%;top:' + art.goHit.y * 100 + '%;width:' + art.goHit.w * 100 + '%;height:' + art.goHit.h * 100 + '%'}
				aria-label="GO: cue the stagehand to change the scene"
				data-sound={THINGS.cueButton}
				onClick={go}
			></button>
			<button
				class="control"
				type="button"
				style={'left:' + art.ropeHit.x * 100 + '%;top:' + art.ropeHit.y * 100 + '%;width:' + art.ropeHit.w * 100 + '%;height:' + art.ropeHit.h * 100 + '%'}
				aria-label="The curtain rope: pull it to bring the curtain down and up again"
				onClick={pull}
			></button>
		</div>
		<figcaption class="sr">
			An ink drawing of a theatre stage seen from the stalls, over the backs of the audience's heads. The purple curtain is up, and scene 1 is already set: a cut-out tree on a wheeled wagon. A card on
			the arch shows the scene number. Press GO on the cue box at the left: a stagehand in black wheels the next set piece on from the side while the cue light glows, and after a short wait he swaps it
			in for the old one, in front of you. Pull the rope at the right: the curtain comes down, the stagehand's striped socks show under it while he sets the stage, and it goes up again on scene 1, already
			set.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.curtain {
				margin: var(--space-m) 0;
			}

			.scene {
				position: relative;
				user-select: none;
				-webkit-user-select: none;
			}

			.scene svg {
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

			.soft {
				opacity: 0.45;
			}

			.frame {
				fill: var(--paper);
				fill-rule: evenodd;
			}

			.wood {
				fill: var(--wood);
			}

			.slab {
				fill: var(--raised);
			}

			.dark,
			.head {
				fill: var(--figure-shade);
			}

			.hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.hatch.faint {
				opacity: 0.3;
			}

			.rule {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.3;
				opacity: 0.4;
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.75;
				mix-blend-mode: multiply;
			}

			.drape {
				fill: color-mix(in srgb, var(--purple) 55%, var(--cream));
			}

			.press {
				fill: color-mix(in srgb, var(--pink) 75%, var(--cream));
			}

			.bulb {
				fill: var(--yellow);
				opacity: 0;
			}

			html.dark .wash {
				fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
				mix-blend-mode: normal;
				opacity: 1;
			}

			html.dark :is(.on-wash, .on-drape, .on-press) {
				fill: var(--on-accent);
			}

			html.dark .hatch:is(.on-wash, .on-drape) {
				fill: none;
				stroke: var(--on-accent);
			}

			.number,
			.go-word {
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-weight: 700;
				text-anchor: middle;
				dominant-baseline: middle;
			}

			.number {
				fill: var(--ink);
			}

			.go-word {
				fill: var(--on-accent);
			}

			.leaving,
			.crew,
			.feet {
				visibility: hidden;
			}

			.coming {
				translate: var(--beside) 0;
			}

			.leaving {
				translate: var(--off) 0;
			}

			.house-curtain {
				translate: 0 var(--rise);
			}

			.curtain[data-phase='change'] .crew,
			.curtain[data-phase='curtain'] .feet {
				visibility: visible;
			}

			.curtain[data-phase='curtain'] .house-curtain {
				translate: 0 0;
			}

			.curtain[data-phase='change'] .bulb {
				animation: curtain-standby 1500ms linear forwards;
			}

			.curtain[data-phase='curtain'] .feet {
				animation: curtain-hold 1100ms linear forwards;
			}

			.curtain:not([data-after='start']) .hint,
			.curtain:not([data-phase='rest']) .hint {
				opacity: 0;
			}

			.control {
				position: absolute;
				margin: 0;
				padding: 0;
				border: 0;
				border-radius: 8px;
				background: none;
				cursor: pointer;
				touch-action: manipulation;
			}

			.control:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			@keyframes curtain-standby {
				0% {
					opacity: 0.4;
				}
				100% {
					opacity: 1;
				}
			}

			@keyframes curtain-hold {
				0%,
				20% {
					opacity: 0;
				}
				24%,
				82% {
					opacity: 1;
				}
				86%,
				100% {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.curtain[data-phase='change'] .bulb {
					animation-timing-function: steps(3, end);
				}
			}

			@media (prefers-reduced-motion: no-preference) {
				.house-curtain {
					transition: translate 240ms ease-in-out;
				}

				.curtain[data-phase='change'] .crew {
					animation: curtain-walk 1500ms ease-in-out both;
				}

				.curtain[data-phase='change'] .stagehand {
					animation: curtain-step 250ms ease-in-out infinite alternate;
				}

				.curtain[data-phase='curtain'] .feet path {
					animation: curtain-shuffle 180ms steps(2, end) infinite alternate;
				}

				.curtain[data-phase='curtain'] .grip {
					animation: curtain-tug 260ms ease-out;
				}

				.curtain[data-phase='change'] .go {
					translate: 0 1.5px;
				}

				.curtain[data-after='change'][data-phase='rest'] .on-stage {
					animation: curtain-swap-in 220ms ease-out;
				}

				.curtain[data-after='change'][data-phase='rest'] .leaving {
					visibility: visible;
					animation: curtain-swap-out 220ms ease-in;
				}

				.curtain[data-after='change'][data-phase='rest'] .crew {
					animation: curtain-exit 300ms ease-in forwards;
				}

				.curtain[data-after='change'][data-phase='rest'] .crew .coming {
					visibility: hidden;
				}
			}

			@keyframes curtain-walk {
				from {
					translate: var(--start) 0;
				}
			}

			@keyframes curtain-exit {
				from {
					visibility: visible;
				}
				to {
					translate: var(--start) 0;
					visibility: hidden;
				}
			}

			@keyframes curtain-step {
				to {
					translate: 0 -2px;
				}
			}

			@keyframes curtain-shuffle {
				to {
					translate: 4px 0;
				}
			}

			@keyframes curtain-tug {
				50% {
					translate: 0 8px;
				}
			}

			@keyframes curtain-swap-in {
				from {
					translate: var(--beside) 0;
				}
			}

			@keyframes curtain-swap-out {
				from {
					translate: 0 0;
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
