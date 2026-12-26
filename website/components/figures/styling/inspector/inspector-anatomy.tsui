// The shop page above the browser's element inspector: pick a card and the inspector shows its added class and the one rule that reaches it, with the file that rule came from.
import { computed, state } from '@markless/core';
import { COLOURS, describePick, FILES, LINE, OPENED, RESET, SHUT } from './model.ts';
import type { File, Pick } from './model.ts';
import { art } from './inspector.art.ts';
import { THINGS } from '../../../docs/sound.ts';

const [profileCard, productCard] = art.page.cards;
const [mainRow, profileRow, productRow, endRow] = art.panes.rows;
const PAGE = '0 0 ' + art.page.width + ' ' + art.page.height;
const PANE = '0 0 ' + art.panes.width + ' ' + art.panes.height;

export default function InspectorAnatomy() @{
	let picked = state<Pick>('none');
	let isOpen = state(false);
	let beat = state(0);
	let said = state('');
	const shown = computed((): File => (picked === 'none' ? 'profile' : picked));
	const scope = computed(() => art.scopes[shown]);
	const rowTab = computed(() => (isOpen ? '0' : '-1'));

	<figure
		class="anatomy inspector"
		data-picked={picked}
		data-tree={isOpen ? 'open' : 'shut'}
		data-beat={beat % 2 ? 'odd' : 'even'}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			picked = 'none';
			isOpen = false;
			said = RESET;
		}}
	>
		<svg class="page" viewBox={PAGE} role="group" aria-label="A shop page with a profile card and a product card">
			<g aria-hidden="true">
				<path class="pencil" d={art.page.sheet.guides} />
				<path class="shade" d={art.page.sheet.shadow} />
				<path class="sheet" d={art.page.sheet.body} />
				<path class="hatch" d={art.page.sheet.bar} />
				<path class="pill" d={art.page.sheet.pill} />
				<path class="ink" d={art.page.sheet.ink} />
			</g>

			<g
				class="card profile"
				data-sound={THINGS.mouseClick}
				tabindex="0"
				role="button"
				aria-label="The profile card. Press to pick it in the inspector"
				onClick={() => {
					picked = 'profile';
					isOpen = true;
					beat = beat + 1;
					said = describePick('profile', art.scopes);
				}}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					picked = 'profile';
					isOpen = true;
					beat = beat + 1;
					said = describePick('profile', art.scopes);
				}}
			>
				<path class="shade" d={profileCard?.shadow} />
				<path class="face" d={profileCard?.face} />
				<path class="paint" d={profileCard?.paint} />
				<path class="skin" d={profileCard?.fill} />
				<path class="on-card" d={profileCard?.dark} />
				<path class="on-card" d={profileCard?.solid} />
				<path class="on-card-hatch" d={profileCard?.tone} />
				<path class="on-card" d={profileCard?.ink} />
				<path class="ink" d={profileCard?.edge} />
				<text class="title" x={profileCard?.title[0]} y={profileCard?.title[1]}>Mira Holt</text>
				<path class="ring" d={profileCard?.ring} />
			</g>

			<g
				class="card product"
				data-sound={THINGS.mouseClick}
				tabindex="0"
				role="button"
				aria-label="The product card. Press to pick it in the inspector"
				onClick={() => {
					picked = 'product';
					isOpen = true;
					beat = beat + 1;
					said = describePick('product', art.scopes);
				}}
				onKeyDown={(event) => {
					if (event.key !== 'Enter' && event.key !== ' ') return;
					event.preventDefault();
					picked = 'product';
					isOpen = true;
					beat = beat + 1;
					said = describePick('product', art.scopes);
				}}
			>
				<path class="shade" d={productCard?.shadow} />
				<path class="face" d={productCard?.face} />
				<path class="paint" d={productCard?.paint} />
				<path class="skin" d={productCard?.fill} />
				<path class="on-card" d={productCard?.solid} />
				<path class="on-card-hatch" d={productCard?.tone} />
				<path class="on-card" d={productCard?.ink} />
				<path class="ink" d={productCard?.edge} />
				<text class="title" x={productCard?.title[0]} y={productCard?.title[1]}>Teapot</text>
				<text class="price" x={productCard?.price[0]} y={productCard?.price[1]}>$24</text>
				<path class="ring" d={productCard?.ring} />
			</g>
		</svg>

		<div class="panes">
			<svg class="pane elements" viewBox={PANE} role="group" aria-label="The inspector's elements tree">
				<g aria-hidden="true">
					<path class="pencil" d={art.panes.elements.guides} />
					<path class="shade" d={art.panes.elements.shadow} />
					<path class="sheet" d={art.panes.elements.body} />
					<path class="hatch" d={art.panes.elements.bar} />
					<path class="ink" d={art.panes.elements.ink} />
				</g>

				<g
					class="row main"
					data-sound={THINGS.mouseClick}
					tabindex="0"
					role="button"
					aria-expanded={isOpen ? 'true' : 'false'}
					aria-label="The main element. Press to open or close it"
					onClick={() => {
						isOpen = !isOpen;
						picked = 'none';
						said = isOpen ? OPENED : SHUT;
					}}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						isOpen = !isOpen;
						picked = 'none';
						said = isOpen ? OPENED : SHUT;
					}}
				>
					<path class="hit" d={mainRow?.hit} />
					<path class="caret shut" d={art.panes.caret.shut} />
					<path class="caret open" d={art.panes.caret.open} />
					<text class="code shut" x={art.panes.indent[0]} y={mainRow?.y}>
						<tspan class="punct">{'<'}</tspan>
						<tspan class="tag">main</tspan>
						<tspan class="punct">{'>…</'}</tspan>
						<tspan class="tag">main</tspan>
						<tspan class="punct">{'>'}</tspan>
					</text>
					<text class="code open" x={art.panes.indent[0]} y={mainRow?.y}>
						<tspan class="punct">{'<'}</tspan>
						<tspan class="tag">main</tspan>
						<tspan class="punct">{'>'}</tspan>
					</text>
				</g>

				<g
					class="row profile"
					data-sound={THINGS.mouseClick}
					tabindex={rowTab}
					role="button"
					aria-label="The profile card's div. Press to pick it"
					onClick={() => {
						picked = 'profile';
						beat = beat + 1;
						said = describePick('profile', art.scopes);
					}}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						picked = 'profile';
						beat = beat + 1;
						said = describePick('profile', art.scopes);
					}}
				>
					<path class="band" d={profileRow?.band} />
					<path class="hit" d={profileRow?.hit} />
					<text class="code" x={art.panes.indent[1]} y={profileRow?.y}>
						<tspan class="punct">{'<'}</tspan>
						<tspan class="tag">div</tspan>
						<tspan class="attr">{' class'}</tspan>
						<tspan class="punct">="</tspan>
						<tspan class="str">{'card '}</tspan>
						<tspan class="added">{art.scopes.profile}</tspan>
						<tspan class="punct">{'">…</'}</tspan>
						<tspan class="tag">div</tspan>
						<tspan class="punct">{'>'}</tspan>
					</text>
				</g>

				<g
					class="row product"
					data-sound={THINGS.mouseClick}
					tabindex={rowTab}
					role="button"
					aria-label="The product card's div. Press to pick it"
					onClick={() => {
						picked = 'product';
						beat = beat + 1;
						said = describePick('product', art.scopes);
					}}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						picked = 'product';
						beat = beat + 1;
						said = describePick('product', art.scopes);
					}}
				>
					<path class="band" d={productRow?.band} />
					<path class="hit" d={productRow?.hit} />
					<text class="code" x={art.panes.indent[1]} y={productRow?.y}>
						<tspan class="punct">{'<'}</tspan>
						<tspan class="tag">div</tspan>
						<tspan class="attr">{' class'}</tspan>
						<tspan class="punct">="</tspan>
						<tspan class="str">{'card '}</tspan>
						<tspan class="added">{art.scopes.product}</tspan>
						<tspan class="punct">{'">…</'}</tspan>
						<tspan class="tag">div</tspan>
						<tspan class="punct">{'>'}</tspan>
					</text>
				</g>

				<text class="code row-end" x={art.panes.indent[0]} y={endRow?.y} aria-hidden="true">
					<tspan class="punct">{'</'}</tspan>
					<tspan class="tag">main</tspan>
					<tspan class="punct">{'>'}</tspan>
				</text>
			</svg>

			<svg class="pane styles" viewBox={PANE} role="group" aria-label="The inspector's rules for the picked element">
				<g aria-hidden="true">
					<path class="pencil" d={art.panes.styles.guides} />
					<path class="shade" d={art.panes.styles.shadow} />
					<path class="sheet" d={art.panes.styles.body} />
					<path class="hatch" d={art.panes.styles.bar} />
					<path class="field" d={art.panes.styles.field} />
					<path class="ink" d={art.panes.styles.ink} />
				</g>

				<g class="rule" aria-hidden="true">
					<text class="code" x={art.panes.rule.x[0]} y={art.panes.rule.y[0]}>
						<tspan class="selector">.card</tspan>
						<tspan class="added">{'.' + scope}</tspan>
						{' {'}
					</text>
					<text class="code source" x={art.panes.rule.sourceX} y={art.panes.rule.y[0]}>{FILES[shown] + ':' + LINE}</text>
					<text class="code prop" x={art.panes.rule.x[1]} y={art.panes.rule.y[1]}>background:</text>
					<path class="chip" d={art.panes.rule.chip.fill} />
					<path class="ink" d={art.panes.rule.chip.ink} />
					<text class="code value" x={art.panes.rule.valueX} y={art.panes.rule.y[1]}>{COLOURS[shown] + ';'}</text>
					<text class="code" x={art.panes.rule.x[0]} y={art.panes.rule.y[2]}>{'}'}</text>
				</g>
			</svg>
		</div>

		<figcaption class="sr">
			A shop page with a profile card and a product card, and below it the browser's element inspector: an elements tree on the left and the rules for the picked element on the right. Both cards
			have the class card. Press a card, or its row in the tree, to pick it: the inspector shows the class Markless added to that card and the one rule that reaches it, with the file it came from.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.inspector {
				margin: var(--space-m) 0;
				container: inspector / inline-size;
			}

			.panes {
				display: grid;
				grid-template-columns: 1fr 1fr;
				gap: 0 2%;
				margin-top: 2%;
			}

			.page,
			.pane {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				-webkit-user-select: none;
			}

			.ink {
				fill: var(--ink);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.pill,
			.field {
				fill: color-mix(in oklch, var(--figure-sheet) 60%, var(--paper));
			}

			.hatch,
			.shade,
			.on-card-hatch {
				fill: none;
				stroke: var(--ink);
				stroke-width: 0.35;
				stroke-linecap: round;
				opacity: 0.55;
			}

			.shade {
				stroke: var(--figure-hatch);
				opacity: 0.7;
			}

			.pencil {
				fill: none;
				stroke: var(--pencil);
				stroke-width: 0.4;
				stroke-dasharray: 1.2 1.6;
			}

			.code {
				font-family: var(--font-mono);
				font-size: 12px;
				fill: var(--ink);
			}

			.punct {
				opacity: 0.7;
			}

			.tag {
				fill: var(--syntax-tag);
			}

			.attr {
				fill: var(--syntax-fn);
			}

			.str {
				fill: var(--syntax-str);
			}

			.selector {
				fill: var(--syntax-fn);
				font-weight: 700;
			}

			.prop {
				fill: var(--syntax-num);
			}

			.value {
				fill: var(--syntax-str);
				font-weight: 700;
			}

			.added {
				fill: var(--figure-ring);
				font-weight: 700;
			}

			.source {
				text-anchor: end;
				text-decoration: underline;
				opacity: 0.8;
			}

			.card,
			.row {
				cursor: pointer;
				outline: none;
			}

			.face {
				fill: var(--figure-sheet);
			}

			.profile {
				--paint: var(--pink);
			}

			.product {
				--paint: var(--yellow);
			}

			.paint {
				fill: color-mix(in oklch, var(--paint) 70%, var(--cream));
			}

			.skin {
				fill: color-mix(in oklch, var(--cream) 50%, white);
			}

			.on-card {
				fill: var(--on-accent);
			}

			.on-card-hatch {
				stroke: var(--on-accent);
			}

			.title,
			.price {
				fill: var(--on-accent);
				font-family: 'Shantell Sans', 'Shantell Sans fallback', system-ui, sans-serif;
				font-size: 22px;
				font-weight: 700;
			}

			.price {
				font-size: 24px;
				text-anchor: middle;
			}

			.ring {
				fill: var(--figure-ring);
				visibility: hidden;
			}

			.inspector[data-picked='profile'] .card.profile .ring,
			.inspector[data-picked='product'] .card.product .ring,
			.card:focus-visible .ring {
				visibility: visible;
			}

			.card:focus-visible .ring {
				opacity: 0.5;
			}

			.inspector[data-picked='profile'] .card.profile:focus-visible .ring,
			.inspector[data-picked='product'] .card.product:focus-visible .ring {
				opacity: 1;
			}

			.hit {
				fill: transparent;
			}

			.row:focus-visible .hit {
				stroke: var(--ink);
				stroke-width: 0.8;
				stroke-dasharray: 2 2;
			}

			.band {
				fill: color-mix(in oklch, var(--yellow) 70%, var(--cream));
				visibility: hidden;
			}

			.inspector[data-picked='profile'] .row.profile .band,
			.inspector[data-picked='product'] .row.product .band {
				visibility: visible;
			}

			.inspector[data-picked='profile'] .row.profile :is(.code, .punct, .tag, .attr, .str),
			.inspector[data-picked='product'] .row.product :is(.code, .punct, .tag, .attr, .str) {
				fill: var(--on-accent);
			}

			.inspector[data-picked='profile'] .row.profile .added,
			.inspector[data-picked='product'] .row.product .added {
				fill: color-mix(in oklch, var(--figure-ring) 45%, var(--on-accent));
			}

			.caret {
				fill: var(--ink);
			}

			.inspector[data-tree='shut'] :is(.caret.open, .code.open, .row.profile, .row.product, .row-end),
			.inspector[data-tree='open'] :is(.caret.shut, .code.shut) {
				visibility: hidden;
			}

			.inspector[data-picked='none'] .rule {
				visibility: hidden;
			}

			.chip {
				fill: color-mix(in oklch, var(--paint) 80%, var(--cream));
			}

			.inspector[data-picked='profile'] .styles {
				--paint: var(--pink);
			}

			.inspector[data-picked='product'] .styles {
				--paint: var(--yellow);
			}

			@container inspector (max-width: 560px) {
				.panes {
					grid-template-columns: 1fr;
					gap: 0;
				}
			}

			html.dark .face {
				fill: var(--raised);
			}

			@media (prefers-reduced-motion: no-preference) {
				.inspector[data-beat='odd']:not([data-picked='none']) :is(.rule, .band, .ring) {
					animation: inspector-show-a 180ms ease-out;
				}

				.inspector[data-beat='even']:not([data-picked='none']) :is(.rule, .band, .ring) {
					animation: inspector-show-b 180ms ease-out;
				}
			}

			@keyframes inspector-show-a {
				from {
					opacity: 0;
				}
				to {
					opacity: 1;
				}
			}

			@keyframes inspector-show-b {
				from {
					opacity: 0;
				}
				to {
					opacity: 1;
				}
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
