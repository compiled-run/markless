// A skull on a post and a dialogue wheel: push the stick at what you want to say and let go, and the skull gives the one reply that answer gets; only that reply's bubble is on the page.
import { state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { aimAt, clampStick, describeAnswer, REPLIES } from './model.ts';
import type { Answer, Said } from './model.ts';
import { art } from './wheel.art.ts';

export default function WheelAnatomy() @{
	let answer = state<Said>('nothing');
	let aim = state<Answer | ''>('');
	let dx = state(0);
	let dy = state(0);
	let held = state(false);
	let fromX = state(0);
	let fromY = state(0);
	let scale = state(1);
	let beat = state('rest');
	let said = state('');
	function say(next: Said) {
		answer = next;
		beat = beat === 'a' ? 'b' : 'a';
		said = describeAnswer(next);
	}
	function push(x: number, y: number) {
		const [cx, cy] = clampStick(x, y, art.reach);
		dx = cx;
		dy = cy;
		aim = aimAt(cx, cy);
	}
	function letGo() {
		if (!held) return;
		held = false;
		say(aim || 'nothing');
		push(0, 0);
	}
	const nudge: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowLeft: [-0.87, 0.5], ArrowRight: [0.87, 0.5], ArrowDown: [0, 0] };

	<figure class="anatomy wheel">
		<svg class="scene" data-beat={beat} data-held={held ? 'yes' : 'no'} viewBox={'0 0 ' + art.width + ' ' + art.height} role="group" aria-label="A talking skull on a post, and a dialogue wheel with a stick">
			<g aria-hidden="true">
				<path class="ink" d={art.skull.ground} />
				<path class="wood" d={art.skull.post.wood} />
				<path class="hatch" d={art.skull.post.hatch} />
				<path class="ink" d={art.skull.post.ink} />
				<g class="jaw">
					<path class="bone" d={art.skull.jaw.paper} />
					<path class="ink" d={art.skull.jaw.ink} />
				</g>
				<path class="bone" d={art.skull.paper} />
				<path class="hatch" d={art.skull.shade} />
				<path class="dark" d={art.skull.sockets} />
				<path class="ink" d={art.skull.ink} />
			</g>
			@switch (answer) {
				@case 'coin': {
					<g class="bubble" aria-hidden="true">
						<path class="bubble-paper" d={art.bubble.paper} />
						<path class="wash" d={art.bubble.wash} />
						<path class="ink on-wash" d={art.bubble.ink} />
						<text class="reply" x={art.bubble.text[0]} y={art.bubble.text[1]}>{REPLIES.coin}</text>
					</g>
				}
				@case 'sword': {
					<g class="bubble" aria-hidden="true">
						<path class="bubble-paper" d={art.bubble.paper} />
						<path class="wash" d={art.bubble.wash} />
						<path class="ink on-wash" d={art.bubble.ink} />
						<text class="reply" x={art.bubble.text[0]} y={art.bubble.text[1]}>{REPLIES.sword}</text>
					</g>
				}
				@case 'flower': {
					<g class="bubble" aria-hidden="true">
						<path class="bubble-paper" d={art.bubble.paper} />
						<path class="wash" d={art.bubble.wash} />
						<path class="ink on-wash" d={art.bubble.ink} />
						<text class="reply" x={art.bubble.text[0]} y={art.bubble.text[1]}>{REPLIES.flower}</text>
					</g>
				}
				@default: {
					<g class="bubble" aria-hidden="true">
						<path class="bubble-paper" d={art.bubble.paper} />
						<path class="wash" d={art.bubble.wash} />
						<path class="ink on-wash" d={art.bubble.ink} />
						<text class="reply" x={art.bubble.text[0]} y={art.bubble.text[1]}>{REPLIES.nothing}</text>
					</g>
				}
			}
			<path class="pencil" aria-hidden="true" d={art.wheel.pencil} />
			@for (const wedge of art.wheel.wedges; key wedge.key) {
				<g class={aim === wedge.answer ? 'wedge aimed' : 'wedge'} aria-hidden="true" onClick={() => say(wedge.answer)}>
					<path class="slot" d={wedge.paper} />
					<path class="wedge-wash" d={wedge.wash} />
					<path class="ink" d={wedge.ink} />
					<path class="icon-paper" d={wedge.icon.paper} />
					<path class="ink" d={wedge.icon.ink} />
				</g>
			}
			<g aria-hidden="true">
				<path class="well" d={art.wheel.well.paper} />
				<path class="hatch" d={art.wheel.well.hatch} />
				<path class="ink" d={art.wheel.well.ink} />
				<path class="pencil-ink hint" d={art.hint} />
			</g>
			<g
				class="knob"
				style={'transform: translate(' + (art.hub[0] + dx) + 'px, ' + (art.hub[1] + dy) + 'px)'}
				tabindex="0"
				role="button"
				aria-label="The dialogue stick. Up offers a coin, left draws your sword, right holds out a flower, down says nothing"
				onPointerDown={(event) => {
					capture(event);
					const box = event.currentTarget instanceof SVGGraphicsElement ? event.currentTarget.ownerSVGElement?.getBoundingClientRect() : undefined;
					scale = box && box.width > 0 ? art.width / box.width : 1;
					held = true;
					fromX = event.clientX;
					fromY = event.clientY;
				}}
				onPointerMove={(event) => {
					if (held) push((event.clientX - fromX) * scale, (event.clientY - fromY) * scale);
				}}
				onPointerUp={letGo}
				onPointerCancel={letGo}
				onTouchMove={(event) => event.preventDefault()}
				onKeyDown={(event) => {
					if (event.key !== 'ArrowUp' && event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowDown') return;
					event.preventDefault();
					const to = nudge[event.key] ?? [0, 0];
					if (event.repeat) return;
					push(to[0] * art.reach, to[1] * art.reach);
					say(aimAt(to[0] * art.reach, to[1] * art.reach) || 'nothing');
				}}
				onKeyUp={() => push(0, 0)}
			>
				<path class="hit" d={art.knob.hit} />
				<path class="knob-paper" d={art.knob.paper} />
				<path class="knob-wash" d={art.knob.wash} />
				<path class="ink on-knob" d={art.knob.ink} />
			</g>
		</svg>
		<figcaption class="sr">
			An ink drawing of a skull on a wooden post with a speech bubble, and beside it a dialogue wheel of three wedges around a pink stick: a coin at the top, a sword at the lower left and a flower
			at the lower right. Push the stick toward a wedge and let go, press a wedge, or focus the stick and press an arrow key: the skull answers in its bubble, Pass for the coin, Rude for the sword,
			Aww for the flower, and Well when you say nothing. There is only ever one bubble.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.wheel {
				margin: var(--space-m) 0;
			}

			.scene {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink {
				fill: var(--ink);
			}

			.dark {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.45;
				stroke-linecap: round;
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
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.scene:not([data-beat='rest']) .hint {
				opacity: 0;
			}

			.bone,
			.slot,
			.bubble-paper,
			.icon-paper {
				fill: var(--figure-sheet);
			}

			.wood {
				fill: var(--wood);
			}

			.well {
				fill: color-mix(in oklch, var(--ink) 12%, var(--paper));

				html.dark & {
					fill: var(--slab);
				}
			}

			.wash {
				fill: var(--yellow);
				opacity: 0.7;
				mix-blend-mode: multiply;

				html.dark & {
					fill: color-mix(in srgb, var(--yellow) 70%, var(--cream));
					mix-blend-mode: normal;
					opacity: 1;
				}
			}

			.reply {
				font: 700 15px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				fill: var(--ink);
			}

			html.dark :is(.on-wash, .reply, .on-knob) {
				fill: var(--on-accent);
			}

			.wedge {
				cursor: pointer;
			}

			.wedge-wash {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
				opacity: 0;
			}

			.wedge.aimed .wedge-wash {
				opacity: 1;
			}

			html.dark .wedge.aimed .ink {
				fill: var(--on-accent);
			}

			html.dark .wedge.aimed .icon-paper {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			.knob-paper {
				fill: var(--figure-sheet);
			}

			.knob-wash {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			.hit {
				fill: transparent;
			}

			.knob {
				cursor: grab;
				outline: none;
				touch-action: none;
				transition: transform 240ms cubic-bezier(0.3, 1.5, 0.5, 1);
			}

			.scene[data-held='yes'] .knob {
				cursor: grabbing;
				transition: none;
			}

			.knob:focus-visible .knob-paper {
				stroke: var(--ink);
				stroke-dasharray: 2 2;
				stroke-width: 0.8;
			}

			.jaw {
				transform-box: fill-box;
				transform-origin: 50% 0;
			}

			.scene[data-beat='a'] .jaw {
				animation: chat-a 420ms ease-out;
			}

			.scene[data-beat='b'] .jaw {
				animation: chat-b 420ms ease-out;
			}

			.scene:not([data-beat='rest']) .bubble {
				transform-box: fill-box;
				transform-origin: 0% 100%;
				animation: speak 260ms cubic-bezier(0.3, 1.4, 0.5, 1) both;
			}

			@keyframes chat-a {
				30%,
				70% {
					transform: translateY(3px);
				}
			}

			@keyframes chat-b {
				30%,
				70% {
					transform: translateY(3px);
				}
			}

			@keyframes speak {
				from {
					transform: scale(0.4);
					opacity: 0;
				}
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
