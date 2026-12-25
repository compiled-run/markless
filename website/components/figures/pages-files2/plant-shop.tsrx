// The plant shop's files: drag one between components/ and pages/, and the router's matcher makes it a page or not.
import { computed, element, state } from '@markless/core';
import * as shop from './plant-shop.ts';

export default function PlantShop() @{
	let files = state(shop.START);
	let address = state('/');
	let last = state('');
	let grab = state('');
	let startY = state(0);
	let dy = state(0);
	const pagesHead = element<HTMLLIElement>();
	const shown = computed(() => shop.view(files, address));
	const title = computed(() => shop.titleOf(shown));
	const said = computed(() => (last ? shop.say(files, last) : ''));

	function move(name: string) {
		files = shop.moved(files, name);
		last = name;
		if (shop.folderOf(files, name) === 'pages') address = shop.opened(name);
	}

	<figure
		class="pages-run plant-shop"
		data-shown={shown}
		onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			files = shop.START;
			address = '/';
			last = '';
		}}
		onPointerMove={(event) => {
			if (!grab) return;
			dy = event.clientY - startY;
		}}
		onPointerUp={(event) => {
			if (!grab) return;
			const name = grab;
			const pressed = Math.abs(dy) < 6;
			const to = shop.dropFolder(event.clientY, pagesHead.getBoundingClientRect().top);
			grab = '';
			dy = 0;
			if (pressed || to !== shop.folderOf(files, name)) move(name);
		}}
		onPointerLeave={() => {
			grab = '';
			dy = 0;
		}}
	>
		<div class="editor">
			<p class="head">Files</p>
			<ul class="tree">
				<li class="folder top">components</li>
				<li class="folder top pages-head" el={pagesHead}>pages</li>
				<li class="file fixed">404.tsrx</li>
				@for (const file of files; key file.name) {
					<li
						class="file"
						role="button"
						tabindex="0"
						aria-label={'Move ' + file.name + ' to the other folder'}
						data-folder={file.folder}
						data-last={file.name === last ? 'yes' : 'no'}
						data-held={file.name === grab ? 'yes' : 'no'}
						style={file.name === grab ? '--dy:' + dy + 'px' : '--dy:0px'}
						onPointerDown={(event) => {
							event.preventDefault();
							grab = file.name;
							startY = event.clientY;
							dy = 0;
						}}
						onKeyDown={(event) => {
							if (event.key !== 'Enter' && event.key !== ' ') return;
							event.preventDefault();
							move(file.name);
						}}
					>
						{file.name}
					</li>
				}
			</ul>
		</div>

		<div class="browser">
			<p class="bar">
				<span class="host">fern-and-co.example</span>
				<b>{address}</b>
			</p>
			<div class="page">
				<p class="nav">Home · Plants · Visit us</p>
				<p class="title">{title}</p>
				<i class="picture" />
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of an editor's file panel beside a browser, for a plant shop. components holds navbar.tsrx and plant-card.tsrx; pages holds 404.tsrx, index.tsrx and plants.tsrx. Drag a file into the other folder, or press it: a file that lands in pages is a page at once, and the browser opens its address. Escape puts every file back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.plant-shop {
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

			.plant-shop .editor,
			.plant-shop .browser {
				position: relative;
				container-type: inline-size;
				background: 0 0 / 100% 100% no-repeat;
			}

			.plant-shop .editor {
				--u: calc(100cqw / 120);
				flex: 1 1 200px;
				max-width: 250px;
				aspect-ratio: 120 / 150;
				background-image: url(/examples/ink/pages-files2-editor.svg);
			}

			.plant-shop .browser {
				--u: calc(100cqw / 200);
				flex: 2 1 320px;
				aspect-ratio: 200 / 150;
				background-image: url(/examples/ink/pages-files2-browser.svg);
			}

			.plant-shop .head {
				position: absolute;
				top: calc(4 * var(--u));
				left: calc(9 * var(--u));
				margin: 0;
				font-size: calc(8 * var(--u));
				font-weight: 700;
			}

			.plant-shop .tree {
				position: absolute;
				top: calc(20 * var(--u));
				left: calc(6 * var(--u));
				right: calc(6 * var(--u));
				display: flex;
				flex-direction: column;
				margin: 0;
				padding: 0;
				list-style: none;
				font: calc(7.4 * var(--u)) / calc(14 * var(--u)) var(--font-mono);
			}

			.plant-shop .tree li {
				padding-left: calc(21 * var(--u));
				background: no-repeat url(/examples/ink/pages-run-file.svg);
				background-size: calc(8 * var(--u)) auto;
				background-position: calc(10 * var(--u)) 50%;
				white-space: nowrap;
			}

			.plant-shop .tree .folder {
				order: 0;
				padding-left: calc(12 * var(--u));
				background-image: url(/examples/ink/pages-run-folder-open.svg);
				background-size: calc(10 * var(--u)) auto;
				background-position: 0 50%;
				font-weight: 700;
			}

			.plant-shop .tree .pages-head {
				order: 2;
				margin-top: calc(4 * var(--u));
			}

			.plant-shop .file[data-folder='components'] {
				order: 1;
			}

			.plant-shop .file[data-folder='pages'],
			.plant-shop .fixed {
				order: 3;
			}

			.plant-shop .file[role='button'] {
				position: relative;
				translate: 0 var(--dy);
				border-radius: calc(3 * var(--u));
				cursor: grab;
				touch-action: none;
			}

			.plant-shop .file[data-held='yes'] {
				z-index: 1;
				cursor: grabbing;
				outline: 2px solid;
				background-color: var(--paper);
			}

			.plant-shop .file[data-last='yes'] {
				background-image:
					url(/examples/ink/pages-run-file.svg),
					url(/examples/ink/pages-run-wash.svg);
				background-size: calc(8 * var(--u)) auto, 100% 100%;
				background-position: calc(10 * var(--u)) 50%, 0 0;
				color: var(--on-accent);
				font-weight: 700;
			}

			.plant-shop .file:focus-visible {
				outline: 2px dashed;
				outline-offset: 1px;
			}

			.plant-shop .bar {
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

			.plant-shop .host {
				opacity: 0.7;
			}

			.plant-shop .page {
				position: absolute;
				inset: calc(26 * var(--u)) calc(10 * var(--u)) calc(10 * var(--u));
			}

			.plant-shop .nav {
				display: none;
				margin: 0;
				padding: calc(3 * var(--u)) calc(6 * var(--u));
				background: 0 0 / 100% 100% no-repeat url(/examples/ink/pages-files2-navbar.svg);
				color: var(--on-accent);
				font-size: calc(7.5 * var(--u));
				font-weight: 700;
			}

			.plant-shop[data-shown='navbar'] .nav {
				display: block;
			}

			.plant-shop .title {
				margin: calc(4 * var(--u)) 0;
				font-size: calc(13 * var(--u));
				font-weight: 700;
				text-align: center;
			}

			.plant-shop .picture {
				display: block;
				width: calc(60 * var(--u));
				aspect-ratio: 40 / 60;
				margin: 0 auto;
				background: 50% 50% / contain no-repeat;
			}

			.plant-shop:is([data-shown='home'], [data-shown='plants'], [data-shown='card']) .picture {
				background-image: url(/examples/ink/pages-files2-fern.svg);
			}

			.plant-shop[data-shown='card'] .picture {
				width: calc(36 * var(--u));
			}

			.plant-shop[data-shown='lost'] .picture {
				aspect-ratio: 60 / 52;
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
