// A game store: the front page shelf is the same for every player; the library is made per visit until a prerender sticker makes it nobody's.
import { computed, state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { AT_LIBRARY, HOME, NAME, PLAYERS, STUCK, TITLE, UNSTUCK, gamesOn, said, type Player } from './model.ts';

const INK = '/examples/ink/deploying-ready-store-';

export default function GameStore() @{
	let visitor = state<Player>('ana');
	let leaving = state<Player | ''>('');
	let arrived = state(true);
	let shelf = state<Player>('ana');
	let stuck = state(false);
	let visits = state(0);
	let held = state(false);
	let dx = state(0);
	let dy = state(0);
	let fromX = state(0);
	let fromY = state(0);
	let unit = state(1);
	let line = state('');
	const games = computed(() => gamesOn(shelf, stuck));
	const react = computed(() => (!arrived || visits === 0 ? 'none' : stuck ? 'shock' : 'cheer'));

	const visit = (who: Player) => {
		if (!arrived) return;
		if (who === visitor) {
			visits += 1;
			if (!stuck) shelf = who;
			line = said(who, stuck);
			return;
		}
		leaving = visitor;
		visitor = who;
		arrived = false;
	};
	const arrive = () => {
		leaving = '';
		arrived = true;
		visits += 1;
		if (!stuck) shelf = visitor;
		line = said(visitor, stuck);
	};
	const stick = (on: boolean) => {
		if (on === stuck) return;
		stuck = on;
		if (!on) shelf = visitor;
		if (arrived) visits += 1;
		line = on ? STUCK : UNSTUCK;
	};

	<figure class="deploy-store" data-visit={visits % 2 === 0 ? 'even' : 'odd'} data-react={react} data-sticker={stuck ? 'library' : 'sheet'} data-walking={arrived ? 'false' : 'true'} style={`--n: ${games.length}`}>
		<div class="frame">
			<img class="layer" src={INK + 'scene.svg'} alt="" />
			<p class="sign store">/store</p>
			<p class="sign library">/library</p>
			<p class="card">{'Player: ' + (stuck ? 'nobody' : NAME[shelf])}</p>
			<p class="printed">prerender</p>

			<div class="shelf" data-count={games.length} data-visit={visits % 2 === 0 ? 'even' : 'odd'}>
				@for (const game of games; key game) {
					<img class="game" style={`--i: ${games.indexOf(game)}`} src={INK + 'game-' + game + '.svg'} alt={TITLE[game]} />
				}
			</div>
			@if (stuck) {
				<img class="layer cobweb" src={INK + 'cobweb.svg'} alt="" />
			}

			<div class="crowd">
				@for (const who of PLAYERS; key who) {
					<button
						class="player"
						data-who={who}
						data-walking={who === leaving || (who === visitor && !arrived) ? 'true' : 'false'}
						data-pose={who === visitor && arrived ? (react === 'none' ? 'here' : react) : 'none'}
						style={`--x: ${who === visitor ? AT_LIBRARY : HOME[who]}`}
						aria-label={`${NAME[who]} opens the library`}
						onClick={() => visit(who)}
					>
						<img class="pose stand" src={INK + who + '-stand.svg'} alt="" />
						<img class="pose cheer" src={INK + who + '-cheer.svg'} alt="" />
						<img class="pose shock" src={INK + who + '-shock.svg'} alt="" />
						<img class="pad" src={INK + 'pad.svg'} alt="" />
					</button>
				}
			</div>
			@if (!arrived) {
				<span class="pace" onAnimationEnd={arrive} />
			}

			<div
				class="sticker"
				role="button"
				tabindex="0"
				aria-pressed={stuck ? 'true' : 'false'}
				aria-label="prerender sticker: put it on the library shelf"
				data-on={stuck ? 'library' : 'sheet'}
				data-held={held ? 'true' : 'false'}
				style={`--dx: ${dx}; --dy: ${dy}`}
				onPointerDown={(event) => {
					capture(event);
					held = true;
					unit = 144 / event.currentTarget.getBoundingClientRect().width;
					fromX = event.clientX;
					fromY = event.clientY;
				}}
				onPointerMove={(event) => {
					if (!held) return;
					dx = (event.clientX - fromX) * unit;
					dy = (event.clientY - fromY) * unit;
				}}
				onPointerUp={() => {
					if (!held) return;
					held = false;
					const tapped = Math.abs(dx) < 4 && Math.abs(dy) < 4;
					const x = (stuck ? 580 : 360) + dx;
					const y = (stuck ? 221 : 155) + dy;
					dx = 0;
					dy = 0;
					stick(tapped ? !stuck : x > 440 && y > 120 && y < 300);
				}}
				onPointerCancel={() => {
					held = false;
					dx = 0;
					dy = 0;
				}}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					stick(!stuck);
				}}
			>
				<img src={INK + 'sticker.svg'} alt="" />
				<span>prerender</span>
			</div>
		</div>
		<p class="said" aria-live="polite">{line}</p>

		<style>
			.deploy-store {
				width: 100%;
				margin: 1.5rem 0;
				container-type: inline-size;
			}

			.deploy-store .frame {
				position: relative;
				aspect-ratio: 720 / 460;
				user-select: none;
				-webkit-user-select: none;
			}

			.deploy-store .layer {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				pointer-events: none;
			}

			.deploy-store p {
				position: absolute;
				margin: 0;
				line-height: 1;
				color: #2d2a24;
				white-space: nowrap;
				translate: -50% -50%;
				pointer-events: none;
			}

			.deploy-store .sign {
				top: calc(50 / 460 * 100%);
				font-family: var(--font-mono, ui-monospace, monospace);
				font-size: max(11px, 2.8cqw);
				font-weight: 700;
			}

			.deploy-store .sign.store {
				left: calc(150 / 720 * 100%);
			}

			.deploy-store .sign.library {
				left: calc(580 / 720 * 100%);
			}

			.deploy-store .card {
				top: calc(95 / 460 * 100%);
				left: calc(580 / 720 * 100%);
				font-size: max(9px, 2cqw);
			}

			.deploy-store .printed,
			.deploy-store .sticker span {
				font-family: var(--font-mono, ui-monospace, monospace);
				font-size: max(9px, 2cqw);
				font-weight: 700;
				color: oklch(0.27 0.01 80);
			}

			.deploy-store .printed {
				top: calc(221 / 460 * 100%);
				left: calc(146 / 720 * 100%);
			}

			.deploy-store .shelf {
				position: absolute;
				inset: 0;
				pointer-events: none;
			}

			.deploy-store .game {
				position: absolute;
				top: calc(116 / 460 * 100%);
				left: calc((442 + var(--i) * 66) / 720 * 100%);
				width: calc(68 / 720 * 100%);
				height: calc(94 / 460 * 100%);
			}


			.deploy-store .crowd {
				position: absolute;
				inset: 0;
				pointer-events: none;
			}

			.deploy-store .player {
				position: absolute;
				pointer-events: auto;
				left: calc(var(--x) / 720 * 100%);
				top: calc(258 / 460 * 100%);
				width: calc(112.5 / 720 * 100%);
				height: calc(197.5 / 460 * 100%);
				padding: 0;
				border: 0;
				background: none;
				cursor: pointer;
				z-index: 1;
			}

			.deploy-store .player[data-walking='true'] {
				z-index: 2;
			}

			.deploy-store .player:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
				border-radius: 8px;
			}

			.deploy-store .pose {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				pointer-events: none;
			}

			.deploy-store .pose.cheer,
			.deploy-store .pose.shock,
			.deploy-store .player[data-pose='shock'] .pose.stand {
				opacity: 0;
			}

			.deploy-store .player[data-pose='shock'] .pose.shock {
				opacity: 1;
			}

			.deploy-store .pad {
				position: absolute;
				left: calc(23 / 90 * 100%);
				top: calc(90 / 158 * 100%);
				width: calc(44 / 90 * 100%);
				height: calc(28 / 158 * 100%);
				pointer-events: none;
			}

			.deploy-store .player[data-pose='shock'] .pad {
				left: calc(62 / 90 * 100%);
				top: calc(132 / 158 * 100%);
				rotate: 172deg;
			}

			.deploy-store .sticker {
				position: absolute;
				left: calc(288 / 720 * 100%);
				top: calc(137 / 460 * 100%);
				width: calc(144 / 720 * 100%);
				height: calc(36 / 460 * 100%);
				translate: calc(var(--dx) / 720 * 100cqw) calc(var(--dy) / 720 * 100cqw);
				cursor: grab;
				touch-action: none;
				z-index: 3;
			}

			.deploy-store .sticker[data-on='library'] {
				left: calc(508 / 720 * 100%);
				top: calc(203 / 460 * 100%);
			}

			.deploy-store .sticker[data-held='true'] {
				cursor: grabbing;
				rotate: -4deg;
				scale: 1.06;
			}

			.deploy-store .sticker:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
			}

			.deploy-store .sticker img {
				width: 100%;
				height: 100%;
				pointer-events: none;
			}

			.deploy-store .sticker span {
				position: absolute;
				left: 47%;
				top: 50%;
				translate: -50% -50%;
				pointer-events: none;
			}

			.deploy-store .pace {
				position: absolute;
				animation: deploy-store-pace 0.2s linear;
			}

			.deploy-store .said {
				position: static;
				translate: none;
				min-height: 1.5em;
				margin-top: 0.5rem;
				white-space: normal;
				font-size: 0.9rem;
				line-height: 1.5;
				color: var(--ink-soft, var(--ink));
			}

			@media (prefers-reduced-motion: no-preference) {
				.deploy-store .player {
					transition: left 0.9s cubic-bezier(0.45, 0, 0.4, 1);
				}

				.deploy-store .pace {
					animation-duration: 0.9s;
				}

				.deploy-store .player[data-walking='true'] .pose,
				.deploy-store .player[data-walking='true'] .pad {
					animation: deploy-store-step 0.3s ease-in-out infinite;
				}

				.deploy-store .sticker:not([data-held='true']) {
					transition: left 0.25s ease-out, top 0.25s ease-out, translate 0.25s ease-out, rotate 0.15s, scale 0.15s;
				}

				.deploy-store[data-visit='odd'] .shelf .game {
					animation: deploy-store-land-odd 0.32s calc(var(--i) * 0.11s) cubic-bezier(0.3, 0, 0.6, 1.4) backwards;
				}

				.deploy-store[data-visit='even'] .shelf .game {
					animation: deploy-store-land-even 0.32s calc(var(--i) * 0.11s) cubic-bezier(0.3, 0, 0.6, 1.4) backwards;
				}

				.deploy-store[data-visit='odd'][data-react='cheer'] .player[data-pose='cheer'] .pose.cheer {
					animation: deploy-store-cheer-odd 1.1s calc(var(--n) * 0.11s + 0.3s) both;
				}

				.deploy-store[data-visit='even'][data-react='cheer'] .player[data-pose='cheer'] .pose.cheer {
					animation: deploy-store-cheer-even 1.1s calc(var(--n) * 0.11s + 0.3s) both;
				}

				.deploy-store[data-visit='odd'][data-react='cheer'] .player[data-pose='cheer'] .pose.stand {
					animation: deploy-store-hide-odd 1.1s calc(var(--n) * 0.11s + 0.3s) both;
				}

				.deploy-store[data-visit='even'][data-react='cheer'] .player[data-pose='cheer'] .pose.stand {
					animation: deploy-store-hide-even 1.1s calc(var(--n) * 0.11s + 0.3s) both;
				}

				.deploy-store[data-visit='odd'][data-react='cheer'] .player[data-pose='cheer'] .pad {
					animation: deploy-store-raise-odd 1.1s calc(var(--n) * 0.11s + 0.3s) both;
				}

				.deploy-store[data-visit='even'][data-react='cheer'] .player[data-pose='cheer'] .pad {
					animation: deploy-store-raise-even 1.1s calc(var(--n) * 0.11s + 0.3s) both;
				}

				.deploy-store[data-visit='odd'] .player[data-pose='shock'] .pad {
					animation: deploy-store-drop-odd 0.45s cubic-bezier(0.5, 0, 1, 0.6) both;
				}

				.deploy-store[data-visit='even'] .player[data-pose='shock'] .pad {
					animation: deploy-store-drop-even 0.45s cubic-bezier(0.5, 0, 1, 0.6) both;
				}

				.deploy-store .cobweb {
					animation: deploy-store-fade 0.4s ease-out;
				}
			}

			@keyframes deploy-store-pace {
				to { opacity: 0.99; }
			}

			@keyframes deploy-store-step {
				50% { translate: 0 -3%; }
			}

			@keyframes deploy-store-land-odd {
				from { translate: 0 -40%; opacity: 0; }
			}

			@keyframes deploy-store-land-even {
				from { translate: 0 -40%; opacity: 0; }
			}

			@keyframes deploy-store-cheer-odd {
				0%, 100% { opacity: 0; }
				8%, 85% { opacity: 1; }
			}

			@keyframes deploy-store-cheer-even {
				0%, 100% { opacity: 0; }
				8%, 85% { opacity: 1; }
			}

			@keyframes deploy-store-hide-odd {
				0%, 100% { opacity: 1; }
				8%, 85% { opacity: 0; }
			}

			@keyframes deploy-store-hide-even {
				0%, 100% { opacity: 1; }
				8%, 85% { opacity: 0; }
			}

			@keyframes deploy-store-raise-odd {
				0%, 100% { top: calc(90 / 158 * 100%); }
				8%, 85% { top: calc(1 / 158 * 100%); }
			}

			@keyframes deploy-store-raise-even {
				0%, 100% { top: calc(90 / 158 * 100%); }
				8%, 85% { top: calc(1 / 158 * 100%); }
			}

			@keyframes deploy-store-drop-odd {
				from { left: calc(23 / 90 * 100%); top: calc(52 / 158 * 100%); rotate: 0deg; }
			}

			@keyframes deploy-store-drop-even {
				from { left: calc(23 / 90 * 100%); top: calc(52 / 158 * 100%); rotate: 0deg; }
			}

			@keyframes deploy-store-fade {
				from { opacity: 0; }
			}
		</style>
	</figure>
}
