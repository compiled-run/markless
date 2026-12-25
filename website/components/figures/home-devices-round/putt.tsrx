import { state } from '@markless/core';
import Stage from './stage.tsrx';
import INK from './putt.ink.svg?url';
import { capture } from '../ink/pointer.ts';
import { putt } from './play.ts';

function Play({ target }: { target:string }) @{
	let round = state(0);
	let start = state(0);
	let shot = state(putt(0));
	<button
		class="toy"
		type="button"
		style={'position:absolute;inset:0;visibility:var(--' + target + ')'}
		aria-label="Hold for power. Release in the yellow zone to sink the ball."
		data-round={round}
		data-beat={round % 2}
		data-shot={round===0?'ready':shot.outcome}
		data-held={start > 0 ? 'yes' : 'no'}
		onPointerDown={(event) => { capture(event); start=event.timeStamp; }}
		onPointerCancel={() => start=0}
		onClick={(event) => {
			shot=putt(start ? event.timeStamp-start : 800);
			start=0;
			round+=1;
		}}
		onKeyDown={(event) => {
			if (event.key === ' ' && !event.repeat) start=event.timeStamp;
			if (event.key === 'Escape') {
				start=0;
				round=0;
			}
		}}
		onBlur={() => start=0}
	>
		<svg viewBox="0 0 360 180" aria-hidden="true">
			<use href={INK+'#green'} />
			<use class="club" href={INK+'#club'} />
			<g style={'--x:'+shot.distance+'px'}>
				<use class="ball" href={INK+'#ball'} />
			</g>
			<circle class="power" cx="53" cy="167" r="6" fill="var(--ink)" />
			<text x="165" y="45">{round===0?'':shot.outcome==='in'?'In!':shot.outcome==='short'?'Too short':'Too far'}</text>
		</svg>
		<span aria-live="polite">{round === 0 ? '' : 'Shot ' + round + ': ' + shot.outcome}</span>
		<style>
			button { width:100%;height:100%;border:0;background:none;padding:0;cursor:pointer;touch-action:none;overflow:hidden; }
			button:focus-visible { outline:2px dashed var(--on-accent);outline-offset:-3px; }
			svg { width:100%;height:100%;display:block;pointer-events:none; }
			span { position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden; }
			.club { transform-origin:24px 18px; }
			text { font:700 20px 'Shantell Sans',cursive; text-anchor:middle; fill:var(--ink); }
			button:not([data-round="0"]) .ball { translate:var(--x) 0; }
			[data-shot="in"] .ball { scale:.3; transform-origin:77px 122px; }
			button[data-held="yes"] text { visibility:hidden; }
			button[data-held="yes"][data-shot] .ball { translate:0;scale:1;animation:none; }
			[data-held="yes"] .power { translate:250px 0;transition:translate 1300ms linear; }
			@media(prefers-reduced-motion:no-preference){
				button[data-held="yes"][data-shot] .club { animation:none;rotate:30deg;transition:rotate 1300ms linear; }
			}
			@media (prefers-reduced-motion:no-preference) {
				[data-beat="1"] .ball { animation:roll 780ms ease-out both; }
				[data-beat="0"]:not([data-round="0"]) .ball { animation:rollAgain 780ms ease-out both; }
				@keyframes roll { 0%,8% { translate:0;scale:1 } 88% {translate:var(--x) 0;scale:1} }
				@keyframes rollAgain { 0%,8% { translate:0;scale:1 } 88% {translate:var(--x) 0;scale:1} }
				[data-beat="1"] .club { animation:swing 290ms ease-out; }
				[data-beat="0"]:not([data-round="0"]) .club { animation:swingAgain 290ms ease-out; }
				@keyframes swing { 0% { rotate:14deg } 28% {rotate:-12deg} }
				@keyframes swingAgain { 0% { rotate:14deg } 28% {rotate:-12deg} }
			}
		</style>
	</button>
}

export default function Putt() @{
	<Stage app="putt" first="browser">
		<Play target="browser" />
		<Play target="phone" />
		<Play target="mac" />
	</Stage>
}
