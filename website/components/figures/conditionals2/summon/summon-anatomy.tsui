// A summoning circle and its crystal: while the crystal sits in the socket the familiar and its name sign are on the page; pull it out and both are removed, put it back and new ones are built.
// The name field is a plain input with no state behind it, so what you type lives in the element alone and goes when the element goes.
import { state } from '@markless/core';
import { capture } from '../../ink/pointer.ts';
import { describeSummon, inSocket } from './model.ts';
import { art } from './summon.art.ts';

export default function SummonAnatomy() @{
	let summoned = state(true);
	let x = state(art.socket[0]);
	let y = state(art.socket[1]);
	let held = state(false);
	let moved = state(false);
	let fromX = state(0);
	let fromY = state(0);
	let startX = state(0);
	let startY = state(0);
	let scale = state(1);
	let touched = state('rest');
	let name = state('');
	let said = state('');
	function summon(next: boolean) {
		touched = 'yes';
		if (next === summoned) return;
		summoned = next;
		said = describeSummon(next, name);
		name = '';
	}
	function place(home: boolean) {
		x = home ? art.socket[0] : art.off[0];
		y = home ? art.socket[1] : art.off[1];
		summon(home);
	}
	function letGo() {
		if (!held) return;
		held = false;
		if (!moved) place(!summoned);
		else place(inSocket([x, y], art.socket));
	}

	<figure class="anatomy summon">
		<div
			class="scene"
			data-touched={touched}
			data-held={held ? 'yes' : 'no'}
			onInput={(event) => {
				if (event.target instanceof HTMLInputElement) name = event.target.value;
			}}
		>
			<svg viewBox={'0 ' + art.top + ' ' + art.width + ' ' + art.height} role="group" aria-label="A summoning circle on the grass, its crystal, and the familiar it calls">
				<g aria-hidden="true">
					<path class="pencil" d={art.circle.pencil} />
					<path class="ground-hatch" d={art.ground.hatch} />
					<path class="ink" d={art.ground.ink} />
					<path class="ink" d={art.circle.ink} />
					<path class="stone" d={art.circle.plinth} />
					<path class="hatch" d={art.circle.plinthHatch} />
					<path class="ink" d={art.circle.plinthInk} />
					<path class="pencil-ink hint" d={art.hint} />
				</g>
				@if (summoned) {
					<g class="called" aria-hidden="true">
						<g class="familiar">
							<path class="shadow" d={art.familiar.shadow} />
							<path class="slime" d={art.familiar.paper} />
							<path class="wash" d={art.familiar.wash} />
							<path class="hatch" d={art.familiar.hatch} />
							<path class="ink on-wash" d={art.familiar.ink} />
							<path class="ink on-wash" d={art.familiar.glint} />
						</g>
						<g class="sign">
							<path class="wood" d={art.sign.wood} />
							<path class="hatch" d={art.sign.hatch} />
							<path class="ink" d={art.sign.ink} />
						</g>
					</g>
				} @else {
					<path class="ink puff" aria-hidden="true" d={art.puff.ink} />
				}
				<g
					class="crystal"
					style={'transform: translate(' + x + 'px, ' + y + 'px)'}
					tabindex="0"
					role="switch"
					aria-checked={summoned ? 'true' : 'false'}
					aria-label="The crystal. Drag it into or out of the circle's socket, or press Enter"
					onPointerDown={(event) => {
						capture(event);
						const box = event.currentTarget instanceof SVGGraphicsElement ? event.currentTarget.ownerSVGElement?.getBoundingClientRect() : undefined;
						scale = box && box.width > 0 ? art.width / box.width : 1;
						held = true;
						moved = false;
						fromX = event.clientX;
						fromY = event.clientY;
						startX = x;
						startY = y;
					}}
					onPointerMove={(event) => {
						if (!held) return;
						const dx = (event.clientX - fromX) * scale;
						const dy = (event.clientY - fromY) * scale;
						if (Math.hypot(dx, dy) > 2) moved = true;
						if (!moved) return;
						x = Math.max(12, Math.min(art.width - 12, startX + dx));
						y = Math.max(art.top + 26, Math.min(art.top + art.height - 4, startY + dy));
						summon(inSocket([x, y], art.socket));
					}}
					onPointerUp={letGo}
					onPointerCancel={letGo}
					onTouchMove={(event) => event.preventDefault()}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Escape') return;
						event.preventDefault();
						place(event.key === 'Escape' ? true : !summoned);
					}}
				>
					<path class="hit" d={art.crystal.hit} />
					<path class="shadow" d={art.crystal.shadow} />
					<path class="gem" d={art.crystal.paper} />
					<path class="gem-wash" d={art.crystal.wash} />
					<path class="hatch on-gem" d={art.crystal.hatch} />
					<path class="ink on-gem" d={art.crystal.ink} />
				</g>
			</svg>
			@if (summoned) {
				<input
					class="name"
					style={'left:' + art.plank.x * 100 + '%;top:' + art.plank.y * 100 + '%;width:' + art.plank.w * 100 + '%;height:' + art.plank.h * 100 + '%'}
					type="text"
					placeholder="name it"
					aria-label="The familiar's name"
					maxlength="12"
					autocomplete="off"
					spellcheck={false}
				/>
			}
		</div>
		<figcaption class="sr">
			An ink drawing of a chalk summoning circle on the grass with a pink crystal standing in a stone socket at its front. While the crystal is in the socket, a round slime familiar sits in the
			circle with a wooden sign beside it where you can write its name. Type a name, then drag the crystal out of the socket, or focus it and press Enter: the familiar and its sign vanish in a puff,
			name and all. Put the crystal back: a new familiar is summoned with a blank sign.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.summon {
				margin: var(--space-m) 0;
			}

			.scene {
				position: relative;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;
			}

			.scene svg {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.ink {
				fill: var(--ink);
			}

			.hatch,
			.ground-hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.4;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.ground-hatch {
				opacity: 0.3;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.4;
				opacity: 0.7;
			}

			.pencil-ink {
				fill: var(--pencil);
			}

			.scene:not([data-touched='rest']) .hint {
				opacity: 0;
			}

			.stone {
				fill: color-mix(in oklch, var(--ink) 14%, var(--paper));

				html.dark & {
					fill: var(--slab);
				}
			}

			.slime {
				fill: var(--figure-sheet);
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

			.wood {
				fill: var(--wood);
			}

			.gem {
				fill: var(--figure-sheet);
			}

			.gem-wash {
				fill: color-mix(in srgb, var(--pink) 70%, var(--cream));
			}

			html.dark :is(.on-wash, .on-gem) {
				fill: var(--on-accent);
			}

			html.dark .hatch.on-gem {
				fill: none;
				stroke: var(--on-accent);
			}

			html.dark .familiar .hatch {
				stroke: var(--on-accent);
			}

			.shadow {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.4;
				stroke-linecap: round;
				opacity: 0.55;

				html.dark & {
					opacity: 1;
				}
			}

			.hit {
				fill: transparent;
			}

			.crystal {
				cursor: grab;
				outline: none;
				touch-action: none;
				transition: transform 260ms cubic-bezier(0.3, 1.3, 0.5, 1);
			}

			.scene[data-held='yes'] .crystal {
				cursor: grabbing;
				transition: none;
			}

			.crystal:focus-visible .gem {
				stroke: var(--ink);
				stroke-dasharray: 2 2;
				stroke-width: 0.8;
			}

			.familiar,
			.sign {
				transform-box: fill-box;
				transform-origin: 50% 100%;
			}

			.scene:not([data-touched='rest']) .familiar {
				animation: rise 560ms cubic-bezier(0.25, 1.4, 0.5, 1) both;
			}

			.scene:not([data-touched='rest']) .sign {
				animation: rise 420ms 180ms cubic-bezier(0.25, 1.3, 0.5, 1) both;
			}

			.scene:not([data-touched='rest']) .name {
				animation: show 200ms 420ms both;
			}

			.puff {
				transform-box: fill-box;
				transform-origin: 50% 60%;
				animation: puff 700ms ease-out forwards;
			}

			@keyframes rise {
				from {
					transform: scale(0.2, 0);
					clip-path: inset(100% 0 0 0);
				}
				to {
					transform: none;
					clip-path: inset(0);
				}
			}

			@keyframes show {
				from {
					opacity: 0;
				}
			}

			@keyframes puff {
				0% {
					opacity: 1;
					transform: scale(0.6);
				}
				60% {
					opacity: 0.9;
				}
				100% {
					opacity: 0;
					transform: scale(1.25);
				}
			}

			.name {
				position: absolute;
				box-sizing: border-box;
				margin: 0;
				padding: 0 0.5em;
				border: none;
				border-bottom: 1.5px dashed color-mix(in oklch, var(--ink) 55%, transparent);
				background: transparent;
				color: var(--ink);
				font: 700 clamp(13px, 2.9cqw, 19px) 'Shantell Sans', system-ui, sans-serif;
				text-align: center;
				outline: none;
				user-select: text;
				-webkit-user-select: text;
			}

			.name::placeholder {
				color: color-mix(in oklch, var(--ink) 50%, transparent);
				font-weight: 400;
			}

			.name:focus-visible {
				border-bottom-style: solid;
			}

			@media (prefers-reduced-motion: reduce) {
				.scene * {
					animation: none !important;
					transition: none !important;
				}

				.puff {
					display: none;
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
