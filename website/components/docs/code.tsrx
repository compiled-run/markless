import type { Children } from '@markless/core';
import type { CodePane } from '../../tooling/code-blocks.ts';
import type { CodeDiagnostic, CodeFile } from './code/protocol.ts';
import { codeBlockKey } from './code/prefetch-key.ts';
import { pressTool } from './code/press.ts';
import { labelPieces, type CodeStep } from './playground/checklist.ts';
import { lucide, resizable } from '@markless/ui';
import sessionUrl from 'virtual:code-session-url';
import liveUrl from 'virtual:code-live-url';
import prefetchManifest from 'virtual:code-prefetch';
import CodeFiles, { CodeTabs } from './code-files.tsrx';
import { asset } from '../../site-base.ts';
import { INK_MARKS } from './ink-marks.ts';

// A block downloads nothing at load: public/warm.js starts its boot downloads when the reader points at or focuses it, or on a fast desktop when it nears the screen; the first press or focus boots.
// A URL the bundler cannot follow keeps the editor out of preloads.
function boot(event: { readonly target: unknown; readonly type?: string }, files: readonly CodeFile[]): void {
	const box = (event.target as Element | null)?.closest<HTMLElement>('.code-block');
	if (!box) return;
	// Presses that land before the step watcher loads are kept for it to count.
	const early = event.type === 'pointerdown' && !box.hasAttribute('data-code-watching') && (event.target as Element).closest('button')?.textContent?.trim();
	if (early) box.dataset.codeEarlyPresses = [box.dataset.codeEarlyPresses, early].filter(Boolean).join('\n');
	// Keys typed before the editor attaches stay in the textarea; the session compiles them.
	for (const input of box.querySelectorAll<HTMLTextAreaElement>('[data-code-input]')) input.readOnly = false;
	void loadSession().then((code) => {
		void code.bootCodeBlock(box, files);
		if (box.hasAttribute('data-code-live'))
			void (
				import(/* @vite-ignore */ liveUrl) as Promise<typeof import('./playground/live.ts')>
			).then((live) => live.bootLive(box));
	});
}

const loadSession = () => import(/* @vite-ignore */ sessionUrl) as Promise<typeof import('./code/session.ts')>;

export default function Code({
	files,
	panes,
	title,
	note,
	showUpdates,
	steps,
	sharedStyle,
	stylesheets,
	bleed,
	resultSize = 30,
	lines,
	pieces,
	payload,
	inertStarter,
	previewToggles,
	warnings,
	problems,
	children,
}: {
	/** The starter files, entry `.tsrx` first or not; Reset restores them. */
	readonly files: readonly CodeFile[];
	/** The files highlighted at build time, under the textareas the reader edits. */
	readonly panes: readonly CodePane[];
	/** The name in the block's header bar; `Playground` when not given. */
	readonly title?: string;
	/** A suggestion printed under the block, such as what to change and what to watch. */
	readonly note?: string;
	/** Washes each piece of the result an update rewrites in highlighter yellow for a moment. */
	readonly showUpdates?: boolean;
	/** "Try this" as a checklist that ticks each step once the reader has done it; replaces `note`. */
	readonly steps?: readonly CodeStep[];
	/** Set when the block has no .css file of its own, so its starter render wears the site's shared example sheet. */
	readonly sharedStyle?: boolean;
	/** URLs of the block's own .css files, linked so the starter's render wears them before the first run. */
	readonly stylesheets?: readonly string[];
	/** Drops the result pane's padding, for a result drawn to run edge to edge. */
	readonly bleed?: boolean;
	/** The result pane's starting share of the width, in percent; the reader can still drag the split. */
	readonly resultSize?: number;
	/** How many lines of code show before the editor scrolls. */
	readonly lines?: number;
	/** Lists under the block the pieces the compiler makes of the entry file, lit from the line under the pointer or the caret. */
	readonly pieces?: boolean;
	/** Lists under the block the saved values the entry component's payload would ship, marked as the reader changes them. */
	readonly payload?: boolean;
	/** Keeps a press on the result pane when the live frame replaces the starter under the pointer. */
	readonly inertStarter?: boolean;
	/** Show independent aria-pressed toggles on the starter until the frame receives the clicks. */
	readonly previewToggles?: boolean;
	/** Lists the compiler's warnings under the result, beside its errors; the block still runs. */
	readonly warnings?: boolean;
	/** What the site's build refused in the block's routes; listed in place of a result until the reader runs the code. */
	readonly problems?: readonly CodeDiagnostic[];
	/** The starter's own render, shown in the Result pane until the first run. */
	readonly children?: Children;
}) @{
	const live = showUpdates === true || (steps?.length ?? 0) > 0;
	const marks = asset(INK_MARKS) + '#';
	const stepRows = (steps ?? []).map((step, id) => ({
		id,
		pieces: labelPieces(step.label),
		shows: step.shows,
		presses: step.presses,
		times: step.times === undefined ? undefined : String(step.times),
		source: step.source,
		rewrites: step.rewrites === undefined ? undefined : String(step.rewrites),
		fails: step.fails,
		applyFile: step.apply === undefined ? undefined : step.applyIn,
		applyAfter: step.applyUnder === undefined ? undefined : String(step.applyUnder),
		applyLine: step.apply,
	}));
	// Panel names become element ids, so each block names its panes after its own files.
	const key = (
		[...files.map((file) => `${file.name}\n${file.code}`).join('\n')].reduce(
			(hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619),
			2166136261,
		) >>> 0
	).toString(36);
	const codePane = `code-pane-${key}`;
	const resultPane = `result-pane-${key}`;
	const prefetches = [
		...new Set([
			...prefetchManifest.session,
			...(live ? prefetchManifest.live : []),
			...prefetchManifest.cache,
			...(prefetchManifest.blocks[codeBlockKey(files)] ?? []),
		]),
	];

	<figure
		class="code-block"
		data-code={problems ? 'error' : 'idle'}
		style={lines ? `--code-max-height: calc(${lines} * 1.6 * var(--code-font-size) + 2 * var(--code-inset)); --code-scroll-ink: 26%` : undefined}
		data-code-live={live ? '' : undefined}
		data-code-warnings={warnings ? '' : undefined}
		onPointerdown={(event) => boot(event, files)}
		onFocusin={(event) => boot(event, files)}
		onClick={(event) => pressTool(event.target, (box) => loadSession().then((code) => code.bootCodeBlock(box, files)))}
	>
		@for (const href of prefetches; key href) {
			<link data-code-warm as={href.endsWith('.html') ? 'document' : undefined} href={href} />
		}
		<header class="bar">
			<span class="title">{title ?? 'Playground'}</span>
			<span class="keys" aria-hidden="true">{'Type @ or < for suggestions · F1 explains a word'}</span>
			<span class="restored">
				Restored your edit
				<span aria-hidden="true">·</span>
				<button type="button" class="restored-reset" data-code-action="reset">Reset</button>
			</span>
			<div class="tools" role="toolbar" aria-label="Playground tools">
				<button type="button" class="tool" data-code-action="refresh" aria-label="Run again" title="Run again">
					<lucide.rotatecw aria-hidden="true" />
				</button>
				<button type="button" class="tool" data-code-action="reset" aria-label="Reset code and saved values" title="Reset code and saved values">
					<lucide.undo2 aria-hidden="true" />
				</button>
				<button type="button" class="tool" data-code-action="lines" aria-label="Line numbers" aria-pressed="true" title="Line numbers">
					<lucide.hash aria-hidden="true" />
				</button>
				<button type="button" class="tool" data-code-action="edit" aria-label="Edit code" title="Edit code">
					<lucide.pencil aria-hidden="true" />
				</button>
				<button type="button" class="tool" data-code-action="fullscreen" aria-label="Full screen" aria-pressed="false" title="Full screen">
					<lucide.maximize class="when-normal" aria-hidden="true" />
					<lucide.minimize class="when-full" aria-hidden="true" />
				</button>
			</div>
		</header>
		<CodeTabs panes={panes}>
			<resizable.root class="body" defaultSizes={{ [codePane]: 100 - resultSize, [resultPane]: resultSize }}>
				<resizable.item class="source" value={codePane}>
					<CodeFiles panes={panes} />
				</resizable.item>
				<resizable.thumb class="split" value={codePane} min={25} max={80} aria-label="Resize code and preview">
					<span class="grip" aria-hidden="true"><i></i><i></i><i></i></span>
				</resizable.thumb>
				<resizable.item class="result" value={resultPane} data-code-result data-bleed={bleed ? '' : undefined}>
					<span class="status" data-code-status role="status"></span>
					@for (const href of stylesheets ?? []; key href) {
						<link rel="stylesheet" href={href} />
					}
					<div
						class="stage code-stage"
						data-code-stage
						data-shared-style={sharedStyle ? '' : undefined}
						data-code-toggles={previewToggles ? '' : undefined}
						inert={inertStarter}
					>{children}</div>
					@if (showUpdates) {
						<div class="updates" data-code-updates aria-hidden="true">
							<span class="update" data-code-update-mark hidden></span>
						</div>
					}
					<ul class="problems" data-code-problems hidden={problems === undefined} data-code-built={problems ? JSON.stringify(problems) : undefined} aria-label="Problems">
						@for (const problem of problems ?? []; key problem.message) {
							<li>
								<p class="code-problem-head">{problem.file || 'While building'}</p>
								<p class="code-problem-message">{problem.message}</p>
							</li>
						}
					</ul>
				</resizable.item>
			</resizable.root>
		</CodeTabs>
		@if (pieces) {
			<section class="pieces" data-code-pieces data-state="idle" aria-label="What the compiler made">
				<p class="pieces-head">
					<span class="pieces-title">What the compiler made</span>
					<span class="pieces-said" data-code-pieces-said role="status">Press the code to compile it here.</span>
				</p>
				<p class="pieces-caption" data-code-pieces-caption>Point at a line of code, or a piece.</p>
				<ol class="pieces-list" data-code-pieces-list></ol>
				<pre class="pieces-code" data-code-pieces-code hidden></pre>
			</section>
		}
		@if (payload) {
			<section class="payload" data-code-payload data-state="idle" aria-label="What the page ships">
				<p class="payload-head">
					<span class="payload-title">What the page ships</span>
					<span class="payload-said" data-code-payload-said role="status">Press the code to run it here.</span>
				</p>
				<ol class="payload-list" data-code-payload-list></ol>
			</section>
		}
		@if (stepRows.length > 0) {
			<figcaption class="note">
				<span class="try">Try this</span>
				<ol class="steps">
					@for (const step of stepRows; key step.id) {
						<li
							class="step"
							data-code-step
							data-step-shows={step.shows}
							data-step-presses={step.presses}
							data-step-times={step.times}
							data-step-source={step.source}
							data-step-rewrites={step.rewrites}
							data-step-fails={step.fails}
							data-step-apply-file={step.applyFile}
							data-step-apply-after={step.applyAfter}
							data-step-apply-line={step.applyLine}
						>
							<span class="tick" aria-hidden="true">
								<svg viewBox="0 0 108 108">
									<use href={marks + 'tick-box'} />
								</svg>
								<svg class="tick-mark" viewBox="0 0 108 108">
									<use href={marks + 'copied'} />
								</svg>
							</span>
							<span class="said" data-step-state>To do: </span>
							<span data-step-label>
								@for (const piece of step.pieces; key piece.id) {
									@if (piece.code) {
										<code class="step-code">{piece.text}</code>
									} @else {
										<span>{piece.text}</span>
									}
								}
								@if (step.applyFile) {
									<button type="button" class="step-apply" data-code-action={'apply:' + step.id}>
										<svg viewBox="0 0 108 108" aria-hidden="true">
											<use href={marks + 'step-bolt'} />
										</svg>
										Do it for me
									</button>
								}
							</span>
						</li>
					}
				</ol>
				<span class="said" data-code-step-said aria-live="polite"></span>
			</figcaption>
		} @else {
			@if (note) {
				<figcaption class="note"><span class="try">Try this</span>{note}</figcaption>;
			}
		}
		<style>
			.code-block {
				--code-band: color-mix(in oklch, var(--ink) 70%, transparent);
				--code-wash: color-mix(in srgb, var(--purple) 26%, var(--cream));
				--code-tab-back: color-mix(in oklch, var(--ink) 9%, var(--paper));
				--code-tab-h: 2.7rem;
				--code-bleed: min(4.6rem, 2 * var(--space-s-l));
				/* Clear air kept between the block and the sidebar and outline beside it. */
				--code-gutter-out: 1.5rem;
				--code-tab-left: calc(var(--code-bleed) / 2 - 2px);
				--code-font-size: clamp(0.78rem, 2cqi, 1.15rem);
				--code-editor-surface: transparent;
				--code-gutter: 2.9rem;
				--code-gutter-ink: var(--muted-ink);
				--code-max-height: 26rem;
				--code-selection: color-mix(in oklch, var(--ink) 16%, transparent);
				--code-problem: oklch(52% 0.19 20);
				--code-problem-wash: color-mix(in oklch, var(--pink) 18%, transparent);
				--code-warning: oklch(60% 0.14 65);
				--code-warning-wash: color-mix(in oklch, var(--yellow) 30%, transparent);
				--code-inset: 1.1rem;
				container-type: inline-size;
				position: relative;
				display: flex;
				flex-direction: column;
				box-sizing: border-box;
				width: calc(100% + var(--code-bleed));
				margin: calc(var(--flow-block) + var(--code-tab-h)) 0 var(--flow-block) calc(var(--code-bleed) / -2);
				padding: 0.25rem var(--code-inset) 0.4rem 2.6rem;
				border: 2px solid transparent;
				border-image: url('/notebook/frame.png') 40 47 50 72 / 28.6px 33.6px 35.7px 51.4px / 7.1px 14.3px 19.3px 17.9px round;
				background: var(--paper);
				color: var(--ink);
				font-family: 'Shantell Sans', system-ui, sans-serif;
				font-size: var(--step--1);
				line-height: 1.5;

				html.dark & {
					--code-tab-back: color-mix(in oklch, var(--ink) 12%, var(--paper));
					--code-selection: color-mix(in oklch, var(--ink) 24%, transparent);
					--code-problem: oklch(76% 0.14 15);
					--code-problem-wash: color-mix(in oklch, var(--pink) 13%, transparent);
					--code-warning: oklch(84% 0.13 85);
					--code-warning-wash: color-mix(in oklch, var(--yellow) 16%, transparent);
				}
			}

			/* On a docs page the block can grow to the article track, which widens when the sidebar closes. */
			@media (min-width: 70.01rem) {
				.code-block {
					--code-room: calc(100vw - 2 * var(--space-s-l) - var(--sidebar-track, 17rem) - var(--rail-track, 17rem) - 2 * var(--code-gutter-out));
					--code-wide: min(1100px, var(--code-room));
					--code-width: min(max(calc(100% + var(--code-bleed)), var(--code-wide)), max(100%, var(--code-room)));
					width: var(--code-width);
					margin-inline-start: calc(50% - var(--code-width) / 2);
				}
			}

			@media (min-width: 96.01rem) {
				.code-block {
					--code-font-size: clamp(0.9rem, 1.8cqi, 1.2rem);
				}
			}

			.code-block[data-lines='off'] {
				--code-gutter: 1rem;
				--code-numbers: none;
			}

			.bar {
				display: flex;
				align-items: center;
				justify-content: space-between;
				gap: var(--space-xs);
				padding: 0.35rem 0 0.35rem 0.4rem;
				border-bottom: 2px dashed var(--code-band);
			}

			.title {
				font-size: var(--step-1);
				line-height: 1.2;
			}

			.restored {
				display: none;
				align-items: center;
				gap: 0.4em;
				margin-inline-end: auto;
				color: var(--muted-ink);
				font-size: var(--step--2);
				white-space: nowrap;
			}

			.code-block[data-restored] .restored {
				display: inline-flex;
			}

			/* The editor's keys, shown only while the code has focus and nothing else uses the bar. */
			.keys {
				display: none;
				margin-inline-end: auto;
				color: var(--muted-ink);
				font-size: var(--step--2);
				white-space: nowrap;
			}

			@media (pointer: fine) and (min-width: 40rem) {
				.code-block:not([data-restored]):has([data-code-input]:focus) .keys {
					display: inline;
				}
			}

			.code-block[data-restored] .bar {
				flex-wrap: wrap;
			}

			.restored-reset {
				padding: 0.15em 0.3em;
				border: 0;
				border-radius: 4px;
				background: transparent;
				color: var(--ink);
				font: inherit;
				font-weight: 700;
				text-decoration: underline;
				text-underline-offset: 0.18em;
				cursor: pointer;
			}

			.restored-reset:hover {
				background: color-mix(in oklch, var(--ink) var(--hover-wash), transparent);
			}

			.restored-reset:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 1px;
			}

			.tools {
				display: flex;
				align-items: center;
				gap: 0.35rem;
			}

			.tool {
				display: grid;
				place-items: center;
				width: 2.5rem;
				height: 2.5rem;
				padding: 0;
				border: 0;
				border-radius: 6px;
				background: transparent;
				color: var(--ink);
				cursor: pointer;
				transition: background-color 130ms ease;
			}

			.tool svg {
				width: 1.5rem;
				height: 1.5rem;
				stroke-width: 2.3;
			}

			.tool:hover {
				background: color-mix(in oklch, var(--ink) var(--hover-wash), transparent);
			}

			.tool:active {
				background: var(--code-wash);

				html.dark & {
					--ink: var(--on-accent);
					color: var(--on-accent);
				}
			}

			.tool[data-code-action='lines'][aria-pressed='false'] {
				color: var(--muted-ink);
			}

			.tool:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 2px;
			}

			.when-full,
			.code-block[data-full] .when-normal {
				display: none;
			}

			.code-block[data-full] .when-full {
				display: block;
			}

			.body {
				flex: 1;
				min-height: 0;
			}

			.source {
				min-width: 0;
				border-bottom: 2px dashed var(--code-band);
			}

			.result {
				position: relative;
				display: flex;
				flex-direction: column;
				gap: var(--space-xs);
				min-width: min-content;
				padding: 0.9rem 0.5rem 0.9rem 1.1rem;
				overflow: clip;
				overflow-clip-margin: 0.4rem;
			}

			.result[data-bleed] {
				padding: 0;
			}

			/* Sized, clipped and measured by container units as the result frame that takes its place. */
			.stage {
				container-type: inline-size;
				overflow: clip;
			}

			/* A press held on an inert starter until its frame takes over and replays it. */
			.code-block[data-code-held] .result {
				cursor: progress;
			}

			.status {
				position: absolute;
				top: 0.4rem;
				right: 0;
				color: var(--muted-ink);
				font-size: var(--step--2);
			}

			/* Covers the result instead of sitting under it, so a problem never moves the page. */
			.problems {
				position: absolute;
				inset: 0;
				z-index: 2;
				display: flex;
				flex-direction: column;
				gap: 0.9rem;
				margin: 0;
				padding: 0.9rem 0.3rem 0.9rem 1.1rem;
				overflow: auto;
				scrollbar-width: thin;
				scrollbar-color: transparent transparent;
				list-style: none;
				background: var(--paper);
				line-height: 1.45;
				animation: problems-in 180ms ease-out;
			}

			/* The same scrollbar as the code pane beside it: hidden until the pointer is over the list. */
			.problems:hover {
				scrollbar-color: color-mix(in oklch, var(--ink) 16%, transparent) transparent;
			}

			.problems::-webkit-scrollbar {
				width: 8px;
				height: 8px;
			}

			.problems::-webkit-scrollbar-track,
			.problems::-webkit-scrollbar-corner {
				background: transparent;
			}

			.problems::-webkit-scrollbar-thumb {
				border: 2px solid transparent;
				border-radius: 999px;
				background: transparent padding-box;
			}

			.problems:hover::-webkit-scrollbar-thumb {
				background-color: color-mix(in oklch, var(--ink) 16%, transparent);
			}

			.problems::-webkit-scrollbar-thumb:hover {
				background-color: color-mix(in oklch, var(--ink) 30%, transparent);
			}

			@keyframes problems-in {
				from {
					opacity: 0;
				}
			}

			@media (prefers-reduced-motion: reduce) {
				.problems {
					animation: none;
				}
			}

			.problems::before {
				content: 'Not built yet';
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: var(--step-1);
				font-weight: 700;
				line-height: 1.15;
			}

			.problems[hidden] {
				display: none;
			}

			/* A warning leaves the page built, so its list sits along the bottom and the result stays in view. */
			.problems[data-warnings] {
				inset: auto 0 0;
				max-height: 45%;
				border-top: 2px solid var(--code-warning);
			}

			.problems[data-warnings='one']::before {
				content: 'Built, with a warning';
			}

			.problems[data-warnings='many']::before {
				content: 'Built, with warnings';
			}

			/* Stacked under the code, the list follows the result instead, so it hides none of it. */
			@container not (min-width: 36rem) {
				.problems[data-warnings] {
					position: static;
					max-height: none;
				}
			}

			.code-block[data-code='error'] .status {
				display: none;
			}

			.payload {
				display: grid;
				gap: 0.35rem;
				padding: 0.6rem 0 0.7rem 0.4rem;
				border-top: 2px dashed var(--code-band);
				font-size: var(--step--1);
			}

			.payload-head {
				display: flex;
				flex-wrap: wrap;
				align-items: baseline;
				gap: 0.2rem 0.8rem;
				margin: 0;
			}

			.payload-title {
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: var(--step-1);
				font-weight: 700;
			}

			.payload-said {
				color: var(--muted-ink);
			}

			.payload[data-state='stale'] .payload-said {
				color: var(--ink);
			}

			.payload-list {
				display: grid;
				grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
				gap: 0.4rem;
				margin: 0.2rem 0 0;
				padding: 0;
				list-style: none;
				transition: opacity 160ms;
			}

			.payload[data-state='stale'] .payload-list {
				opacity: 0.5;
			}

			.payload-cell {
				display: grid;
				gap: 0.15rem;
				min-width: 0;
				padding: 0.3em 0.7em 0.35em;
				border: 2px solid color-mix(in oklch, var(--ink) 55%, transparent);
				border-radius: 14px 16px 12px 15px / 12px 14px 15px 13px;
				background: var(--paper);
				transition: background-color 160ms, border-color 160ms;
			}

			.payload-cell[data-change='changed'],
			.payload-cell[data-change='new'] {
				border-color: var(--ink);
				background: color-mix(in oklch, var(--yellow) 45%, var(--paper));
			}

			html.dark .payload-cell[data-change='changed'],
			html.dark .payload-cell[data-change='new'] {
				background: color-mix(in oklch, var(--yellow) 22%, var(--paper));
			}

			.payload-cell[data-change='refused'] {
				border-style: dashed;
			}

			.payload-cell-head {
				display: flex;
				flex-wrap: wrap;
				align-items: baseline;
				gap: 0 0.6em;
				margin: 0;
			}

			.payload-id {
				padding: 0;
				background: none;
				color: var(--ink);
				font-weight: 700;
			}

			.payload-mark {
				font-size: 0.88em;
				font-weight: 700;
			}

			.payload-value {
				padding: 0;
				background: none;
				color: var(--ink);
				font-size: 0.88em;
				overflow-wrap: anywhere;
			}

			.payload-shown {
				color: var(--muted-ink);
				font-size: 0.88em;
			}

			@media (prefers-reduced-motion: reduce) {
				.payload-list,
				.payload-cell {
					transition: none;
				}
			}

			.pieces {
				display: grid;
				gap: 0.35rem;
				padding: 0.6rem 0 0.7rem 0.4rem;
				border-top: 2px dashed var(--code-band);
				font-size: var(--step--1);
			}

			.pieces-head {
				display: flex;
				flex-wrap: wrap;
				align-items: baseline;
				gap: 0.2rem 0.8rem;
				margin: 0;
			}

			.pieces-title {
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-size: var(--step-1);
				font-weight: 700;
			}

			.pieces-said,
			.pieces-caption {
				margin: 0;
				color: var(--muted-ink);
			}

			.pieces[data-state='stale'] .pieces-said {
				color: var(--ink);
			}

			.pieces-list {
				display: flex;
				flex-wrap: wrap;
				gap: 0.4rem;
				margin: 0.2rem 0 0;
				padding: 0;
				list-style: none;
				transition: opacity 160ms;
			}

			.pieces[data-state='stale'] .pieces-list {
				opacity: 0.5;
			}

			.piece {
				flex: none;
				max-width: 100%;
			}

			.piece-button {
				display: grid;
				grid-template-columns: max-content max-content;
				align-items: baseline;
				gap: 0 0.5em;
				max-width: 100%;
				padding: 0.25em 0.7em 0.3em;
				border: 2px solid color-mix(in oklch, var(--ink) 55%, transparent);
				border-radius: 14px 16px 12px 15px / 12px 14px 15px 13px;
				background: var(--paper);
				color: var(--ink);
				font: inherit;
				text-align: start;
				cursor: pointer;
				transition: background-color 120ms, border-color 120ms, opacity 120ms;
			}

			.piece[data-kind='node'] .piece-button {
				border-style: dashed;
			}

			.piece[data-on='yes'] .piece-button {
				border-color: var(--ink);
				background: color-mix(in oklch, var(--yellow) 55%, var(--paper));
				color: var(--on-accent);
			}

			html.dark .piece[data-on='yes'] .piece-button {
				background: color-mix(in oklch, var(--yellow) 30%, var(--paper));
				color: var(--ink);
			}

			.piece[data-on='no'] .piece-button {
				opacity: 0.55;
			}

			.piece-button:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 2px;
			}

			.piece-id {
				padding: 0;
				background: none;
				color: inherit;
				font-weight: 700;
			}

			.piece-kind {
				color: var(--muted-ink);
				font-family: var(--font-mono, ui-monospace, monospace);
				font-size: 0.85em;
			}

			.piece[data-on='yes'] .piece-kind {
				color: inherit;
			}

			.piece-says {
				grid-column: 1 / -1;
				font-size: 0.92em;
			}

			.pieces-code {
				max-height: 11rem;
				margin: 0.2rem 0 0;
				padding: 0.5rem 0.7rem;
				overflow: auto;
				border-left: 3px solid color-mix(in oklch, var(--yellow) 70%, transparent);
				background: none;
				color: var(--ink);
				font-size: 0.85em;
				line-height: 1.45;
				white-space: pre-wrap;
				overflow-wrap: anywhere;
			}

			.pieces-code[hidden] {
				display: none;
			}

			@media (prefers-reduced-motion: reduce) {
				.pieces-list,
				.piece-button {
					transition: none;
				}
			}

			.note {
				padding: 0.7rem 0 0.55rem 0.4rem;
				font-size: var(--step--1);
				border-top: 2px dashed var(--code-band);
			}

			.try {
				margin-right: 0.7em;
				font-size: var(--step-1);
				font-family: 'Joy Elia', system-ui, sans-serif;
				font-weight: 700;
			}

			.steps {
				display: grid;
				gap: 0.3rem;
				margin: 0.3rem 0 0;
				padding: 0;
				list-style: none;
			}

			.step {
				display: flex;
				align-items: flex-start;
				gap: 0.45em;
			}

			/* Centred on the label's first line, which sits a little under the middle of its line box. */
			.tick {
				position: relative;
				flex: none;
				width: 1.2em;
				height: 1.2em;
				margin-top: calc((1lh - 1.2em) / 2 + 0.04em);
				color: var(--ink);
			}

			.tick svg {
				position: absolute;
				inset: 0;
				width: 100%;
				height: 100%;
				overflow: visible;
			}

			.tick-mark {
				display: none;
			}

			.step[data-done] {
				color: color-mix(in oklch, var(--ink) 62%, var(--paper));
			}

			.step[data-done] .tick::before {
				position: absolute;
				inset: 14%;
				border-radius: 4px 3px 5px 3px;
				background: var(--mark);
				content: '';
			}

			.step[data-done] .tick-mark {
				display: block;
				color: var(--on-mark);
				scale: 0.82;
				translate: 6% -8%;
			}

			.step-code {
				padding: 0.05em 0.3em;
				border-radius: 4px;
				background: color-mix(in oklch, var(--ink) 8%, transparent);
				font-family: ui-monospace, 'SF Mono', Menlo, monospace;
				font-size: 0.9em;
			}

			.step-apply {
				display: inline-flex;
				align-items: center;
				gap: 0.3em;
				margin-left: 0.35em;
				padding: 0.05em 0.55em 0.05em 0.4em;
				border: 1.5px solid var(--ink);
				border-radius: 6px;
				background: var(--paper);
				box-shadow: 2px 2px 0 var(--muted-ink);
				color: var(--ink);
				font: inherit;
				font-weight: 700;
				line-height: 1.35;
				white-space: nowrap;
				vertical-align: middle;
				position: relative;
				top: -2px;
				cursor: pointer;
			}

			.step-apply svg {
				flex: none;
				width: 1.05em;
				height: 1.05em;
				overflow: visible;
			}

			.step-apply:active {
				box-shadow: none;
				translate: 2px 2px;
			}

			.step-apply:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: 2px;
			}

			.said {
				position: absolute;
				width: 1px;
				height: 1px;
				overflow: hidden;
				clip-path: inset(50%);
				white-space: nowrap;
			}

			.updates {
				position: absolute;
				inset: 0;
				z-index: 1;
				pointer-events: none;
				mix-blend-mode: multiply;
			}

			html.dark .updates {
				mix-blend-mode: screen;
			}

			.update {
				position: absolute;
				border-radius: 3px 5px 3px 4px;
				background: var(--yellow);
				animation: code-update-fade 600ms ease-out forwards;
			}

			html.dark .update {
				background: color-mix(in oklch, var(--yellow) 45%, transparent);
			}

			.update[data-ring],
			html.dark .update[data-ring] {
				background: none;
				outline: 3px solid var(--yellow);
			}

			@keyframes code-update-fade {
				0%,
				35% {
					opacity: 1;
				}

				100% {
					opacity: 0;
				}
			}

			.split {
				--split-ink: var(--code-band);
				position: relative;
				display: grid;
				place-items: center;
				width: 0.8rem;
				border-radius: 4px;
				cursor: col-resize;
			}

			.split::before {
				position: absolute;
				inset-block: 0;
				inset-inline-start: calc(50% - 1px);
				border-inline-start: 2px dashed var(--split-ink);
				content: '';
			}

			.split:hover,
			.split[ui-dragging] {
				--split-ink: var(--ink);
			}

			.split:focus-visible {
				outline: 2px solid var(--ink);
				outline-offset: -1px;
			}

			.grip {
				position: relative;
				display: grid;
				gap: 0.28rem;
				padding: 0.35rem 0.15rem;
				border-radius: 7px 5px 8px 6px;
				background: var(--paper);
			}

			.grip i {
				width: 0.36rem;
				height: 0.33rem;
				border-radius: 52% 48% 45% 55%;
				background: var(--split-ink);
			}

			.grip i:nth-child(2) {
				transform: translateX(0.5px) rotate(18deg);
			}

			@container not (min-width: 36rem) {
				.body {
					flex-direction: column;
				}

				.source,
				.result {
					flex: none;
				}

				.split {
					display: none;
				}
			}

			@container (min-width: 36rem) {
				.body {
					min-height: 25.5rem;
				}

				.source {
					border-bottom: 0;
				}
			}

			.code-block:fullscreen,
			.code-block[data-expanded] {
				--code-max-height: none;
				--code-tab-top: 0.5rem;
				width: auto;
				margin: 0;
				padding-top: calc(var(--code-tab-h) + 0.75rem);
				border-radius: 0;
				box-shadow: none;
			}

			.code-block[data-expanded] {
				position: fixed;
				inset: 0;
				z-index: 100;
			}

			@media (max-width: 600px) {
				.code-block {
					--code-bleed: calc(2 * var(--space-s-l));
					--code-tab-left: calc(var(--space-s-l) + 0.4rem);
					--code-gutter: 2.5rem;
					--code-inset: 0.6rem;
					--code-font-size: 0.875rem;
					padding-left: 1.5rem;
				}

				.tools {
					gap: 0;
				}

				.restored {
					order: 1;
					margin-block-end: 0.15rem;
				}

				.tool {
					width: 2.1rem;
				}
			}

			html.dark .code-block {
				--paper: var(--raised);
				border-image-source: url('/notebook/frame-dark.png');
			}

			@media (prefers-reduced-motion: reduce) {
				.tool,
				.step {
					transition: none;
				}

				.update {
					animation: none;
				}
			}
		</style>
	</figure>
}
