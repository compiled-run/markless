// profile.tsrx and product.tsrx both write .card; press the colour in one file's rule and only that file's card on the page changes, because Markless ends each rule with its own file's class.
import { computed, state } from '@markless/core';
import { colourOf, describeEdit, RESET } from './model.ts';
import { art } from './two-files.art.ts';

const [profileSheet, productSheet] = art.files;
const [profileCard, productCard] = art.page.cards;
const EDITOR = '0 0 ' + (profileSheet?.width ?? 300) + ' ' + (profileSheet?.height ?? 176);
const PAGE = '0 0 ' + art.page.width + ' ' + art.page.height;

export default function TwoFilesAnatomy() @{
	let profileEdits = state(0);
	let productEdits = state(0);
	let said = state('');
	const profileColour = computed(() => colourOf('profile', profileEdits));
	const productColour = computed(() => colourOf('product', productEdits));

	<figure
		class="anatomy two-files"
		data-profile={profileColour}
		data-product={productColour}
		data-profile-seen={profileEdits > 0 ? 'yes' : 'no'}
		data-product-seen={productEdits > 0 ? 'yes' : 'no'}
		data-profile-beat={profileEdits % 2 ? 'odd' : 'even'}
		data-product-beat={productEdits % 2 ? 'odd' : 'even'}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			profileEdits = 0;
			productEdits = 0;
			said = RESET;
		}}
	>
		<div class="files">
			<svg class="editor profile" viewBox={EDITOR} role="group" aria-label="profile.tsrx, open in an editor">
				<g aria-hidden="true">
					<path class="pencil" d={profileSheet?.sheet.guides} />
					<path class="shade" d={profileSheet?.sheet.shadow} />
					<path class="sheet" d={profileSheet?.sheet.body} />
					<path class="hatch" d={profileSheet?.sheet.strip} />
					<path class="ink" d={profileSheet?.sheet.ink} />
					<text class="file-name" x={profileSheet?.sheet.name[0]} y={profileSheet?.sheet.name[1]}>profile.tsrx</text>
					<text class="gutter" x={profileSheet?.gutter} y={profileSheet?.rows[0]?.y}>3</text>
					<text class="gutter" x={profileSheet?.gutter} y={profileSheet?.rows[1]?.y}>4</text>
					<text class="gutter" x={profileSheet?.gutter} y={profileSheet?.rows[2]?.y}>5</text>
					<text class="gutter" x={profileSheet?.gutter} y={profileSheet?.rows[3]?.y}>6</text>
					<text class="code tag" x={profileSheet?.rows[0]?.x} y={profileSheet?.rows[0]?.y}>{'<style>'}</text>
					<text class="code" x={profileSheet?.rows[1]?.x} y={profileSheet?.rows[1]?.y}>
						<tspan class="selector">.card</tspan>
						<tspan class="added">{'.' + art.scopes.profile}</tspan>
						{' {'}
					</text>
					<text class="code prop" x={profileSheet?.rows[2]?.x} y={profileSheet?.rows[2]?.y}>background:</text>
					<text class="code" x={profileSheet?.rows[3]?.x} y={profileSheet?.rows[3]?.y}>{'}'}</text>
				</g>
				<g
					class="swatch"
					tabindex="0"
					role="button"
					aria-label={'background: ' + profileColour + ' in profile.tsrx. Press to change the colour'}
					onClick={() => {
						profileEdits = profileEdits + 1;
						said = describeEdit('profile', profileEdits, productEdits, art.scopes);
					}}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						profileEdits = profileEdits + 1;
						said = describeEdit('profile', profileEdits, productEdits, art.scopes);
					}}
				>
					<path class="hit" d={profileSheet?.swatch.hit} />
					<path class="focus" d={profileSheet?.swatch.ring} />
					<path class="chip" d={profileSheet?.swatch.square} />
					<path class="ink" d={profileSheet?.swatch.ink} />
					<text class="code value" x={profileSheet?.swatch.valueX} y={profileSheet?.rows[2]?.y}>{profileColour + ';'}</text>
				</g>
			</svg>

			<svg class="editor product" viewBox={EDITOR} role="group" aria-label="product.tsrx, open in an editor">
				<g aria-hidden="true">
					<path class="pencil" d={productSheet?.sheet.guides} />
					<path class="shade" d={productSheet?.sheet.shadow} />
					<path class="sheet" d={productSheet?.sheet.body} />
					<path class="hatch" d={productSheet?.sheet.strip} />
					<path class="ink" d={productSheet?.sheet.ink} />
					<text class="file-name" x={productSheet?.sheet.name[0]} y={productSheet?.sheet.name[1]}>product.tsrx</text>
					<text class="gutter" x={productSheet?.gutter} y={productSheet?.rows[0]?.y}>3</text>
					<text class="gutter" x={productSheet?.gutter} y={productSheet?.rows[1]?.y}>4</text>
					<text class="gutter" x={productSheet?.gutter} y={productSheet?.rows[2]?.y}>5</text>
					<text class="gutter" x={productSheet?.gutter} y={productSheet?.rows[3]?.y}>6</text>
					<text class="code tag" x={productSheet?.rows[0]?.x} y={productSheet?.rows[0]?.y}>{'<style>'}</text>
					<text class="code" x={productSheet?.rows[1]?.x} y={productSheet?.rows[1]?.y}>
						<tspan class="selector">.card</tspan>
						<tspan class="added">{'.' + art.scopes.product}</tspan>
						{' {'}
					</text>
					<text class="code prop" x={productSheet?.rows[2]?.x} y={productSheet?.rows[2]?.y}>background:</text>
					<text class="code" x={productSheet?.rows[3]?.x} y={productSheet?.rows[3]?.y}>{'}'}</text>
				</g>
				<g
					class="swatch"
					tabindex="0"
					role="button"
					aria-label={'background: ' + productColour + ' in product.tsrx. Press to change the colour'}
					onClick={() => {
						productEdits = productEdits + 1;
						said = describeEdit('product', productEdits, profileEdits, art.scopes);
					}}
					onKeyDown={(event) => {
						if (event.key !== 'Enter' && event.key !== ' ') return;
						event.preventDefault();
						productEdits = productEdits + 1;
						said = describeEdit('product', productEdits, profileEdits, art.scopes);
					}}
				>
					<path class="hit" d={productSheet?.swatch.hit} />
					<path class="focus" d={productSheet?.swatch.ring} />
					<path class="chip" d={productSheet?.swatch.square} />
					<path class="ink" d={productSheet?.swatch.ink} />
					<text class="code value" x={productSheet?.swatch.valueX} y={productSheet?.rows[2]?.y}>{productColour + ';'}</text>
				</g>
			</svg>
		</div>

		<svg class="page" viewBox={PAGE} aria-hidden="true">
			<path class="pencil" d={art.page.sheet.guides} />
			<path class="shade" d={art.page.sheet.shadow} />
			<path class="sheet" d={art.page.sheet.body} />
			<path class="hatch" d={art.page.sheet.bar} />
			<path class="pill" d={art.page.sheet.pill} />
			<path class="ink" d={art.page.sheet.ink} />

			<g class="card profile">
				<path class="shade" d={profileCard?.shadow} />
				<path class="face" d={profileCard?.face} />
				<path class="paint" d={profileCard?.paint} />
				<path class="paint pool" d={profileCard?.pool} />
				<path class="skin" d={profileCard?.fill} />
				<path class="on-card" d={profileCard?.dark} />
				<path class="on-card" d={profileCard?.solid} />
				<path class="on-card-hatch" d={profileCard?.tone} />
				<path class="on-card" d={profileCard?.ink} />
				<path class="ink" d={profileCard?.edge} />
				<text class="title" x={profileCard?.title[0]} y={profileCard?.title[1]}>Mira Holt</text>
				<text class="class-list" x={profileCard?.classAt[0]} y={profileCard?.classAt[1]}>
					{'class="card'}
					<tspan class="added">{' ' + art.scopes.profile}</tspan>
					{'"'}
				</text>
			</g>

			<g class="card product">
				<path class="shade" d={productCard?.shadow} />
				<path class="face" d={productCard?.face} />
				<path class="paint" d={productCard?.paint} />
				<path class="paint pool" d={productCard?.pool} />
				<path class="skin" d={productCard?.fill} />
				<path class="on-card" d={productCard?.solid} />
				<path class="on-card-hatch" d={productCard?.tone} />
				<path class="on-card" d={productCard?.ink} />
				<path class="ink" d={productCard?.edge} />
				<text class="title" x={productCard?.title[0]} y={productCard?.title[1]}>Teapot</text>
				<text class="price" x={productCard?.price[0]} y={productCard?.price[1]}>$24</text>
				<text class="class-list" x={productCard?.classAt[0]} y={productCard?.classAt[1]}>
					{'class="card'}
					<tspan class="added">{' ' + art.scopes.product}</tspan>
					{'"'}
				</text>
			</g>
		</svg>

		<figcaption class="sr">
			Two files open in an editor, profile.tsrx and product.tsrx. Each has a style block with the same rule, .card, and a background colour. Below them, a shop page shows a profile card
			and a product card. Press the colour in one file's rule to change it: only that file's card changes colour, and the class Markless added to that file's rule and to its card appears.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>
		<style>
			.two-files {
				margin: var(--space-m) 0;
				container: two-files / inline-size;
			}

			.files {
				display: grid;
				grid-template-columns: 1fr 1fr;
				gap: 0 3%;
			}

			.editor,
			.page {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				user-select: none;
				-webkit-user-select: none;
			}

			.page {
				margin-top: 2%;
			}

			.ink {
				fill: var(--ink);
			}

			.sheet {
				fill: var(--figure-sheet);
			}

			.pill {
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

			.file-name,
			.code,
			.gutter,
			.class-list {
				font-family: var(--font-mono);
				font-size: 13px;
				fill: var(--ink);
			}

			.file-name {
				font-size: 12px;
				font-weight: 700;
				text-anchor: middle;
			}

			.gutter {
				text-anchor: end;
				opacity: 0.5;
			}

			.tag {
				fill: var(--syntax-tag);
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

			.two-files[data-profile-seen='no'] .profile .added,
			.two-files[data-product-seen='no'] .product .added {
				display: none;
			}

			.two-files[data-profile='pink'] .profile {
				--paint: var(--pink);
			}

			.two-files[data-profile='plum'] .profile {
				--paint: var(--purple);
			}

			.two-files[data-profile='peachpuff'] .profile {
				--paint: color-mix(in oklch, var(--pink) 45%, var(--yellow));
			}

			.two-files[data-product='khaki'] .product {
				--paint: var(--yellow);
			}

			.two-files[data-product='palegreen'] .product {
				--paint: var(--green-soft);
			}

			.two-files[data-product='lightblue'] .product {
				--paint: color-mix(in oklch, var(--green-soft) 30%, var(--purple));
			}

			.chip {
				fill: color-mix(in oklch, var(--paint) 80%, var(--cream));
			}

			.swatch {
				cursor: pointer;
				outline: none;
			}

			.hit {
				fill: transparent;
			}

			.focus {
				fill: var(--ink);
				visibility: hidden;
			}

			.swatch:focus-visible .focus {
				visibility: visible;
			}

			.face {
				fill: var(--figure-sheet);
			}

			.paint {
				fill: color-mix(in oklch, var(--paint) 70%, var(--cream));
			}

			.pool {
				fill: var(--paint);
				opacity: 0.25;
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

			.class-list {
				font-size: 14px;
				text-anchor: middle;
			}

			@container two-files (max-width: 560px) {
				.files {
					grid-template-columns: 1fr;
					gap: 0;
				}

				.class-list {
					font-size: 19px;
				}
			}

			html.dark .face {
				fill: var(--raised);
			}

			html.dark .pool {
				opacity: 0;
			}

			@media (prefers-reduced-motion: no-preference) {
				.two-files[data-profile-beat='odd'][data-profile-seen='yes'] .profile .paint,
				.two-files[data-product-beat='odd'][data-product-seen='yes'] .product .paint {
					animation: two-files-paint-a 220ms ease-out;
				}

				.two-files[data-profile-beat='even'][data-profile-seen='yes'] .profile .paint,
				.two-files[data-product-beat='even'][data-product-seen='yes'] .product .paint {
					animation: two-files-paint-b 220ms ease-out;
				}

				.two-files[data-profile-beat='odd'][data-profile-seen='yes'] .profile :is(.chip, .value),
				.two-files[data-product-beat='odd'][data-product-seen='yes'] .product :is(.chip, .value) {
					animation: two-files-ink-a 180ms ease-out;
				}

				.two-files[data-profile-beat='even'][data-profile-seen='yes'] .profile :is(.chip, .value),
				.two-files[data-product-beat='even'][data-product-seen='yes'] .product :is(.chip, .value) {
					animation: two-files-ink-b 180ms ease-out;
				}

				.two-files[data-profile-seen='yes'] .profile .added,
				.two-files[data-product-seen='yes'] .product .added {
					animation: two-files-show 200ms ease-out;
				}
			}

			@keyframes two-files-paint-a {
				from {
					clip-path: inset(0 100% 0 0);
				}
				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes two-files-paint-b {
				from {
					clip-path: inset(0 100% 0 0);
				}
				to {
					clip-path: inset(0 0 0 0);
				}
			}

			@keyframes two-files-ink-a {
				from {
					opacity: 0;
				}
				to {
					opacity: 1;
				}
			}

			@keyframes two-files-ink-b {
				from {
					opacity: 0;
				}
				to {
					opacity: 1;
				}
			}

			@keyframes two-files-show {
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
