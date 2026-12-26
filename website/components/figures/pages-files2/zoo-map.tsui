// The zoo's file panel beside a browser: type an address, and the router's matcher lights the file that answers it.
import { computed, element, state } from '@markless/core';
import * as zoo from './zoo.ts';

export default function ZooMap() @{
	let typed = state(zoo.START);
	const field = element<HTMLInputElement>();
	const file = computed(() => zoo.fileFor(typed));
	const folder = computed(() => zoo.folderOf(file));
	const page = computed(() => zoo.pageOf(file));
	const said = computed(() => zoo.say(typed, file));

	<figure
		class="pages-run zoo-map"
		data-picture={page.picture}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			typed = zoo.START;
			field.value = zoo.START;
		}}
	>
		<div class="editor">
			<p class="head">Files</p>
			<ul class="tree">
				@for (const row of zoo.TREE; key row.id) {
					<li
						class={row.file ? 'row file' : 'row folder'}
						style={'--depth:' + row.depth}
						data-lit={row.id === file || row.id === folder ? 'yes' : 'no'}
					>
						{row.label}
					</li>
				}
			</ul>
		</div>

		<div class="browser">
			<label class="bar">
				<span class="host">zoo.example</span>
				<input
					class="address"
					type="text"
					el={field}
					value={zoo.START}
					spellcheck="false"
					autocomplete="off"
					aria-label="Address. Type a path, such as /animals/lions."
					onInput={(event) => {
						if (!(event.target instanceof HTMLInputElement)) return;
						typed = event.target.value;
					}}
				/>
			</label>
			<div class="page">
				<p class="title">{page.title}</p>
				<i class="picture" />
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of an editor's file panel beside a browser. The panel lists pages, with an animals folder holding giraffes, index, lions and penguins, then 404, index and visit. Type an address in the browser: the file that answers it lights up, and the browser shows that page. Escape goes back to /animals/penguins.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.zoo-map {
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

			.zoo-map .editor,
			.zoo-map .browser {
				position: relative;
				container-type: inline-size;
				background: 0 0 / 100% 100% no-repeat;
			}

			.zoo-map .editor {
				--u: calc(100cqw / 120);
				flex: 1 1 200px;
				max-width: 250px;
				aspect-ratio: 120 / 150;
				background-image: url(/examples/ink/pages-files2-editor.svg);
			}

			.zoo-map .browser {
				--u: calc(100cqw / 200);
				flex: 2 1 320px;
				aspect-ratio: 200 / 150;
				background-image: url(/examples/ink/pages-files2-browser.svg);
			}

			.zoo-map .head {
				position: absolute;
				top: calc(4 * var(--u));
				left: calc(9 * var(--u));
				margin: 0;
				font-size: calc(8 * var(--u));
				font-weight: 700;
			}

			.zoo-map .tree {
				position: absolute;
				top: calc(20 * var(--u));
				left: calc(6 * var(--u));
				right: calc(6 * var(--u));
				margin: 0;
				padding: 0;
				list-style: none;
				font: calc(7.4 * var(--u)) / calc(13 * var(--u)) var(--font-mono);
			}

			.zoo-map .row {
				padding-left: calc((var(--depth) * 9 + 12) * var(--u));
				background: no-repeat;
				background-image: url(/examples/ink/pages-run-file.svg);
				background-size: calc(8 * var(--u)) auto;
				background-position: calc((var(--depth) * 9 + 1) * var(--u)) 50%;
				white-space: nowrap;
			}

			.zoo-map .folder {
				background-image: url(/examples/ink/pages-run-folder-open.svg);
				background-size: calc(10 * var(--u)) auto;
			}

			.zoo-map .file[data-lit='yes'] {
				background-image:
					url(/examples/ink/pages-run-file.svg),
					url(/examples/ink/pages-run-wash.svg);
				background-size: calc(8 * var(--u)) auto, 100% 100%;
				background-position: calc((var(--depth) * 9 + 1) * var(--u)) 50%, 0 0;
				color: var(--on-accent);
				font-weight: 700;
			}

			.zoo-map .folder[data-lit='yes'] {
				font-weight: 700;
			}

			.zoo-map .bar {
				position: absolute;
				top: calc(6.5 * var(--u));
				left: calc(37 * var(--u));
				width: calc(136 * var(--u));
				height: calc(11 * var(--u));
				display: flex;
				align-items: center;
				font: calc(6.6 * var(--u)) var(--font-mono);
			}

			.zoo-map .host {
				opacity: 0.7;
			}

			.zoo-map .address {
				flex: 1;
				min-width: 0;
				padding: 0;
				border: 0;
				background: none;
				color: inherit;
				font: inherit;
				font-weight: 700;
				outline: none;
				user-select: text;
				-webkit-user-select: text;
			}

			.zoo-map .bar:focus-within {
				outline: 2px dashed;
				outline-offset: calc(2 * var(--u));
				border-radius: calc(5 * var(--u));
			}

			.zoo-map .page {
				position: absolute;
				inset: calc(24 * var(--u)) calc(8 * var(--u)) calc(8 * var(--u));
				display: flex;
				flex-direction: column;
				align-items: center;
			}

			.zoo-map .title {
				margin: calc(4 * var(--u)) 0;
				font-size: calc(13 * var(--u));
				font-weight: 700;
				text-align: center;
			}

			.zoo-map .picture {
				width: calc(80 * var(--u));
				aspect-ratio: 60 / 56;
				background: 50% 50% / contain no-repeat;
			}

			.zoo-map[data-picture='giraffe'] .picture {
				background-image: url(/examples/ink/pages-files2-giraffe.svg);
			}

			.zoo-map[data-picture='lion'] .picture {
				background-image: url(/examples/ink/pages-files2-lion.svg);
			}

			.zoo-map[data-picture='penguin'] .picture {
				background-image: url(/examples/ink/pages-files2-penguin.svg);
			}

			.zoo-map[data-picture='lost'] .picture {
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
