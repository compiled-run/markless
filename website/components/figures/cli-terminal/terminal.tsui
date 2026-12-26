// npm create markless run three ways on a dark terminal: no flags (it asks), flags after -- (it asks nothing), flags with no -- (npm refuses).
import { computed, state } from '@markless/core';
import { ORDER, RUNS, type Run } from './runs.ts';

export default function CliTerminal() @{
	let run = state<Run | ''>('');
	let beat = state(0);
	const lines = computed(() => (run ? RUNS[run].lines.map((line, index) => ({ ...line, id: run + beat + '-' + index, style: '--i:' + index })) : []));
	const said = computed(() => (run ? RUNS[run].said : ''));
	const keys = ORDER.map((id) => ({ id, ...RUNS[id] }));

	<figure class="cli-terminal">
		<div class="stage">
			<div class="screen" aria-hidden="true">
				@if (run) {
					@for (const line of lines; key line.id) {
						<span class="line" data-tone={line.tone} style={line.style}>{line.text}</span>
					}
				} @else {
					<span class="line" data-tone="cmd"><i class="caret" /></span>
				}
			</div>
			@for (const item of keys; key item.id) {
				<button
					type="button"
					class="key"
					data-id={item.id}
					data-on={run === item.id ? '' : undefined}
					aria-label={'Run npm create markless: ' + item.label + (item.dash ? ' --' : '')}
					onClick={() => {
						run = item.id;
						beat += 1;
					}}
				>
					<span class="label">
						{item.label}
						@if (item.dash) {
							<code> --</code>
						}
					</span>
				</button>
			}
		</div>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.cli-terminal {
				margin: var(--space-m) 0;
				padding: 0;
				container-type: inline-size;
				user-select: none;
				-webkit-user-select: none;

				@media (max-width: 600px) {
					margin-inline: calc(50% - 50vw + 0.4rem);
				}
			}

			.cli-terminal .stage {
				--u: calc(100cqw / 360);
				position: relative;
				aspect-ratio: 360 / 190;
				border-radius: 10px;
				background: url(/examples/ink/cli-terminal-wide.light.svg) 0 0 / 100% 100% no-repeat;
			}

			html.dark .cli-terminal .stage {
				background-image: url(/examples/ink/cli-terminal-wide.dark.svg);
			}

			.cli-terminal .screen {
				position: absolute;
				left: calc(32 * var(--u));
				top: calc(23 * var(--u));
				width: calc(298 * var(--u));
				height: calc(112 * var(--u));
				overflow: hidden;
				font-family: var(--font-mono);
				font-variation-settings: 'MONO' 1, 'CASL' 0;
				font-size: min(calc(6 * var(--u)), 15px);
				font-weight: 500;
				line-height: 1.42;
				color: #d9d4c7;
			}

			.cli-terminal .line {
				display: block;
				font: inherit;
				font-variation-settings: inherit;
				font-variant-ligatures: none;
				min-height: 1.42em;
				white-space: pre;
				animation: cli-terminal-type 90ms calc(var(--i) * 80ms) both;

				&[data-tone='cmd'],
				&[data-tone='more'] {
					color: #f4efe2;
					font-weight: 700;
				}

				&[data-tone='cmd']::before {
					content: '$ ';
					color: #8fc07a;
				}

				&[data-tone='ok'] {
					color: #9fd88a;
				}

				&[data-tone='bad'] {
					color: #ff8f80;
				}
			}

			.cli-terminal .caret {
				display: inline-block;
				width: 0.6em;
				height: 1.1em;
				vertical-align: -0.2em;
				background: #d9d4c7;
			}

			@keyframes cli-terminal-type {
				from {
					opacity: 0;
				}
			}

			.cli-terminal .key {
				--x: 39;
				position: absolute;
				left: calc(var(--x) * var(--u));
				top: calc(152 * var(--u));
				width: calc(90 * var(--u));
				height: calc(30 * var(--u));
				margin: 0;
				padding: 0 0 calc(4.5 * var(--u));
				border: 0;
				border-radius: calc(4 * var(--u));
				background: url(/examples/ink/cli-terminal-key-wide.light.svg) 0 0 / 100% 100% no-repeat;
				color: #2d2a24;
				font: 700 min(calc(6.2 * var(--u)), 16px) / 1 'Shantell Sans', system-ui, sans-serif;
				cursor: pointer;
				-webkit-tap-highlight-color: transparent;
				transition: translate 90ms ease-out;

				&[data-id='flags'] {
					--x: 135;
				}

				&[data-id='nodash'] {
					--x: 231;
				}

				&[data-on] {
					background-image: url(/examples/ink/cli-terminal-key-wide-lit.light.svg);
				}

				&:hover {
					translate: 0 calc(0.8 * var(--u));
				}

				&:active {
					translate: 0 calc(2.4 * var(--u));
				}

				&:focus-visible {
					outline: 2px dashed var(--ink);
					outline-offset: 2px;
				}

				& .label {
					display: block;
					padding: 0 calc(3 * var(--u));
					line-height: 1.15;
				}

				& code {
					margin-left: 0.3em;
					padding: 0;
					font-variant-ligatures: none;
					background: none;
					color: inherit;
					font-family: var(--font-mono);
					font-variation-settings: 'MONO' 1, 'CASL' 0;
					font-size: 1em;
					font-weight: 800;
					white-space: nowrap;
				}
			}

			html.dark .cli-terminal .key {
				background-image: url(/examples/ink/cli-terminal-key-wide.dark.svg);

				&[data-on] {
					background-image: url(/examples/ink/cli-terminal-key-wide-lit.dark.svg);
				}
			}

			@container (width < 700px) {
				.cli-terminal .stage {
					--u: calc(100cqw / 180);
					aspect-ratio: 180 / 182;
					background-image: url(/examples/ink/cli-terminal-narrow.light.svg);
				}

				html.dark .cli-terminal .stage {
					background-image: url(/examples/ink/cli-terminal-narrow.dark.svg);
				}

				.cli-terminal .screen {
					left: calc(12 * var(--u));
					top: calc(20 * var(--u));
					width: calc(158 * var(--u));
					height: calc(114 * var(--u));
					font-size: min(calc(5.2 * var(--u)), 15px);
				}

				.cli-terminal .key {
					--x: 5;
					top: calc(149 * var(--u));
					width: calc(54 * var(--u));
					height: calc(26 * var(--u));
					padding-bottom: calc(4.5 * var(--u));
					font-size: max(calc(4.8 * var(--u)), 11px);
					background-image: url(/examples/ink/cli-terminal-key-narrow.light.svg);

					&[data-id='flags'] {
						--x: 63;
					}

					&[data-id='nodash'] {
						--x: 121;
					}

					&[data-on] {
						background-image: url(/examples/ink/cli-terminal-key-narrow-lit.light.svg);
					}
				}

				html.dark .cli-terminal .key {
					background-image: url(/examples/ink/cli-terminal-key-narrow.dark.svg);

					&[data-on] {
						background-image: url(/examples/ink/cli-terminal-key-narrow-lit.dark.svg);
					}
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.cli-terminal .line {
					animation: none;
				}

				.cli-terminal .key {
					transition: none;
				}
			}

			.cli-terminal .sr {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}
		</style>
	</figure>
}
