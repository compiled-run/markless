// Two source files that both write .card, the terminal line that builds them, the stylesheet the build writes and the page's two cards.
// Run the build and each rule lands in the built sheet carrying its own file's class; press a built rule or a card to light the pair that belong together.
import { element, state } from '@markless/core';
import { describe, DONE, next, ORDER, type Action, type File, type View } from './model.ts';
import { build } from './motion.ts';
import { art } from './built-css.art.ts';

export default function BuiltCssAnatomy() @{
	let view = state<View>('source');
	let said = state('');
	const rules = element<SVGGElement[]>();
	const lines = element<SVGGElement[]>();
	const after = element<Element[]>();
	const printed = element<SVGTextElement>();
	const sketches = element<SVGPathElement[]>();

	const find = (list: SVGGElement[] | undefined, file: File) => (list ?? []).find((one) => one.dataset.file === file);

	function act(action: Action) {
		view = next(view, action);
		said = describe(view, art.scopes);
		if (action !== 'build') return;
		build({ from: (file) => find(rules, file), to: (file) => find(lines, file), after: after ?? [], sketches: sketches ?? [], printed }, ORDER);
	}

	function keys(event: KeyboardEvent) {
		if (event.key !== 'Escape') return;
		act('escape');
	}

	<figure class="anatomy built-css" data-view={view} onKeyDown={keys}>
		<div class="stage">
			@for (const sheet of art.sources; key sheet.file) {
				<svg class="source" data-file={sheet.file} viewBox={sheet.view} aria-hidden="true">
					<path class="shade" d={sheet.shade} />
					<path class="paper" d={sheet.paper} />
					<path class="ink" d={sheet.ink} />
					<text class="tab" x={sheet.tab.x} y={sheet.tab.y}>{sheet.tab.text}</text>
					<text class="code tag" x={sheet.x[0]} y={sheet.y[0]}>{'<style>'}</text>
					<g el={rules} data-file={sheet.file}>
						<text class="code" x={sheet.x[1]} y={sheet.y[1]}><tspan class="sel">.card</tspan>{' {'}</text>
						<text class="code" x={sheet.x[2]} y={sheet.y[2]}><tspan class="prop">background</tspan>{': '}<tspan class="val">{sheet.colour}</tspan>;</text>
						<text class="code" x={sheet.x[1]} y={sheet.y[3]}>{'}'}</text>
					</g>
					<text class="code tag" x={sheet.x[0]} y={sheet.y[4]}>{'</style>'}</text>
					<path class="ring" d={sheet.ring} />
				</svg>
			}

			<button class="terminal" type="button" aria-label="Run pnpm build" onClick={() => act('build')}>
				<svg viewBox={art.terminal.view} aria-hidden="true">
					<path class="shade" d={art.terminal.shade} />
					<path class="slab" d={art.terminal.slab} />
					<path class="ink" d={art.terminal.ink} />
					<text class="code on-slab" x={art.terminal.x} y={art.terminal.y[0]}>{art.terminal.command}</text>
					<path class="cursor" d={art.terminal.cursor} />
					<text el={printed} class="done" x={art.terminal.x} y={art.terminal.y[1]}>{DONE}</text>
				</svg>
			</button>

			<div class="built">
				<svg viewBox={art.built.view} aria-hidden="true">
					<path class="shade" d={art.built.shade} />
					<path class="paper" d={art.built.paper} />
					<path class="ink" d={art.built.ink} />
					<text class="tab" x={art.built.tab.x} y={art.built.tab.y}>{art.built.tab.text}</text>
					@for (const rule of art.built.rules; key rule.file) {
						<g el={lines} class="line" data-file={rule.file}>
							<path el={after} class="wash" d={rule.wash} />
							<text class="code" x={art.built.x} y={rule.y}><tspan class="sel">{rule.name}</tspan><tspan class="added">{rule.added}</tspan>{rule.body}</text>
							<path class="ring" d={rule.ring} />
						</g>
					}
				</svg>
				@for (const rule of art.built.rules; key rule.file) {
					<button
						class="pick"
						type="button"
						style={rule.hit}
						disabled={view === 'source'}
						aria-pressed={view === rule.file ? 'true' : 'false'}
						aria-label={rule.label}
						onClick={() => act(rule.file)}
					/>
				}
			</div>

			<div class="page">
				@for (const card of art.cards; key card.file) {
					<button
						class="card"
						type="button"
						data-file={card.file}
						disabled={view === 'source'}
						aria-pressed={view === card.file ? 'true' : 'false'}
						aria-label={card.label}
						onClick={() => act(card.file)}
					>
						<svg viewBox={card.view} aria-hidden="true">
							<path el={sketches} class="pencil" d={card.pencil} />
							<g el={after} class="made">
								<path class="shade" d={card.shade} />
								<path class="face" d={card.face} />
								<path class="on-card hatch" d={card.picture.tone} />
								<path class="on-card" d={card.picture.dark} />
								<path class="on-card" d={card.picture.ink} />
								<text class="name" x={card.x} y={card.y[0]}>{card.texts[0]}</text>
								<text class="detail" x={card.x} y={card.y[1]}>{card.texts[1]}</text>
								<path class="ink" d={card.ink} />
							</g>
							<path class="ring" d={card.ring} />
						</svg>
						<code el={after} class="class-of">{'class="card '}<mark>{card.scope}</mark>{'"'}</code>
					</button>
				}
			</div>
		</div>
		<figcaption class="sr">
			An ink drawing of a build. On one side, two source files, profile.tsrx and product.tsrx, each with a style block holding the same rule, .card, with its own colour: gold and plum. A terminal
			line reads pnpm build. On the other side, the stylesheet the build writes, empty until the build runs, and under everything the page's two cards, a profile card and a product card,
			only sketched in pencil. Run the build and each rule lands in the stylesheet as .card plus its own file's added class, and each card is inked in with its own colour and that same class.
			Press a rule in the stylesheet, or a card, to light the file, rule and card that belong together; press it again or Escape to let go. Escape again goes back before the build.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.built-css {
				margin: var(--space-m) 0;
				container-type: inline-size;
			}

			.stage {
				display: grid;
				grid-template-columns: 1fr 1fr;
				grid-template-areas: 'profile product' 'terminal terminal' 'built built' 'page page';
				align-items: center;
				justify-items: center;
				gap: 0.75rem 0.6rem;
				user-select: none;
				-webkit-user-select: none;
			}

			@container (min-width: 760px) {
				.stage {
					grid-template-columns: 240px 1fr 400px;
					grid-template-areas: 'profile terminal built' 'product terminal built' 'page page page';
					gap: 0.9rem 0.75rem;
				}
			}

			svg {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
			}

			.source {
				grid-area: profile;
			}

			.source[data-file='product'] {
				grid-area: product;
			}

			.terminal {
				grid-area: terminal;
				width: min(100%, 200px);
			}

			.built {
				grid-area: built;
				position: relative;
				width: 100%;
			}

			.page {
				grid-area: page;
				display: grid;
				grid-template-columns: repeat(2, minmax(0, 280px));
				justify-content: center;
				gap: 0.6rem;
				width: 100%;
				margin-top: 0.4rem;
			}

			button {
				display: block;
				padding: 0;
				border: 0;
				background: none;
				color: var(--ink);
				font: inherit;
				cursor: pointer;
				touch-action: manipulation;
			}

			button:disabled {
				cursor: default;
			}

			button:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 3px;
				border-radius: 8px;
			}

			.pick {
				position: absolute;
				border-radius: 6px;
			}

			.terminal:active svg {
				translate: 0 1px;
			}

			.paper {
				fill: var(--figure-sheet);
			}

			.ink {
				fill: var(--ink);
			}

			.shade {
				fill: none;
				stroke: var(--figure-hatch);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.5;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.4;
				stroke-dasharray: 1.2 1.4;
			}

			.ring {
				fill: var(--figure-ring);
				visibility: hidden;
			}

			.tab {
				font: 600 4.5px var(--font-mono);
				fill: var(--ink);
			}

			.code {
				font: 6px var(--font-mono);
				fill: var(--ink);
			}

			.code tspan,
			.class-of mark {
				font: inherit;
				font-variation-settings: inherit;
			}

			.tag {
				fill: var(--syntax-tag);
			}

			.sel {
				fill: var(--syntax-fn);
			}

			.prop {
				fill: var(--syntax-num);
			}

			.val {
				fill: var(--syntax-str);
			}

			.added {
				fill: var(--on-accent);
			}

			.wash {
				fill: var(--yellow);
				mix-blend-mode: multiply;
			}

			.slab {
				fill: var(--slab);
			}

			.on-slab {
				fill: var(--cream);
			}

			.cursor {
				fill: var(--pink);
			}

			.done {
				font: 4.5px var(--font-mono);
				fill: var(--green-soft);
			}

			.face {
				fill: gold;
			}

			.card[data-file='product'] .face {
				fill: plum;
			}

			.on-card {
				fill: var(--on-accent);
			}

			.on-card.hatch {
				fill: none;
				stroke: var(--on-accent);
				stroke-width: 0.3;
				stroke-linecap: round;
				opacity: 0.6;
			}

			.name,
			.detail {
				font: 700 6.75px 'Shantell Sans', system-ui, sans-serif;
				fill: var(--on-accent);
			}

			.detail {
				font-weight: 400;
				font-size: 6px;
			}

			.class-of {
				display: block;
				margin-top: 0.35rem;
				font: 0.72rem var(--font-mono);
				color: var(--ink);
				white-space: nowrap;
				background: none;
			}

			.class-of mark {
				padding: 0 0.15em;
				border-radius: 3px;
				background: var(--yellow);
				color: var(--on-accent);
			}

			@container (min-width: 760px) {
				.class-of {
					font-size: 0.85rem;
				}
			}

			.tab,
			.code,
			.done,
			.class-of {
				font-variation-settings: 'MONO' 1, 'CASL' 1;
			}

			.built-css[data-view='source'] .line,
			.built-css[data-view='source'] .made,
			.built-css[data-view='source'] .class-of,
			.built-css[data-view='source'] .done {
				visibility: hidden;
			}

			.built-css:not([data-view='source']) .card .pencil {
				opacity: 0;
			}

			.line {
				transform-box: fill-box;
				transform-origin: 0 0;
			}

			.built-css[data-view='profile'] :is(.source, .line)[data-file='product'],
			.built-css[data-view='product'] :is(.source, .line)[data-file='profile'] {
				opacity: 0.35;
				filter: grayscale(1);
			}

			.built-css[data-view='profile'] [data-file='profile'] .ring,
			.built-css[data-view='product'] [data-file='product'] .ring {
				visibility: visible;
			}

			@media (prefers-reduced-motion: no-preference) {
				[data-file] {
					transition: opacity 150ms ease-out;
				}
			}

			html.dark .built-css .wash {
				mix-blend-mode: normal;
			}

			.sr {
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
