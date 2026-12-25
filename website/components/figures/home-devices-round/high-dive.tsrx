import { computed, state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { aim, begin, call, finish, flight, launch, opening, pull, type Game } from './dive.ts';
import { location } from './play.ts';
import Stage from './stage.tsrx';
import INK from './high-dive.ink.svg?url';

function Play({ target }: { target: string }) @{
	let game = state<Game>(opening);
	const path = computed(() => flight(game));
	const announcement = computed(() => call(game));

	<button
		class="toy"
		type="button"
		style={'position:absolute;inset:0;visibility:var(--' + target + ')'}
		aria-label="Land the duck in the ring. Pull down to aim farther, or tap the pond. Arrow keys aim, Enter dives and Escape resets."
		data-round={game.shots}
		data-phase={game.phase}
		data-landing={game.phase === 'flight' ? game.shots - 1 : game.shots}
		onPointerDown={(event) => {
			if (!event.isPrimary || game.phase === 'flight') return;
			capture(event);
			game = begin(game, location(event));
		}}
		onPointerMove={(event) => {
			if (event.isPrimary && game.phase === 'pull') game = pull(game, location(event));
		}}
		onPointerUp={(event) => {
			if (event.isPrimary && game.phase === 'pull') game = launch(pull(game, location(event)));
		}}
		onPointerCancel={() => {
			if (game.phase === 'pull') game = aim(game, 0);
		}}
		onClick={(event) => {
			if (!event.detail) game = launch(game);
		}}
		onKeyDown={(event) => {
			if (event.key === 'Escape') game = opening;
			if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
			event.preventDefault();
			game = aim(game, event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 5 : -5);
		}}
	>
		<svg viewBox="0 0 360 180" aria-hidden="true" style={path}>
			<use href={INK + '#pond'} />
			<use class="float" href={INK + '#ring'} />
			<use href={INK + '#tally'} />
			<text class="label" x="275" y="31">Hits</text>
			<text x="322" y="32">{game.score}</text>
			<text class="result" x="234" y="72">{game.result}</text>

			<use class="board" href={INK + '#board'} />
			<g class="perch">
				<g class="jump" onAnimationEnd={(event) => {
					if (event.currentTarget === event.target) game = finish(game);
				}}>
					<g class="arc">
						<g class="spin">
							<g transform="translate(109 91) scale(.83) translate(-109 -91)">
								<use href={INK + '#duck'} />
							</g>
						</g>
					</g>
				</g>
			</g>

			<use class="float" href={INK + '#rim'} />
			<g class="hit"><use class="spray" href={INK + '#splash'} /></g>
			<g class="guide">
				<use class="aim" href={INK + '#aim'} />
				@for (const step of [1, 2, 3, 4, 5, 6]; key step) {
					<use class="dot" href={INK + '#point'} style={'--t:' + step / 7} />
				}
			</g>
		</svg>
		<span aria-live="polite">{announcement}</span>
		<style>
			button {
				width:100%;
				height:100%;
				border:0;
				background:none;
				padding:0;
				cursor:grab;
				touch-action:none;
				-webkit-touch-callout:none;
				overflow:hidden;
			}
			button:focus-visible { outline:2px dashed var(--on-accent); outline-offset:-3px; }
			button:active { cursor:grabbing; }
			svg { width:100%; height:100%; display:block; pointer-events:none; }
			span { position:absolute; clip-path:inset(50%); width:1px; height:1px; overflow:hidden; }
			text { font:750 20px 'Shantell Sans',cursive; fill:var(--ink); text-anchor:middle; }
			.label { font-size:17px; }
			.float { translate:var(--ring) 0; }
			.board, .perch { transform-origin:29px 95px; }
			:is([data-phase="pull"],[data-phase="aim"]) :is(.board,.perch) { rotate:var(--board); }
			.spin { transform-origin:109px 68px; }
			.hit { translate:var(--hit) 0; }
			.spray { opacity:0; transform-origin:235px 151px; }
			.guide, .result { opacity:0; }
			[data-phase="landed"] .result,
			:is([data-phase="pull"],[data-phase="aim"]) .guide { opacity:1; }
			.aim { translate:var(--goal) 0; }
			.dot {
				translate:calc(109px + var(--distance)*var(--t)) calc(68px + 61px*var(--t)*var(--t) - var(--rise)*var(--t)*(1 - var(--t)));
				opacity:.62;
			}
			@media (prefers-reduced-motion:reduce) {
				[data-phase="flight"] .jump { animation:instant 1ms; }
				@keyframes instant { to { opacity:.99; } }
			}
			@media (prefers-reduced-motion:no-preference) {
				.float { transition:translate 410ms 400ms ease-in-out; }
				[data-phase="flight"] {
					.board { animation:spring 380ms ease-out; }
					.perch { animation:recoil 65ms ease-in; }
					.jump { animation:jump var(--time) 65ms linear forwards; }
					.arc { animation:arc var(--time) 65ms var(--arc) forwards; }
					.spin { animation:tuck var(--time) 65ms ease-in-out forwards; }
				}
				[data-phase="landed"] {
					.jump { animation:surface 740ms both; }
					.spray { animation:splash 460ms both; }
					.result { animation:cheer 320ms both; }
				}
				@keyframes recoil { from { rotate:var(--board); } to { rotate:0deg; } }
				@keyframes spring {
					from { rotate:var(--board); }
					27% { rotate:-10deg; }
					60% { rotate:5deg; }
				}
				@keyframes jump { from { translate:0; } to { translate:var(--distance) 0; } }
				@keyframes arc { from { translate:0; } to { translate:0 61px; } }
				@keyframes tuck {
					from { rotate:0deg; }
					45% { scale:.82; }
					to { rotate:var(--turn); }
				}
				@keyframes splash {
					from { opacity:0; scale:.1; }
					32% { opacity:1; scale:1; }
					to { opacity:0; scale:.78; translate:0 14px; }
				}
				@keyframes surface {
					from { translate:var(--distance) 61px; }
					13% { translate:var(--distance) 72px; }
					34% { translate:var(--distance) 57px; }
					51% { translate:var(--distance) 62px; opacity:1; }
					65% { translate:var(--distance) 62px; opacity:0; }
					66% { translate:0 -16px; opacity:0; }
					to { translate:0; opacity:1; }
				}
				@keyframes cheer { from { translate:0 9px; opacity:0; } }
			}
		</style>
	</button>
}

export default function HighDive() @{
	<Stage app="high-dive" first="browser">
		<Play target="browser" />
		<Play target="phone" />
		<Play target="mac" />
	</Stage>
}
