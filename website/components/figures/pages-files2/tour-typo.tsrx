// A comedian's site whose tour file is misspelled: fix the file name, and /tour, the address on every poster, answers.
import { computed, element, state } from '@markless/core';
import * as tour from './tour-typo.ts';

export default function TourTypo() @{
	let name = state(tour.TYPO);
	const field = element<HTMLInputElement>();
	const shown = computed(() => tour.shown(name));
	const answers = computed(() => tour.answers(name));
	const said = computed(() => tour.say(name));

	<figure
		class="pages-run tour-typo"
		data-view={shown.view}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			name = tour.TYPO;
			field.value = tour.TYPO;
		}}
	>
		<div class="editor">
			<p class="head">Files</p>
			<ul class="tree">
				<li class="folder">pages</li>
				<li class="file">404.tsrx</li>
				<li class="file">index.tsrx</li>
				<li class="file">tickets.tsrx</li>
				<li class="file renamed">
					<input
						class="name"
						type="text"
						el={field}
						value={tour.TYPO}
						size="8"
						spellcheck="false"
						autocomplete="off"
						aria-label="File name. Fix the spelling."
						onInput={(event) => {
							if (!(event.target instanceof HTMLInputElement)) return;
							name = tour.cleaned(event.target.value);
						}}
					/>
					<span>.tsrx</span>
				</li>
			</ul>
			<p class="answers">
				<b>{name}.tsrx</b> {answers}
			</p>
		</div>

		<div class="browser">
			<p class="bar">
				<span class="host">dee-ray.example</span>
				<b>/tour</b>
			</p>
			<div class="page">
				<p class="title tour">Dee Ray: Live, Mostly</p>
				<p class="dates tour">Leeds, Fri · Oslo, Sat · Lima, Sun</p>
				<p class="title lost">Not found</p>
				<p class="title taken">That name is taken</p>
				<p class="title error">The build stopped</p>
				<p class="why error">{shown.error}</p>
				<i class="picture" />
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of an editor's file panel beside a browser. The browser is at /tour, the address on every poster for a comedian's tour, and shows Not found. In pages, the tour's file is misspelled tuor.tsrx. Fix the file name: once it is tour.tsrx, /tour shows the tour dates. Escape puts the typo back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.tour-typo {
				display: flex;
				flex-wrap: wrap;
				gap: var(--space-s);
				align-items: start;
				justify-content: center;
				margin: var(--space-m) auto;
				max-width: 680px;
				font-family: 'Shantell Sans', sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.tour-typo .editor,
			.tour-typo .browser {
				position: relative;
				container-type: inline-size;
				background: 0 0 / 100% 100% no-repeat;
			}

			.tour-typo .editor {
				--u: calc(100cqw / 120);
				flex: 1 1 200px;
				max-width: 250px;
				aspect-ratio: 120 / 150;
				background-image: url(/examples/ink/pages-files2-editor.svg);
			}

			.tour-typo .browser {
				--u: calc(100cqw / 200);
				flex: 2 1 320px;
				aspect-ratio: 200 / 150;
				background-image: url(/examples/ink/pages-files2-browser.svg);
			}

			.tour-typo .head {
				position: absolute;
				top: calc(4 * var(--u));
				left: calc(9 * var(--u));
				margin: 0;
				font-size: calc(8 * var(--u));
				font-weight: 700;
			}

			.tour-typo .tree {
				position: absolute;
				top: calc(20 * var(--u));
				left: calc(6 * var(--u));
				right: calc(6 * var(--u));
				margin: 0;
				padding: 0;
				list-style: none;
				font: calc(7.4 * var(--u)) / calc(15 * var(--u)) var(--font-mono);
			}

			.tour-typo .tree li {
				display: flex;
				align-items: center;
				padding-left: calc(21 * var(--u));
				background: no-repeat url(/examples/ink/pages-run-file.svg);
				background-size: calc(8 * var(--u)) auto;
				background-position: calc(10 * var(--u)) 50%;
				white-space: nowrap;
			}

			.tour-typo .tree .folder {
				padding-left: calc(12 * var(--u));
				background-image: url(/examples/ink/pages-run-folder-open.svg);
				background-size: calc(10 * var(--u)) auto;
				background-position: 0 50%;
				font-weight: 700;
			}

			.tour-typo .renamed {
				font-weight: 700;
			}

			.tour-typo .name {
				width: 6.5ch;
				padding: 0 calc(1 * var(--u));
				border: 0;
				border-bottom: 2px dashed;
				background: none;
				color: inherit;
				font: inherit;
				text-align: left;
				user-select: text;
				-webkit-user-select: text;
				cursor: text;
			}

			.tour-typo .name:focus-visible {
				outline: 2px dashed;
				outline-offset: 2px;
			}

			.tour-typo .answers {
				position: absolute;
				left: calc(8 * var(--u));
				right: calc(8 * var(--u));
				bottom: calc(8 * var(--u));
				margin: 0;
				padding: calc(2 * var(--u)) calc(4 * var(--u));
				background: 0 0 / 100% 100% no-repeat url(/examples/ink/pages-run-wash.svg);
				color: var(--on-accent);
				font: calc(6.4 * var(--u)) / 1.3 var(--font-mono);
			}

			.tour-typo .bar {
				position: absolute;
				top: calc(6.5 * var(--u));
				left: calc(37 * var(--u));
				width: calc(136 * var(--u));
				height: calc(11 * var(--u));
				display: flex;
				align-items: center;
				margin: 0;
				font: calc(6.6 * var(--u)) var(--font-mono);
				white-space: nowrap;
				overflow: hidden;
			}

			.tour-typo .host {
				opacity: 0.7;
			}

			.tour-typo .page {
				position: absolute;
				inset: calc(26 * var(--u)) calc(10 * var(--u)) calc(10 * var(--u));
				text-align: center;
			}

			.tour-typo .page p {
				display: none;
				margin: 0 0 calc(4 * var(--u));
			}

			.tour-typo .title {
				font-size: calc(13 * var(--u));
				font-weight: 700;
			}

			.tour-typo .dates,
			.tour-typo .why {
				font-size: calc(7.5 * var(--u));
			}

			.tour-typo .why {
				font-family: var(--font-mono);
				color: var(--figure-error);
			}

			.tour-typo[data-view='tour'] .tour,
			.tour-typo[data-view='lost'] .lost,
			.tour-typo[data-view='taken'] .taken,
			.tour-typo[data-view='error'] .error {
				display: block;
			}

			.tour-typo .picture {
				display: block;
				width: calc(64 * var(--u));
				aspect-ratio: 60 / 56;
				margin: 0 auto;
				background: 50% 50% / contain no-repeat;
			}

			.tour-typo[data-view='tour'] .picture {
				background-image: url(/examples/ink/pages-files2-mic.svg);
			}

			.tour-typo:is([data-view='lost'], [data-view='taken']) .picture {
				background-image: url(/examples/ink/pages-run-not-found.svg);
			}

			.pages-run .sr {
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
