import { state } from '@markless/core';
import { ASK, COMMAND, LINKS, PROMPT } from './start-links.ts';
import { art } from './order-slip.art.ts';
import INK from './order-slip.ink.svg?url';

const ASSISTANTS = LINKS.map((assistant, i) => {
	const stamp = art.stamps[i]!;
	return { ...assistant, stamp, place: '--x:' + stamp.x + ';--y:' + stamp.y + ';--turn:' + stamp.turn + 'deg' };
});

/** The page's last call to action: a Beanshop order slip whose stamps open an assistant with the request written, and whose tear-off stub copies the command. */
export default function StartWithAgent({ reusePrompt }: { reusePrompt?: boolean }) @{
	let missed = state('no');
	let copied = state('no');
	let torn = state('no');

	<figure class="order" data-missed={missed} data-torn={torn} style={'--h:' + art.height + ';--tear:' + art.tear}>
		<svg class="art" viewBox={'0 0 ' + art.width + ' ' + art.height} aria-hidden="true">
			<use class="cast" href={INK + art.body.shadow.wash} />
			<use class="hatch shade" href={INK + art.body.shadow.hatch} />
			<use class="paper" href={INK + art.body.paper} />
			<use class="hatch faint" href={INK + art.body.curl} />
			<use class="ink" href={INK + art.body.rules} />
			<use class="ink" href={INK + art.body.ink} />
			<use class="paper" href={INK + art.body.torn.paper} />
			<use class="ink" href={INK + art.body.torn.ink} />
			<use class="feed" href={INK + art.body.feed.d} style={'--l:' + art.body.feed.length} />
		</svg>
		<p class="head">BEANSHOP · ORDER #001</p>
		<p class="item">
			<span>1 × your first app</span>
			<span>$0.00</span>
		</p>
		<p class="missed" role="status">
			{missed === 'yes' ? 'Didn’t open? The prompt is already copied, so paste it into your assistant.' : missed === 'manual' ? 'Didn’t open? Allow pop-ups and try again.' : ''}
		</p>
		<p class="ask">
			<b>your order:</b> help building my first Markless app ☕
		</p>
		@if (!reusePrompt) {
			<p class="sr" id="order-prompt">{'Your order, copied when you pick an assistant: ' + PROMPT}</p>
		}
		<div
			class="agents"
			onClick={(event) => {
				const link = (event.target as Element).closest('a');
				if (!link) return;
				const prompt = navigator.clipboard?.writeText(PROMPT).then(() => 'yes', () => 'manual');
				missed = 'no';
				let left = false;
				const away = () => {
					left = true;
				};
				window.addEventListener('blur', away, { once: true });
				setTimeout(async () => {
					window.removeEventListener('blur', away);
					if (!left) missed = (await prompt) ?? 'manual';
				}, 1600);
			}}
		>
			@for (const assistant of ASSISTANTS; key assistant.name) {
				<a
					class="stamp"
					style={assistant.place}
					aria-label={'Start with ' + assistant.name}
					aria-describedby="order-prompt"
					title={PROMPT}
					href={assistant.url + ASK}
					target="_blank"
					rel="noopener"
				>
					<svg class="stamp-art" viewBox="-10 -10 184 84" aria-hidden="true">
						<use class="wash" href={INK + assistant.stamp.wash} />
						<use class="hatch faint" href={INK + assistant.stamp.tone} />
						<use class="ink" href={INK + assistant.stamp.ink} />
					</svg>
					<svg class="mark" viewBox="0 0 24 24" aria-hidden="true">
						<path d={assistant.mark} />
					</svg>
					<span class="name">{assistant.name}</span>
				</a>
			}
		</div>
		<button
			type="button"
			class="stub"
			data-copied={copied}
			aria-label={'Copy the command: ' + COMMAND}
			onClick={async (event) => {
				const button = (event.target as Element).closest('button')!;
				const click = String(event.timeStamp);
				button.dataset.click = click;
				const result = (await navigator.clipboard?.writeText(COMMAND).then(() => 'yes', () => 'manual')) ?? 'manual';
				if (button.dataset.click !== click) return;
				copied = result;
				if (result === 'manual') return;
				torn = torn === 'odd' ? 'even' : 'odd';
				const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
				setTimeout(() => {
					if (button.dataset.click === click) copied = 'no';
				}, still ? 1500 : 1400);
			}}
		>
			<span class="sheet">
				<svg class="stub-art" viewBox={'0 ' + art.tear + ' ' + art.width + ' ' + (art.height - art.tear)} aria-hidden="true">
					<use class="cast" href={INK + art.stub.shadow.wash} />
					<use class="hatch shade" href={INK + art.stub.shadow.hatch} />
					<use class="paper" href={INK + art.stub.paper} />
					<use class="hatch faint" href={INK + art.stub.tone} />
					<use class="ink" href={INK + art.stub.ink} />
					<use class="ink" href={INK + art.stub.notches} />
					<use class="holes" href={INK + art.stub.holes} />
					<use class="rip" href={INK + art.stub.rip.d} style={'--l:' + art.stub.rip.length} />
				</svg>
				<span class="robots">No robots, just you and a terminal:</span>
				<span class="label" aria-hidden="true">
					<span class="idle">tear to copy</span>
					<span class="manual">select to copy</span>
					<span class="done">copied ✓</span>
				</span>
				<span class="command">
					<span class="dollar" aria-hidden="true">$</span> <span class="command-text">{COMMAND}</span>
				</span>
			</span>
			<svg class="snips" viewBox="-24 -9 33 18" aria-hidden="true">
				<use class="ink" href={INK + art.scissors} />
			</svg>
		</button>
		<p class="sr" aria-live="polite">{copied === 'yes' ? 'Copied to your clipboard' : copied === 'manual' ? 'Clipboard unavailable. Select the command to copy it.' : ''}</p>
		<style>
			.order {
				--u: calc(100cqw / 460);
				--slip: var(--order-stock, #fff4df);
				--stub: var(--order-stub, #f6ddba);
				--stamp: var(--order-stamp, #efac8c);
				--slip-ink: var(--order-ink, #37271f);
				--slip-accent: var(--order-accent, #8d3921);
				--slip-shade: color-mix(in oklch, #37271f 22%, transparent);
				position: relative;
				width: min(100%, 500px);
				aspect-ratio: 460 / var(--h);
				margin: var(--space-s, 1rem) auto var(--space-l);
				container-type: inline-size;
				color: var(--slip-ink);
				rotate: -0.8deg;

				html.dark & {
					--slip: var(--order-stock, #eddbc1);
					--stub: var(--order-stub, #e5c6a5);
					--stamp: var(--order-stamp, #e79f79);
					--slip-accent: var(--order-accent, #76311c);
					--slip-shade: rgb(0 0 0 / 55%);
				}
			}

			.art,
			.stamp-art,
			.stub-art {
				position: absolute;
				overflow: visible;
				pointer-events: none;
			}

			.art {
				inset: 0;
				width: 100%;
				height: 100%;
			}

			.paper {
				fill: var(--slip);
			}

			.stub-art .paper {
				fill: var(--stub);
			}

			.ink {
				fill: var(--slip-ink);
			}

			.holes {
				fill: var(--slip-ink);
				opacity: 0.75;
			}

			.cast {
				fill: var(--slip-shade);
			}

			.hatch {
				fill: none;
				stroke: var(--slip-ink);
				stroke-width: 0.7;
				stroke-linecap: round;
			}

			.shade {
				stroke: #37271f;
				opacity: 0.45;

				html.dark & {
					stroke: #e5c6a5;
					opacity: 0.4;
				}
			}

			html.dark .art :is(.cast, .shade) {
				translate: -3px 0;
				clip-path: inset(7% 0 0 5%) fill-box;
			}

			html.dark .stub-art :is(.cast, .shade) {
				translate: -3px -3px;
				clip-path: inset(4% 0 5% 4%) fill-box;
			}

			.faint {
				opacity: 0.35;
			}

			.wash {
				fill: var(--stamp);
				stroke: var(--stamp);
				stroke-width: 1.2;
			}

			.head,
			.item,
			.ask,
			.robots,
			.label,
			.command {
				position: absolute;
				margin: 0;
				inset-inline: calc(var(--u) * 44) calc(var(--u) * 66);
			}

			.head,
			.item,
			.ask,
			.command {
				font-family: var(--font-mono);
			}

			.head {
				color: var(--slip-accent);
				top: calc(var(--u) * 42);
				font-size: calc(var(--u) * 17);
				font-weight: 800;
				letter-spacing: 0.12em;
				line-height: 1.6;
				text-align: center;
			}

			.item {
				top: calc(var(--u) * 98);
				display: flex;
				justify-content: space-between;
				font-size: calc(var(--u) * 16);
				font-weight: 700;
				line-height: 1.4;
			}

			.ask {
				top: calc(var(--u) * 133);
				font-size: calc(var(--u) * 12);
				line-height: 1.55;
				white-space: nowrap;
			}

			.agents {
				display: contents;
			}

			.stamp {
				position: absolute;
				top: calc(var(--u) * var(--y));
				left: calc(var(--u) * var(--x));
				width: calc(var(--u) * 164);
				height: calc(var(--u) * 64);
				display: flex;
				align-items: center;
				justify-content: center;
				gap: calc(var(--u) * 9);
				border-radius: calc(var(--u) * 10);
				color: var(--order-mark, #2d211c);
				text-decoration: none;
				opacity: 0.88;
				rotate: var(--turn);
				transition:
					translate 140ms ease,
					opacity 140ms ease,
					filter 140ms ease;
			}

			.stamp-art {
				inset: calc(var(--u) * -10);
				width: calc(100% + var(--u) * 20);
				height: calc(100% + var(--u) * 20);
			}

			.stamp:hover,
			.stamp:focus-visible {
				opacity: 1;
				translate: 0 calc(var(--u) * -3);
				filter: drop-shadow(calc(var(--u) * 2) calc(var(--u) * 4) 0 var(--slip-shade));
			}

			.stamp:active {
				translate: 0 calc(var(--u) * 1);
				filter: none;
			}

			.stamp:focus-visible,
			.stub:focus-visible {
				outline: 2px dashed var(--slip-ink);
				outline-offset: 3px;
			}

			.mark {
				position: relative;
				width: calc(var(--u) * 22);
				height: calc(var(--u) * 22);
				flex: none;
				fill: currentColor;
			}

			.name {
				position: relative;
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: calc(var(--u) * 21);
				line-height: 1;
			}

			.missed {
				position: absolute;
				top: calc(var(--u) * 124);
				height: calc(var(--u) * 36);
				inset-inline: calc(var(--u) * 44) calc(var(--u) * 66);
				margin: 0;
				display: grid;
				place-content: center;
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: calc(var(--u) * 12.5);
				line-height: 1.3;
				text-align: center;
				text-wrap: balance;
				pointer-events: none;
			}

			.order:not([data-missed='no']) .ask {
				visibility: hidden;
			}

			.stub {
				position: absolute;
				inset-inline: calc(var(--u) * 24) calc(var(--u) * 44);
				top: calc(var(--u) * var(--tear));
				bottom: 0;
				padding: 0;
				border: 0;
				background: none;
				color: var(--slip-ink);
				font: inherit;
				text-align: start;
				cursor: pointer;
			}

			.sheet {
				position: absolute;
				inset: 0;
				transform-origin: 50% 0;
			}

			.stub-art {
				inset: 0 calc(var(--u) * -44) 0 calc(var(--u) * -24);
				width: calc(100% + var(--u) * 68);
				height: 100%;
			}

			.stub .robots,
			.stub .command {
				inset-inline: calc(var(--u) * 20) calc(var(--u) * 22);
			}

			.robots {
				top: calc(var(--u) * 14);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: calc(var(--u) * 14);
				line-height: 1.4;
			}

			.label {
				color: var(--slip-accent);
				top: calc(var(--u) * 15);
				left: auto;
				right: calc(var(--u) * 22);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: calc(var(--u) * 12.5);
				line-height: 1.4;
				text-align: end;
				opacity: 0.8;
			}

			.done,
			.manual,
			.stub:not([data-copied='no']) .idle {
				display: none;
			}

			.stub[data-copied='manual'] .manual,
			.stub[data-copied='yes'] .done {
				display: inline;
			}

			.stub[data-copied='manual'] .command-text {
				cursor: text;
				-webkit-user-select: all;
				user-select: all;
			}

			.command {
				top: calc(var(--u) * 46);
				font-size: calc(var(--u) * 19);
				font-weight: 700;
				line-height: 1.4;
				white-space: nowrap;
			}

			.dollar {
				color: var(--slip-accent);
				opacity: 0.45;
			}

			.snips {
				position: absolute;
				top: calc(var(--u) * -12.5);
				left: calc(var(--u) * 334.5);
				width: calc(var(--u) * 46);
				height: calc(var(--u) * 25);
				overflow: visible;
				z-index: 2;
			}

			.feed {
				fill: none;
				stroke: var(--slip-ink);
				stroke-width: 0.8;
				stroke-linecap: round;
				stroke-dasharray: var(--l);
				stroke-dashoffset: var(--l);
				opacity: 0;
			}

			.rip {
				fill: none;
				stroke: var(--slip-ink);
				stroke-width: 1.4;
				stroke-linecap: round;
				stroke-linejoin: round;
				stroke-dasharray: var(--l);
				stroke-dashoffset: var(--l);
			}

			.sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
			}

			@media (prefers-reduced-motion: no-preference) {
				.order[data-torn='odd'] .sheet {
					animation: tear-a 2400ms linear;
				}

				.order[data-torn='even'] .sheet {
					animation: tear-b 2400ms linear;
				}

				.order[data-torn='odd'] .rip {
					animation: rip-a 2400ms linear;
				}

				.order[data-torn='even'] .rip {
					animation: rip-b 2400ms linear;
				}

				.order[data-torn='odd'] .snips {
					animation: snip-a 2400ms linear;
				}

				.order[data-torn='even'] .snips {
					animation: snip-b 2400ms linear;
				}

				.order[data-torn='odd'] .feed {
					animation: feed-a 2400ms linear;
				}

				.order[data-torn='even'] .feed {
					animation: feed-b 2400ms linear;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.stamp {
					transition: none;
				}
			}

			/* Snip along the perforation (0-350 ms), fall (350-950 ms), then feed a fresh stub out in motor steps (1500-2400 ms). */
			@keyframes tear-a {
				0%,
				14.58% {
					z-index: 1;
					translate: 0 0;
					rotate: 0deg;
					opacity: 1;
					clip-path: inset(-24px -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45);
				}
				33.33% {
					opacity: 1;
				}
				39.58% {
					z-index: 1;
					translate: calc(var(--u) * 26) calc(var(--u) * 200);
					rotate: 12deg;
					opacity: 0;
					clip-path: inset(-24px -80px -60px -80px);
				}
				39.79%,
				62.5% {
					z-index: -1;
					translate: 0 -100%;
					rotate: 0deg;
					opacity: 1;
					clip-path: inset(100% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				68.33% {
					z-index: -1;
					translate: 0 -78%;
					rotate: 0.5deg;
					clip-path: inset(78% -80px -60px -80px);
				}
				70.83% {
					z-index: -1;
					translate: 0 -78%;
					rotate: 0.2deg;
					clip-path: inset(78% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				76.67% {
					z-index: -1;
					translate: 0 -52%;
					rotate: -0.4deg;
					clip-path: inset(52% -80px -60px -80px);
				}
				79.17% {
					z-index: -1;
					translate: 0 -52%;
					rotate: -0.1deg;
					clip-path: inset(52% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				85% {
					z-index: -1;
					translate: 0 -26%;
					rotate: 0.3deg;
					clip-path: inset(26% -80px -60px -80px);
				}
				87.5% {
					z-index: -1;
					translate: 0 -26%;
					rotate: 0.1deg;
					clip-path: inset(26% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				93.33% {
					z-index: -1;
					translate: 0 calc(var(--u) * 1.6);
					rotate: 0deg;
					clip-path: inset(0 -80px -60px -80px);
				}
				100% {
					z-index: -1;
					translate: 0 0;
					clip-path: inset(0 -80px -60px -80px);
				}
			}

			@keyframes tear-b {
				0%,
				14.58% {
					z-index: 1;
					translate: 0 0;
					rotate: 0deg;
					opacity: 1;
					clip-path: inset(-24px -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.55, 0, 1, 0.45);
				}
				33.33% {
					opacity: 1;
				}
				39.58% {
					z-index: 1;
					translate: calc(var(--u) * 26) calc(var(--u) * 200);
					rotate: 12deg;
					opacity: 0;
					clip-path: inset(-24px -80px -60px -80px);
				}
				39.79%,
				62.5% {
					z-index: -1;
					translate: 0 -100%;
					rotate: 0deg;
					opacity: 1;
					clip-path: inset(100% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				68.33% {
					z-index: -1;
					translate: 0 -78%;
					rotate: 0.5deg;
					clip-path: inset(78% -80px -60px -80px);
				}
				70.83% {
					z-index: -1;
					translate: 0 -78%;
					rotate: 0.2deg;
					clip-path: inset(78% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				76.67% {
					z-index: -1;
					translate: 0 -52%;
					rotate: -0.4deg;
					clip-path: inset(52% -80px -60px -80px);
				}
				79.17% {
					z-index: -1;
					translate: 0 -52%;
					rotate: -0.1deg;
					clip-path: inset(52% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				85% {
					z-index: -1;
					translate: 0 -26%;
					rotate: 0.3deg;
					clip-path: inset(26% -80px -60px -80px);
				}
				87.5% {
					z-index: -1;
					translate: 0 -26%;
					rotate: 0.1deg;
					clip-path: inset(26% -80px -60px -80px);
					animation-timing-function: cubic-bezier(0.2, 0.7, 0.3, 1);
				}
				93.33% {
					z-index: -1;
					translate: 0 calc(var(--u) * 1.6);
					rotate: 0deg;
					clip-path: inset(0 -80px -60px -80px);
				}
				100% {
					z-index: -1;
					translate: 0 0;
					clip-path: inset(0 -80px -60px -80px);
				}
			}

			@keyframes rip-a {
				0% {
					stroke-dashoffset: var(--l);
				}
				14.58%,
				39.58% {
					stroke-dashoffset: 0;
				}
				39.79%,
				100% {
					stroke-dashoffset: var(--l);
				}
			}

			@keyframes rip-b {
				0% {
					stroke-dashoffset: var(--l);
				}
				14.58%,
				39.58% {
					stroke-dashoffset: 0;
				}
				39.79%,
				100% {
					stroke-dashoffset: var(--l);
				}
			}

			@keyframes snip-a {
				0% {
					translate: 0 0;
					opacity: 1;
					animation-timing-function: cubic-bezier(0.4, 0, 0.6, 1);
				}
				14.58% {
					translate: calc(var(--u) * -336) 0;
					opacity: 1;
				}
				20.83% {
					translate: calc(var(--u) * -336) 0;
					opacity: 0;
				}
				21.04%,
				93.33% {
					translate: 0 0;
					opacity: 0;
				}
				100% {
					opacity: 1;
				}
			}

			@keyframes snip-b {
				0% {
					translate: 0 0;
					opacity: 1;
					animation-timing-function: cubic-bezier(0.4, 0, 0.6, 1);
				}
				14.58% {
					translate: calc(var(--u) * -336) 0;
					opacity: 1;
				}
				20.83% {
					translate: calc(var(--u) * -336) 0;
					opacity: 0;
				}
				21.04%,
				93.33% {
					translate: 0 0;
					opacity: 0;
				}
				100% {
					opacity: 1;
				}
			}

			@keyframes feed-a {
				0%,
				62.5% {
					opacity: 0;
					stroke-dashoffset: var(--l);
				}
				62.92% {
					opacity: 0.8;
				}
				93.33% {
					opacity: 0.8;
					stroke-dashoffset: 0;
				}
				100% {
					opacity: 0;
					stroke-dashoffset: 0;
				}
			}

			@keyframes feed-b {
				0%,
				62.5% {
					opacity: 0;
					stroke-dashoffset: var(--l);
				}
				62.92% {
					opacity: 0.8;
				}
				93.33% {
					opacity: 0.8;
					stroke-dashoffset: 0;
				}
				100% {
					opacity: 0;
					stroke-dashoffset: 0;
				}
			}
		</style>
	</figure>
}
