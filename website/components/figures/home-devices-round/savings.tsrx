import { state } from '@markless/core';
import Stage from './stage.tsrx';
import INK from './savings.ink.svg?url';
import { capture } from '../ink/pointer.ts';
import { location } from './play.ts';

function Play({ target }: { target:string }) @{
	let round = state(0);
	let coin = state<{x:number;y:number} | 'ready'>('ready');
	<button
		class="toy"
		type="button"
		style={'position:absolute;inset:0;visibility:var(--' + target + ')'}
		aria-label="Drag or tap to deposit a coin"
		data-round={round}
		data-beat={round % 2}
		data-hand={coin==='ready'?'free':'held'}
		onPointerDown={(event) => {
			capture(event);
			coin={x:62,y:74};
		}}
		onPointerMove={(event) => {
			if(coin!=='ready') coin=location(event);
		}}
		onPointerCancel={() => coin='ready'}
		onPointerUp={() => {
			coin='ready';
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
			<g class="pig">
				<use href={INK+'#pig'} />
				<text x="227" y="105">{'$'+round}</text>
			</g>
			<g transform={coin==='ready'?'translate(0 0)':'translate('+(coin.x-62)+' '+(coin.y-74)+')'}>
				<g class="coin">
					<use href={INK+'#coin'} />
					<text x="62" y="82">1</text>
				</g>
			</g>
		</svg>
		<span aria-live="polite">{round === 0 ? '' : 'Saved $' + round + '.'}</span>
		<style>
			button { width:100%;height:100%;border:0;background:none;padding:0;cursor:pointer;touch-action:none;overflow:hidden; }
			button:focus-visible { outline:2px dashed var(--on-accent);outline-offset:-3px; }
			svg { width:100%;height:100%;display:block;pointer-events:none; }
			span { position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden; }
			button {cursor:grab}
			text { font:750 24px 'Shantell Sans',cursive; text-anchor:middle; fill:var(--ink); }
			.pig {transform-origin:225px 149px;}
			.coin {transform-origin:62px 74px;}
			button[data-hand="held"] .coin {animation:none}
			@media (prefers-reduced-motion:no-preference) {
				[data-beat="1"] .coin { animation:drop 820ms both; }
				[data-beat="0"]:not([data-round="0"]) .coin { animation:dropAgain 820ms both; }
				@keyframes drop { from {translate:0} 36% {translate:163px -49px;scale:.68} 52% {translate:163px -16px;scale:.6 .08;opacity:1} 53% {opacity:0;translate:163px -16px} 70% {opacity:0;translate:0;scale:.4} to {opacity:1;scale:1} }
				@keyframes dropAgain { from {translate:0} 36% {translate:163px -49px;scale:.68} 52% {translate:163px -16px;scale:.6 .08;opacity:1} 53% {opacity:0;translate:163px -16px} 70% {opacity:0;translate:0;scale:.4} to {opacity:1;scale:1} }
				[data-beat="1"] .pig { animation:bounce 390ms 405ms; }
				[data-beat="0"]:not([data-round="0"]) .pig { animation:bounceAgain 390ms 405ms; }
				@keyframes bounce { 30% {scale:1.06 .89} 60% {scale:.95 1.08} }
				@keyframes bounceAgain { 30% {scale:1.06 .89} 60% {scale:.95 1.08} }
			}
		</style>
	</button>
}

export default function Savings() @{
	<Stage app="savings" first="mac">
		<Play target="browser" />
		<Play target="phone" />
		<Play target="mac" />
	</Stage>
}
