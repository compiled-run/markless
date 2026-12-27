// An airport charging counter: carry the phone dock to any socket, its prongs change to fit, and the phone shows the same page.
import { state } from '@markless/core';
import { capture } from '../ink/pointer.ts';
import { HOSTS, LABEL, PRESET, SOCKET_X, nextHost, said, socketAt, within, type Host } from './model.ts';

const INK = '/examples/ink/deploying-hosts-charger-';

export default function ChargingCounter() @{
	let host = state<Host>('node');
	let fit = state<Host>('node');
	let held = state(false);
	let dx = state(0);
	let dy = state(0);
	let fromX = state(0);
	let fromY = state(0);
	let unit = state(1);
	let plugs = state(0);
	let line = state('');
	let how = state<'drop' | 'fly'>('fly');

	const plug = (next: Host, by: 'drop' | 'fly') => {
		how = by;
		host = next;
		fit = next;
		plugs += 1;
		line = said(next);
	};

	<figure class="deploy-charger" data-held={held ? 'true' : 'false'} data-plugs={plugs === 0 ? 'rest' : plugs % 2 === 0 ? 'even' : 'odd'} data-host={host} data-how={how}>
		<div class="frame">
			<img class="layer" src={INK + 'scene.svg'} alt="" />

			<div class="labels">
				@for (const each of HOSTS; key each) {
					<p class="host" style={`--sx: ${SOCKET_X[each]}`}>
						<b>{LABEL[each]}</b>
						<code>{PRESET[each]}</code>
					</p>
				}
			</div>

			<div class="sockets">
				@for (const each of HOSTS; key each) {
					<button
						class="socket"
						style={`--sx: ${SOCKET_X[each]}`}
						aria-label={'Plug into ' + LABEL[each]}
						aria-pressed={host === each ? 'true' : 'false'}
						onClick={() => plug(each, 'fly')}
					/>
				}
			</div>

			<div
				class="dock"
				role="button"
				tabindex="0"
				aria-label={`Phone dock, plugged into ${LABEL[host]}. Drag it to another socket, or use the arrow keys.`}
				data-fit={fit}
				style={`--sx: ${SOCKET_X[host]}; --dx: ${dx}; --dy: ${dy}`}
				onPointerDown={(event) => {
					capture(event);
					held = true;
					unit = 140 / event.currentTarget.getBoundingClientRect().width;
					fromX = event.clientX;
					fromY = event.clientY;
				}}
				onPointerMove={(event) => {
					if (!held) return;
					dx = within((event.clientX - fromX) * unit, 70 - SOCKET_X[host], 650 - SOCKET_X[host]);
					dy = within((event.clientY - fromY) * unit, -12, 70);
					fit = socketAt(SOCKET_X[host] + dx) ?? fit;
				}}
				onPointerUp={() => {
					if (!held) return;
					held = false;
					const tapped = Math.abs(dx) < 4 && Math.abs(dy) < 4;
					const over = socketAt(SOCKET_X[host] + dx);
					dx = 0;
					dy = 0;
					plug(tapped ? nextHost(host, 1) : (over ?? host), tapped ? 'fly' : 'drop');
				}}
				onPointerCancel={() => {
					held = false;
					dx = 0;
					dy = 0;
					fit = host;
				}}
				onKeyDown={(event) => {
					if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					plug(nextHost(host, event.key === 'ArrowLeft' ? -1 : 1), 'fly');
				}}
			>
				<img class="prongs node" src={INK + 'prongs-node.svg'} alt="" />
				<img class="prongs vercel" src={INK + 'prongs-vercel.svg'} alt="" />
				<img class="prongs cloudflare" src={INK + 'prongs-cloudflare.svg'} alt="" />
				<img class="body" src={INK + 'dock.svg'} alt="" />
				<img class="screen" src={INK + 'screen.svg'} alt="" />
			</div>
		</div>
		<p class="said" aria-live="polite">{line}</p>

		<style>
			.deploy-charger {
				width: 100%;
				margin: 1.5rem 0;
				container-type: inline-size;
			}

			.deploy-charger .frame {
				position: relative;
				aspect-ratio: 720 / 360;
				user-select: none;
				-webkit-user-select: none;
			}

			.deploy-charger .layer,
			.deploy-charger .labels,
			.deploy-charger .sockets {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				pointer-events: none;
			}

			.deploy-charger .host {
				position: absolute;
				left: calc(var(--sx) / 720 * 100%);
				top: calc(284 / 360 * 100%);
				translate: -50% 0;
				margin: 0;
				display: flex;
				flex-direction: column;
				align-items: center;
				gap: 0.2em;
				line-height: 1.1;
				color: #2d2a24;
				white-space: nowrap;
			}

			.deploy-charger .host b {
				font-size: max(11px, 2.5cqw);
			}

			.deploy-charger .host code {
				font-size: max(9px, 1.8cqw);
				color: inherit;
				background: none;
				padding: 0;
			}

			.deploy-charger .socket {
				position: absolute;
				left: calc((var(--sx) - 66) / 720 * 100%);
				top: calc(226 / 360 * 100%);
				width: calc(132 / 720 * 100%);
				height: calc(40 / 360 * 100%);
				padding: 0;
				border: 0;
				border-radius: 12px;
				background: none;
				cursor: pointer;
				pointer-events: auto;
			}

			.deploy-charger .socket:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			.deploy-charger .dock {
				position: absolute;
				left: calc((var(--sx) - 70) / 720 * 100%);
				top: calc(49 / 360 * 100%);
				width: calc(140 / 720 * 100%);
				height: calc(250 / 360 * 100%);
				translate: calc(var(--dx) / 720 * 100cqw) calc(var(--dy) / 720 * 100cqw);
				cursor: grab;
				touch-action: none;
				z-index: 2;
			}

			.deploy-charger[data-held='true'] .dock {
				cursor: grabbing;
				translate: calc(var(--dx) / 720 * 100cqw) calc((var(--dy) - 34) / 720 * 100cqw);
			}

			.deploy-charger .dock:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
				border-radius: 10px;
			}

			.deploy-charger .dock img {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				pointer-events: none;
			}

			.deploy-charger .prongs {
				opacity: 0;
			}

			.deploy-charger[data-held='true'] .dock[data-fit='node'] .prongs.node,
			.deploy-charger[data-held='true'] .dock[data-fit='vercel'] .prongs.vercel,
			.deploy-charger[data-held='true'] .dock[data-fit='cloudflare'] .prongs.cloudflare {
				opacity: 1;
			}

			.deploy-charger .screen {
				opacity: 1;
			}

			.deploy-charger[data-held='true'] .screen {
				opacity: 0;
			}

			.deploy-charger .said {
				min-height: 1.5em;
				margin: 0.5rem 0 0;
				font-size: 0.9rem;
				line-height: 1.5;
				color: var(--ink-soft, var(--ink));
			}

			@media (prefers-reduced-motion: no-preference) {
				.deploy-charger .dock {
					transition: left 0.45s cubic-bezier(0.3, 0, 0.3, 1), translate 0.18s ease-in;
				}

				.deploy-charger[data-held='true'] .dock {
					transition: translate 0.12s ease-out;
				}

				.deploy-charger[data-held='true'] .dock {
					transform-origin: 50% 5%;
					animation: deploy-charger-sway 1.2s ease-in-out infinite;
				}

				.deploy-charger[data-held='true'] .prongs {
					transition: opacity 0.12s;
				}

				.deploy-charger[data-held='false'][data-plugs='odd'] .screen {
					animation: deploy-charger-wake-odd 0.5s 0.2s both;
				}

				.deploy-charger[data-held='false'][data-plugs='even'] .screen {
					animation: deploy-charger-wake-even 0.5s 0.2s both;
				}

				.deploy-charger[data-held='false'][data-plugs='odd'] .dock .body {
					animation: deploy-charger-seat-odd 0.3s 0.16s ease-out;
				}

				.deploy-charger[data-held='false'][data-plugs='even'] .dock .body {
					animation: deploy-charger-seat-even 0.3s 0.16s ease-out;
				}

				.deploy-charger[data-held='false'][data-how='fly'][data-plugs] .dock .body {
					animation-delay: 0.42s;
				}

				.deploy-charger[data-held='false'][data-how='fly'][data-plugs] .screen {
					animation-delay: 0.45s;
				}
			}

			@keyframes deploy-charger-sway {
				0%, 100% { rotate: -1.5deg; }
				50% { rotate: 1.5deg; }
			}

			@keyframes deploy-charger-wake-odd {
				from { opacity: 0; }
			}

			@keyframes deploy-charger-wake-even {
				from { opacity: 0; }
			}

			@keyframes deploy-charger-seat-odd {
				40% { scale: 1.03 0.96; }
			}

			@keyframes deploy-charger-seat-even {
				40% { scale: 1.03 0.96; }
			}
		</style>
	</figure>
}
