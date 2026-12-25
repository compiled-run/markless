import { state } from '@markless/core';
import Stage from './stage.tsrx';
import INK from './order-up.ink.svg?url';

function Play({ target }: { target:string }) @{
	let round = state(0);

	<button
		class="toy"
		type="button"
		style={'position:absolute;inset:0;visibility:var(--' + target + ')'}
		aria-label="Ring for pancakes"
		data-round={round}
		data-beat={round % 2}

		onClick={() => round += 1}
		onKeyDown={(event) => {
			if (event.key === 'Escape') round = 0;
		}}
	>
		<svg viewBox="0 0 360 180" aria-hidden="true">
			<use href={INK+'#base'} />
			<use class="cap" href={INK+'#cap'} />
			<use class="bell" href={INK+'#shell'} />
			<use class="food" href={INK+'#plate'} />
		</svg>
		<span aria-live="polite">{round === 0 ? '' : 'Pancake order ' + round + ' is ready.'}</span>
		<style>
			button { width:100%;height:100%;border:0;background:none;padding:0;cursor:pointer;touch-action:none;overflow:hidden; }
			button:focus-visible { outline:2px dashed var(--on-accent);outline-offset:-3px; }
			svg { width:100%;height:100%;display:block;pointer-events:none; }
			span { position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden; }
			.bell { transform-origin:110px 119px; }
			[data-round="0"] .food { visibility:hidden; }
			[data-beat="1"] .food { rotate:-3deg; }
			.food { transform-origin:260px 134px; }
			.cap { translate:0 0; }
			button:active .cap { translate:0 10px; }
			@media (prefers-reduced-motion:no-preference) {
				[data-beat="1"] .food { animation:serve 490ms ease-out; }
				[data-beat="0"]:not([data-round="0"]) .food { animation:serveAgain 490ms ease-out; }
				@keyframes serve { from { transform:translateX(180px) } 67% { transform:translateX(-16px) rotate(-4deg) } 85% { transform:translateX(6px) } }
				@keyframes serveAgain { from { transform:translateX(180px) } 67% { transform:translateX(-16px) rotate(-4deg) } 85% { transform:translateX(6px) } }
				[data-beat="1"] .bell { animation:ding 365ms; }
				[data-beat="0"]:not([data-round="0"]) .bell { animation:dingAgain 365ms; }
				@keyframes ding { 12%,48% { rotate:-6deg } 30%,60% { rotate:6deg } 75% {rotate:-2deg} }
				@keyframes dingAgain { 12%,48% { rotate:-6deg } 30%,60% { rotate:6deg } 75% {rotate:-2deg} }
			}
		</style>
	</button>
}

export default function OrderUp() @{
	<Stage app="order-up" first="mac">
		<Play target="browser" />
		<Play target="phone" />
		<Play target="mac" />
	</Stage>
}
