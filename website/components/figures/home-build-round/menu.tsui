import { state } from '@markless/core';
import '../home-round/palette.css';

import { art } from './menu.art.ts';
import INK from './menu.ink.svg?url';

export default function Menu() @{
	let order = state(0);

	<figure class="anatomy cafe-ink" data-build-figure="menu" data-order={order}
		onKeyDown={(event) => {
			if (event.key === 'Escape') order = 0;
		}}
	>
		<svg viewBox="0 0 680 367" aria-hidden="true">
			@for (const piece of art; key piece.name) {
				<g class={piece.name}>
					<g transform="scale(2)">
						@for (const layer of piece.layers; key layer.id) {
							<use href={INK + layer.path} fill={layer.fill} stroke={layer.stroke} />
						}
					</g>
				</g>
			}
			<g transform="rotate(-3 198 117)">
				<text x="201" y="89">Beanshop</text>
				<text x="258" y="163">$4</text>
				<text x="258" y="253">$3</text>
			</g>
			<g transform="rotate(3 520 187)">
				<text class="letter" x="509" y="92">CHECK</text>
				<text x="466" y="265">Total</text>
				<text class="written" x="481" y="151">{order === 4 ? 'Croissant' : order === 3 ? 'Roll' : ''}</text>
				<text class="written" x="579" y="151">{order ? '$' + order : ''}</text>
				<text class="letter" x="584" y="266">{order ? '$' + order : ''}</text>
			</g>
		</svg>
		<button class="pastry" type="button" aria-label="Order the croissant" aria-pressed={order === 4} onClick={() => order = order === 4 ? 0 : 4} />
		<button class="bun" type="button" aria-label="Order the cinnamon roll" aria-pressed={order === 3} onClick={() => order = order === 3 ? 0 : 3} />
		<figcaption aria-live="polite">{order === 4 ? 'The croissant put four dollars on the check.' : order === 3 ? 'The cinnamon roll put three dollars on the check.' : 'The check is empty.'}</figcaption>

		<style>
			figure {
				position: relative;
				margin: var(--space-m) 0;
				user-select: none;
				-webkit-user-select: none;
			}
			svg {
				display: block;
				width: 100%;
				stroke-width: .32;
				stroke-linecap: round;
				pointer-events: none;
			}
			text {
				font: 750 21px 'Shantell Sans', system-ui, sans-serif;
				text-anchor: middle;
				fill: var(--ink);
			}
			.letter { fill: var(--on-accent); }
			button {
				position: absolute;
				border: none;
				padding: 0;
				background: none;
				cursor: pointer;
				touch-action: none;
				-webkit-tap-highlight-color: transparent;
			}
			button:focus-visible { outline: 2px dashed var(--ink); }
			figcaption {
				position: absolute;
				width: 1px;
				height: 1px;
				clip-path: inset(50%);
				overflow: hidden;
			}
			figure { --crust: color-mix(in srgb, var(--marker) 26%, var(--cream)); }
			button { left: 12.5%; width: 37%; height: 25%; }
			.pastry { top: 30%; }
			.bun { top: 57%; }
			.croissant, .roll, .sum { opacity: 0; }
			[data-order="4"] .croissant, [data-order="3"] .roll, [data-order="4"] .sum, [data-order="3"] .sum { opacity: 1; }
			@media (prefers-reduced-motion: no-preference) {
				.croissant, .roll { transition: opacity 130ms; }
				.sum { transition: opacity 220ms; }
			}
		</style>
	</figure>
}
