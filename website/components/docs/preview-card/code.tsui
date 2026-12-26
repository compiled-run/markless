import { collapsible, lucide, tabs } from '@markless/ui';
import type { CodePane } from '../../../tooling/code-blocks.ts';

/** The bottom band: one tab per file, up to three, clamped until the reader expands it. */
// Fixed tab values: a trigger whose value comes from a @for item loses it when the page resumes.
export default function Code({ files }: { readonly files: readonly CodePane[] }) @{
	const [first, second, third] = files;

	<div class="pg-code">
		<div class="pg-panel-outer">
			<tabs.root class="pg-panel" value="first">
				<div class="pg-bar">
					<tabs.list class="pg-strip" aria-label="Example files">
						<div class="pg-strip-row" role="presentation">
							<tabs.trigger class="pg-tab" value="first">{first.name}</tabs.trigger>
							@if (second) {
								<tabs.trigger class="pg-tab" value="second">{second.name}</tabs.trigger>
							}
							@if (third) {
								<tabs.trigger class="pg-tab" value="third">{third.name}</tabs.trigger>
							}
						</div>
					</tabs.list>
				</div>
				<collapsible.root class="pg-clamp">
					<div class="pg-code-body">
						<div class="pg-panes">
							<tabs.content class="pg-pane" value="first">
								<pre class="pg-shiki shiki">
									@for (const line of first.lines; key line.id) {
										<span class="pg-line">
											@for (const run of line.runs; key run.id) {
												{run.lead}<span style={run.style}>{run.text}</span>
											}
											{line.tail}
										</span>
									}
								</pre>
							</tabs.content>
							@if (second) {
								<tabs.content class="pg-pane" value="second">
									<pre class="pg-shiki shiki">
										@for (const line of second.lines; key line.id) {
											<span class="pg-line">
												@for (const run of line.runs; key run.id) {
													{run.lead}<span style={run.style}>{run.text}</span>
												}
												{line.tail}
											</span>
										}
									</pre>
								</tabs.content>
							}
							@if (third) {
								<tabs.content class="pg-pane" value="third">
									<pre class="pg-shiki shiki">
										@for (const line of third.lines; key line.id) {
											<span class="pg-line">
												@for (const run of line.runs; key run.id) {
													{run.lead}<span style={run.style}>{run.text}</span>
												}
												{line.tail}
											</span>
										}
									</pre>
								</tabs.content>
							}
						</div>
						<span class="pg-fade" aria-hidden="true"></span>
					</div>
					<collapsible.trigger class="pg-expand">
						Expand code
						<lucide.chevrondown class="pg-expand-icon" aria-hidden="true" />
					</collapsible.trigger>
				</collapsible.root>
			</tabs.root>
		</div>
		<style>
			.pg-panel-outer {
				display: grid;
				grid-template-columns: minmax(0, 1fr);
			}

			.pg-bar {
				display: flex;
				grid-area: 1 / 1;
				flex-wrap: wrap-reverse;
				gap: 0.6em 1em;
				align-items: flex-start;
				justify-content: space-between;
				padding: 0 0.55em;
			}

			.pg-code {
				min-width: 0;
			}

			.pg-panel {
				display: contents;
				min-width: 0;
			}

			.pg-strip {
				position: relative;
				z-index: 1;
				margin-block-end: -1px;
				padding: 0;
			}

			.pg-strip-row {
				display: flex;
				gap: 0;
				align-items: flex-end;
			}

			.pg-tab {
				padding: 0.65em 1em;
				border: 1px solid var(--pg-edge);
				border-block-end: 0;
				border-radius: 6px 6px 0 0;
				background: var(--paper);
				color: var(--ink);
				font-family: var(--pg-font);
				font-size: var(--step--1);
				line-height: 1.3;
				cursor: pointer;
			}

			.pg-tab:hover {
				background: color-mix(in oklch, var(--pg-wash) 50%, var(--cream));
				color: var(--on-accent);
			}

			.pg-tab[ui-selected] {
				background: var(--pg-wash);
				color: var(--on-accent);
			}

			.pg-tab + .pg-tab {
				margin-inline-start: -1px;
			}

			.pg-panes {
				min-width: 0;
			}

			.pg-pane {
				min-width: 0;
			}

			.pg-pane[hidden] {
				display: none;
			}

			.pg-clamp {
				position: relative;
				grid-area: 2 / 1;
				border-block-start: 1px solid var(--pg-edge);
				border-radius: 0 0 13px 13px;
				overflow: clip;
			}

			.pg-code-body {
				position: relative;
				max-height: 8.5rem;
				overflow: clip;
			}

			.pg-clamp[ui-closed] .pg-source-context {
				display: none;
			}

			.pg-clamp[ui-open] .pg-code-body {
				max-height: none;
				overflow: visible;
			}

			.pg-shiki {
				margin: 0;
				padding: 1em 1.35em;
				border: 0;
				border-radius: 0;
				background: transparent;
				color: var(--ink);
				font-family: var(--font-mono);
				font-size: 0.875em;
				line-height: 1.6;
				tab-size: 2;
				overflow-x: auto;
			}

			.pg-line {
				display: block;
				white-space: pre;
				min-height: 1lh;
				font-family: var(--font-mono);
			}

			.pg-shiki span {
				font-family: var(--font-mono);
			}

			.pg-fade {
				position: absolute;
				inset: 0 0 -1px;
				background: linear-gradient(to bottom, transparent, var(--paper) 80%);
				pointer-events: none;
			}

			.pg-expand {
				display: flex;
				align-items: center;
				justify-content: center;
				gap: 0.4em;
				width: 100%;
				padding: 0.55em 1em 0.8em;
				border: 0;
				background: var(--paper);
				color: var(--ink);
				font: inherit;
				font-family: var(--pg-font);
				font-size: 0.9em;
				line-height: 1.3;
				cursor: pointer;
			}

			.pg-expand-icon {
				display: block;
				width: 1em;
				height: 1em;
				margin-block-end: 0.1em;
				color: currentColor;
			}

			.pg-expand:hover {
				text-decoration: underline;
				text-decoration-color: var(--link-underline);
				text-underline-offset: 0.15em;
			}

			.pg-clamp[ui-open] .pg-fade,
			.pg-clamp[ui-open] .pg-expand {
				display: none;
			}

			@media (max-width: 600px) {
				.pg-panel-outer:has(.pg-bar-pick) .pg-bar {
					grid-row: 2;
				}

				.pg-panel-outer:has(.pg-bar-pick) .pg-clamp {
					grid-row: 3;
				}

				.pg-bar-pick {
					padding-block-end: 1em;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.pg-switch,
				.pg-knob,
				.pg-pick-caret,
				.pg-showall-caret {
					transition: none;
				}
			}

			.pg-switch:focus-visible,
			.pg-dot:focus-visible,
			.pg-showall:focus-visible,
			.pg-pick-trigger:focus-visible,
			.pg-pick-item:focus-visible,
			.pg-field:focus-visible,
			.pg-tab:focus-visible,
			.pg-expand:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 4px;
			}
		</style>
	</div>
}
