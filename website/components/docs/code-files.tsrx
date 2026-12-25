// No handlers here: in a component with its own handlers, tab trigger events resolve to those handlers instead.
import type { Children } from '@markless/core';
import { tabs } from '@markless/ui';
import type { CodePane } from '../../tooling/code-blocks.ts';

export function CodeTabs({ panes, children }: { readonly panes: readonly CodePane[]; readonly children?: Children }) @{
	<tabs.root class="file-tabs" value="first">
		<tabs.list class="strip" aria-label="Files">
			<div class="strip-row" role="presentation">
				@for (const pane of panes; key pane.name) {
					<tabs.trigger class="tab" value={pane.tab} data-code-tab={pane.name}><small class="dir">{pane.dir}</small><span>{pane.stem}</span><b class="ext">{pane.ext}</b></tabs.trigger>
				}
			</div>
		</tabs.list>
		{children}
		<style>
	.file-tabs {
		display: contents;
	}

	.strip {
		position: absolute;
		top: var(--code-tab-top, calc(-1 * var(--code-tab-h)));
		left: var(--code-tab-left);
		z-index: 2;
		display: flex;
		align-items: end;
		height: var(--code-tab-h);
		max-width: calc(100% - var(--code-tab-left, 0px));
	}

	.strip-row {
		display: flex;
		align-items: flex-end;
		min-width: 0;
		max-width: 100%;
		padding: 4px 2px 0;
		overflow: auto hidden;
		scrollbar-width: none;
	}

	.tab {
		position: relative;
		margin-block-end: -2px;
		padding: 0.25em 1.3em 0.25em;
		border: 2px solid var(--ink);
		border-block-end: 0;
		border-radius: 22px 24px 5px 4px / 18px 20px 5px 4px;
		background: var(--code-tab-back);
		color: color-mix(in oklch, var(--ink) 82%, var(--paper));
		font-family: 'Shantell Sans', system-ui, sans-serif;
		font-size: var(--step-0);
		line-height: 1.35;
		cursor: pointer;
		flex: 0 1 auto;
		min-width: 2.5em;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.tab + .tab {
		margin-inline-start: -0.3rem;
	}

	.dir {
		margin-inline-end: 0.12em;
		font-size: 0.86em;
		letter-spacing: 0.03em;
		opacity: 0.85;
	}

	.ext {
		font-weight: 400;
	}

	.tab:hover {
		color: var(--ink);
	}

	.tab[ui-selected] {
		z-index: 1;
		flex-shrink: 0;
		padding: 0.25em 1.25em 0.3em;
		background: var(--paper);
		color: var(--ink);
		font-size: var(--step-1);
	}

	.tab[ui-selected] .ext {
		font-weight: 700;
	}

	.tab:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}

	@media (max-width: 30rem) {
		.tab,
		.tab[ui-selected] {
			padding-inline: 0.75em;
			font-size: var(--step--1);
		}

		.tab {
			min-width: 4.5em;
		}

		.tab[ui-selected] {
			font-size: var(--step-0);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.tab {
			transition: none;
		}
	}
		</style>
	</tabs.root>
}

export default function CodeFiles({ panes }: { readonly panes: readonly CodePane[] }) @{
	<div class="files">
		@for (const pane of panes; key pane.name) {
			<tabs.content class="pane" value={pane.tab}>
				<div class="editor" data-code-file={pane.name}>
					<div class="layers">
						<pre class="shiki highlight" aria-hidden="true">
							@for (const line of pane.lines; key line.id) {
								<span class="line">
									@for (const run of line.runs; key run.id) {
										{run.lead}<span style={run.style}>{run.text}</span>
									}
									{line.tail}
								</span>
							}
						</pre>
						<textarea
							class="input"
							readonly
							spellcheck="false"
							autocapitalize="off"
							autocomplete="off"
							aria-label={`${pane.name}, editable. Type @ or < for suggestions; F1 explains the word at the caret, F2 renames it, Control or Command B goes to where it is declared. Press Escape then Tab to leave the editor.`}
							data-code-input
						>{pane.code}</textarea>
					</div>
				</div>
			</tabs.content>
		}
		<style>
	.files {
		display: flex;
		flex-direction: column;
		min-width: 0;
		height: 100%;
	}

	.pane {
		flex: 1;
		min-height: 0;
	}

	.pane[hidden] {
		display: none;
	}

	.editor {
		max-height: var(--code-max-height);
		height: 100%;
		/* min-height beats max-height, so beside a taller result the pane fills the row; while the row sizes itself, 100% resolves to 0. */
		min-height: 100%;
		overflow: hidden auto;
		overscroll-behavior: contain;
		background: var(--code-editor-surface, var(--code-surface));
		scrollbar-width: thin;
		--thumb: color-mix(in oklch, var(--ink) var(--code-scroll-ink, 0%), transparent);
		scrollbar-color: var(--thumb) transparent;
		--fade-top: 0px;
		--fade-bottom: 0px;
		mask-image: linear-gradient(to bottom, transparent, #000 var(--fade-top), #000 calc(100% - var(--fade-bottom)), transparent);
		animation: editor-fade linear both;
		animation-timeline: scroll(self block);
	}

	/* A pane that fits has no scroll timeline, so both fades stay at 0px. */
	@property --fade-top {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}

	@property --fade-bottom {
		syntax: '<length>';
		inherits: false;
		initial-value: 0px;
	}

	@keyframes editor-fade {
		0% {
			--fade-top: 0px;
			--fade-bottom: 3rem;
		}

		8%,
		92% {
			--fade-top: 3rem;
			--fade-bottom: 3rem;
		}

		100% {
			--fade-top: 3rem;
			--fade-bottom: 0px;
		}
	}

	.editor:hover {
		--thumb: color-mix(in oklch, var(--ink) calc(var(--code-scroll-ink, 0%) + 16%), transparent);
	}

	@supports selector(::-webkit-scrollbar) {
		.editor {
			scrollbar-width: auto;
			scrollbar-color: auto;
		}
	}

	.editor::-webkit-scrollbar {
		width: 8px;
		height: 8px;
	}

	.editor::-webkit-scrollbar-track,
	.editor::-webkit-scrollbar-corner {
		background: transparent;
	}

	.editor::-webkit-scrollbar-thumb {
		border: 2px solid transparent;
		border-radius: 999px;
		background: var(--thumb) padding-box;
	}

	.editor::-webkit-scrollbar-thumb:hover {
		background-color: color-mix(in oklch, var(--ink) calc(var(--code-scroll-ink, 0%) + 30%), transparent);
	}

	.layers {
		display: grid;
		width: 100%;
		min-height: 100%;
		font-family: var(--font-mono);
		font-size: var(--code-font-size, var(--step--2));
		line-height: 1.6;
		tab-size: 2;
		font-variant-ligatures: none;
		font-feature-settings:
			'liga' 0,
			'calt' 0;
	}

	.highlight,
	.input {
		grid-area: 1 / 1;
		box-sizing: border-box;
		margin: 0;
		padding: 0.85rem 0.1rem 0.85rem 0;
		border: 0;
		border-radius: 0;
		font: inherit;
		letter-spacing: 0;
		tab-size: inherit;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}

	.highlight {
		counter-reset: code-line;
		color: var(--ink);
		background: transparent;
		pointer-events: none;
	}

	.input {
		display: block;
		width: 100%;
		height: 100%;
		min-height: 0;
		padding-inline-start: var(--code-gutter);
		overflow: hidden;
		resize: none;
		outline: none;
		background: transparent;
		color: transparent;
		caret-color: var(--ink);
		-webkit-text-fill-color: transparent;
	}

	.input::selection {
		background: var(--code-selection);
		-webkit-text-fill-color: transparent;
	}

	.input[readonly] {
		cursor: default;
	}

	.line {
		position: relative;
		display: block;
		min-height: 1lh;
		padding-inline-start: var(--code-gutter);
	}

	.line::before {
		display: var(--code-numbers, block);
		content: counter(code-line);
		counter-increment: code-line;
		position: absolute;
		left: 0;
		width: calc(var(--code-gutter) - 1.1rem);
		text-align: right;
		white-space: nowrap;
		overflow-wrap: normal;
		color: var(--code-gutter-ink);
	}

	.line.problem {
		background: var(--code-problem-wash);
	}

	.line.problem::before {
		color: var(--code-problem);
		font-weight: 700;
	}

	.line::highlight(code-pieces) {
		text-decoration: underline dotted color-mix(in oklch, var(--ink) 45%, transparent);
		text-underline-offset: 0.3em;
	}

	.line::highlight(code-piece) {
		background-color: color-mix(in oklch, var(--yellow) 55%, transparent);
	}

	.line::highlight(code-problem) {
		text-decoration: underline wavy var(--code-problem);
		text-decoration-skip-ink: none;
		text-underline-offset: 0.25em;
	}

	.line.problem.warning {
		background: var(--code-warning-wash);
	}

	.line.problem.warning::before {
		color: var(--code-warning);
	}

	.line::highlight(code-warning) {
		text-decoration: underline wavy var(--code-warning);
		text-decoration-skip-ink: none;
		text-underline-offset: 0.25em;
	}

	/* The editor's info card (info-card.ts), drawn like the static blocks' .tsrx-tip. */
	.info {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		width: max-content;
		max-width: min(24rem, calc(100vw - 2rem));
		margin: 0;
		padding: 0.6rem 0.75rem 0.7rem;
		border: var(--tip-border);
		border-radius: var(--tip-radius);
		background: var(--paper);
		box-shadow: var(--tip-shadow);
		color: var(--ink);
		font-family: var(--tip-font);
		font-size: var(--step--1);
		line-height: 1.4;
		pointer-events: none;
	}

	.info .tsrx-tip-code {
		font-family: var(--font-mono);
	}

	.info[data-problem] {
		border-color: var(--code-problem);
	}

	.rename {
		pointer-events: auto;
	}

	.name {
		display: block;
		box-sizing: border-box;
		width: 14rem;
		padding: 0.2rem 0.4rem;
		border: 1.5px solid var(--ink);
		border-radius: 6px;
		background: var(--paper);
		color: var(--ink);
		font-family: var(--font-mono);
		font-size: var(--step--2);
	}

	.name:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}

	/* The editor's completion list (completion-list.ts): one line per row, the active row's description under them. */
	.complete {
		position: fixed;
		inset: auto;
		box-sizing: border-box;
		flex-direction: column;
		width: max-content;
		min-width: 9rem;
		max-width: min(18rem, calc(100vw - 2rem));
		max-height: 17rem;
		margin: 0;
		padding: 0.2rem;
		overflow: hidden;
		border: 1.5px solid var(--ink);
		border-radius: 6px;
		background: var(--paper);
		box-shadow: 3px 3px 0 var(--muted-ink);
		color: var(--ink);
		font-family: var(--tip-font);
		font-size: var(--step--2);
		line-height: 1.3;
	}

	/* Only while open: a display on the closed popover would override the browser's hiding of it. */
	.complete:popover-open {
		display: flex;
	}

	.rows {
		min-height: 0;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		list-style: none;
		scrollbar-width: thin;
		scrollbar-color: color-mix(in oklch, var(--ink) 16%, transparent) transparent;
	}

	.option {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 1rem;
		padding: 0.15rem 0.45rem;
		border-radius: 3px;
		white-space: nowrap;
		cursor: pointer;
	}

	.reason {
		max-width: 16rem;
		white-space: normal;
		color: color-mix(in oklch, var(--ink) 78%, var(--paper));
		cursor: default;
	}

	.option:not(.reason):hover,
	.option[aria-selected='true'] {
		background: color-mix(in oklch, var(--ink) var(--hover-wash), transparent);
	}

	.word {
		padding: 0;
		background: none;
		transform: none;
		font-family: var(--font-mono);
		font-size: var(--step--2);
		font-weight: 600;
	}

	.kind {
		color: color-mix(in oklch, var(--ink) 55%, var(--paper));
		font-size: 0.85em;
	}

	/* Sized by the rows, never widening the list; two lines at most. */
	.detail {
		flex: none;
		contain: inline-size;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		margin: 0.2rem 0 0;
		padding: 0.3rem 0.45rem 0.15rem;
		border-top: 1px solid color-mix(in oklch, var(--ink) 18%, transparent);
		color: color-mix(in oklch, var(--ink) 78%, var(--paper));
	}

	.more {
		display: block;
	}

	.about {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}

	.detail:empty {
		display: none;
	}
		</style>
	</div>
}
