// The compiler's passes as a kitchen pass: the file's ticket hops under one lamp per pass, each lighting as it arrives, then the three pieces come out as plates. Plays once when pointed at, focused or pressed.
import { state } from '@markless/core';
import { passLines } from '../compiler/passes.ts';

const count = passLines.length;
const lamps = passLines.map((pass, index) => ({ id: pass.id, style: '--i:' + index }));
const rootStyle = '--n:' + count + ';--hops:steps(' + (count - 1) + ', jump-none)';

export default function KitchenPass() @{
	let beat = state('a');

	<figure class="kitchen-pass" style={rootStyle}>
		<button
			type="button"
			class="pass"
			data-beat={beat}
			aria-label={'A kitchen pass. The order ticket for chat.tsrx moves under ' + count + ' lamps, one for each pass, and each lamp lights as the ticket reaches it. Then three plates come out, one for each piece. Press to run it again.'}
			onClick={() => {
				beat = beat === 'a' ? 'b' : 'a';
			}}
		>
			@for (const lamp of lamps; key lamp.id) {
				<i class="lamp" style={lamp.style} />
			}
			<i class="ticket" />
			<i class="plates" />
		</button>

		<style>
			.kitchen-pass {
				max-width: 40rem;
				margin: var(--space-m) auto;
				padding: 0;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;
			}

			.kitchen-pass .pass {
				--u: calc(100cqw / 240);
				--run: 1.6s;
				position: relative;
				display: block;
				width: 100%;
				aspect-ratio: 240 / 120;
				margin: 0;
				padding: 0;
				overflow: hidden;
				border: 0;
				border-radius: calc(2 * var(--u));
				background: url(/examples/ink/compiler-passes-scene.light.svg) 0 0 / 100% 100% no-repeat;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
			}

			html.dark .kitchen-pass .pass {
				background-image: url(/examples/ink/compiler-passes-scene.dark.svg);
			}

			.kitchen-pass .pass:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 3px;
			}

			.kitchen-pass .pass > i {
				position: absolute;
				background-position: 0 0;
				background-size: 100% 100%;
				background-repeat: no-repeat;
			}

			.kitchen-pass .lamp {
				left: calc((12 + var(--i) * 204 / (var(--n) - 1)) * var(--u));
				top: calc(23 * var(--u));
				width: calc(12 * var(--u));
				height: calc(72 * var(--u));
				background-image: url(/examples/ink/compiler-passes-lamp.light.svg);
			}

			.kitchen-pass .pass > .lamp {
				background-size: 200% 100%;
			}

			.kitchen-pass .ticket {
				z-index: 1;
				left: calc(6 * var(--u));
				top: calc(39.6 * var(--u));
				width: calc(24 * var(--u));
				height: calc(34 * var(--u));
				background-image: url(/examples/ink/compiler-passes-ticket.light.svg);
			}

			.kitchen-pass .plates {
				inset: 0;
				opacity: 0;
				background-image: url(/examples/ink/compiler-passes-plates.light.svg);
			}

			html.dark .kitchen-pass .lamp {
				background-image: url(/examples/ink/compiler-passes-lamp.dark.svg);
			}

			html.dark .kitchen-pass .ticket {
				background-image: url(/examples/ink/compiler-passes-ticket.dark.svg);
			}

			html.dark .kitchen-pass .plates {
				background-image: url(/examples/ink/compiler-passes-plates.dark.svg);
			}

			.kitchen-pass .pass:is(:hover, :focus-visible) .ticket {
				animation: kitchen-pass-hop-a var(--run) var(--hops) both;
			}

			.kitchen-pass .pass:is(:hover, :focus-visible) .lamp {
				animation: kitchen-pass-lit-a 1ms calc(var(--i) * var(--run) / (var(--n) - 1)) both;
			}

			.kitchen-pass .pass:is(:hover, :focus-visible) .plates {
				animation: kitchen-pass-serve-a 0.35s calc(var(--run) + 0.15s) ease-out both;
			}

			.kitchen-pass .pass[data-beat='b']:is(:hover, :focus-visible) .ticket {
				animation-name: kitchen-pass-hop-b;
			}

			.kitchen-pass .pass[data-beat='b']:is(:hover, :focus-visible) .lamp {
				animation-name: kitchen-pass-lit-b;
			}

			.kitchen-pass .pass[data-beat='b']:is(:hover, :focus-visible) .plates {
				animation-name: kitchen-pass-serve-b;
			}

			@keyframes kitchen-pass-hop-a {
				from { translate: 0; }
				to { translate: calc(204 * var(--u)); }
			}

			@keyframes kitchen-pass-hop-b {
				from { translate: 0; }
				to { translate: calc(204 * var(--u)); }
			}

			@keyframes kitchen-pass-lit-a {
				from { background-position-x: 0; }
				to { background-position-x: 100%; }
			}

			@keyframes kitchen-pass-lit-b {
				from { background-position-x: 0; }
				to { background-position-x: 100%; }
			}

			@keyframes kitchen-pass-serve-a {
				from { opacity: 0; translate: 0 calc(-6 * var(--u)); }
				to { opacity: 1; translate: 0; }
			}

			@keyframes kitchen-pass-serve-b {
				from { opacity: 0; translate: 0 calc(-6 * var(--u)); }
				to { opacity: 1; translate: 0; }
			}

			@media (prefers-reduced-motion: reduce) {
				.kitchen-pass .pass:is(:hover, :focus-visible) :is(.ticket, .lamp, .plates) {
					animation: none;
				}

				.kitchen-pass .pass:is(:hover, :focus-visible) .ticket {
					translate: calc(204 * var(--u));
				}

				.kitchen-pass .pass:is(:hover, :focus-visible) .lamp {
					background-position-x: 100%;
				}

				.kitchen-pass .pass:is(:hover, :focus-visible) .plates {
					opacity: 1;
				}
			}
		</style>
	</figure>
}
