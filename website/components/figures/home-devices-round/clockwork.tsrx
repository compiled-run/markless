import { state } from '@markless/core';
import Stage from './stage.tsrx';
import INK from './clockwork.ink.svg?url';
import { capture } from '../ink/pointer.ts';
import { location } from './play.ts';

function Play({ target }: { target:string }) @{
	let round = state(0);
	let start = state<number|'free'>('free');
	let pull = state(0);
	<button
		class="toy"
		type="button"
		style={'position:absolute;inset:0;visibility:var(--' + target + ')'}
		aria-label="Drag the car left, then release it."
		data-round={round}
		data-beat={round % 2}
		data-pull={start==='free'?'free':'held'}
		onPointerDown={(event) => {
			capture(event);
			start=location(event).x;
			pull=5;
		}}
		onPointerMove={(event) => {
			if(start!=='free') pull=Math.max(0,Math.min(74,start-location(event).x));
		}}
		onPointerCancel={() => {start='free';pull=0;}}
		onPointerUp={() => {
			start='free';
			round+=1;
		}}
		onClick={(event) => {
			if (!event.detail) round+=1;
		}}
		onKeyDown={(event) => {
			if (event.key === 'Escape') round = 0;
		}}
	>
		<svg viewBox="0 0 360 180" aria-hidden="true">
			<use href={INK+'#road'} />
			<g class="car" style={'--from:'+(-pull)+'px'}>
				<use href={INK+'#body'} />
				<text x="161" y="124">7</text>
				<use class="tire" href={INK+'#wheel'} />
				<g transform="translate(95 0)"><use class="tire" href={INK+'#wheel'} /></g>
			</g>
		</svg>
		<span aria-live="polite">{round === 0 ? '' : 'The car crossed the finish line. Lap ' + round + '.'}</span>
		<style>
			button { width:100%;height:100%;border:0;background:none;padding:0;cursor:pointer;touch-action:none;overflow:hidden; }
			button:focus-visible { outline:2px dashed var(--on-accent);outline-offset:-3px; }
			svg { width:100%;height:100%;display:block;pointer-events:none; }
			span { position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden; }
			button {cursor:grab}
			text { font:800 22px 'Shantell Sans',cursive;text-anchor:middle;fill:var(--ink); }
			.tire { transform-origin:114px 126px; }
			button[data-pull="held"] .car { translate:var(--from) 0;animation:none; }
			@media(prefers-reduced-motion:reduce){[data-beat="1"] .car{ translate:70px 0; }}
			@media (prefers-reduced-motion:no-preference) {
				[data-beat="1"] .car { animation:run 1600ms both; }
				[data-beat="0"]:not([data-round="0"]) .car { animation:runAgain 1600ms both; }
				@keyframes run { from {translate:var(--from) 0} 41% {translate:305px 0;opacity:1} 42% {opacity:0;translate:305px 0} 44% {opacity:0;translate:-267px 0} 45% {opacity:1;translate:-267px 0} 87% { translate:3px 0} to {translate:0} }
				@keyframes runAgain { from {translate:var(--from) 0} 41% {translate:305px 0;opacity:1} 42% {opacity:0;translate:305px 0} 44% {opacity:0;translate:-267px 0} 45% {opacity:1;translate:-267px 0} 87% { translate:3px 0} to {translate:0} }
				[data-beat="1"] .tire { animation:wheel 1450ms linear; }
				[data-beat="0"]:not([data-round="0"]) .tire { animation:wheelAgain 1450ms linear; }
				@keyframes wheel { to {rotate:1650deg} }
				@keyframes wheelAgain { to {rotate:1650deg} }
			}
		</style>
	</button>
}

export default function Clockwork() @{
	<Stage app="clockwork" first="phone">
		<Play target="browser" />
		<Play target="phone" />
		<Play target="mac" />
	</Stage>
}
