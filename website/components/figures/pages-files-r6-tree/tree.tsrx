// The pages folder as a file tree beside a browser window: where a file sits in pages is the address it answers, decided by the router's own matcher.
import { computed, element, state } from '@markless/core';
import * as tree from './tree.ts';
import type { Id, Place } from './tree.ts';

export default function PagesTree() @{
	let files = state<tree.File[]>([...tree.START]);
	let address = state(tree.FIRST_ADDRESS);
	let typed = state(tree.FIRST_ADDRESS);
	let picked = state<Id | ''>('hats');
	let held = state({ id: '', x: 0, y: 0, dx: 0, dy: 0, moved: false });
	let over = state('');
	let drop = state('');
	let beat = state('odd');
	let renaming = state<Id | ''>('');
	let draft = state('');
	let note = state('');
	let noteAt = state('');
	let nudge = state('');
	let said = state('');
	const scene = element<HTMLDivElement>();
	const field = element<HTMLInputElement>();
	const shown = computed(() => tree.answer(files, address));
	const arrowRow = computed(() => (shown.id === '' ? -1 : (tree.rowsOf(files).rows.get(shown.id) ?? -1)));

	function flip(kind: string) {
		drop = drop === `${kind}-a` ? `${kind}-b` : `${kind}-a`;
	}

	function go(next: string) {
		address = next;
		typed = next;
		beat = beat === 'odd' ? 'even' : 'odd';
	}

	function refuse(why: string, at: string, kept: string) {
		note = why;
		noteAt = at;
		said = `${why}, so ${kept}.`;
	}

	function open(id: Id) {
		const file = tree.fileById(files, id);
		const next = tree.addressOf(file);
		note = '';
		if (file.name === '500' && tree.isStatusPage(file)) {
			const broken = tree.brokenAddress(files);
			if (broken) go(broken);
			said = broken
				? `${tree.fileOf(file)} is the page shown when a page breaks, such as ${broken}.`
				: `${tree.fileOf(file)} is the page shown when a page breaks. No page in pages breaks now.`;
			return;
		}
		go(next || tree.strayAddress(files));
		const now = tree.answer(files, address);
		if (now.status === 500) said = `${tree.fileOf(file)} breaks, so ${next} shows ${now.id ? 'pages/500.tsrx' : 'the bare Internal Server Error'}.`;
		else
			said = next
				? `${tree.fileOf(file)} answers ${next}.`
				: `${tree.fileOf(file)} is the page for an address no file answers, such as ${address}.`;
	}

	function press(id: Id) {
		if (renaming) return;
		const file = tree.fileById(files, id);
		if (picked === id) {
			rename(id);
			return;
		}
		picked = id;
		draft = file.name;
		if (file.place !== 'loose') {
			open(id);
			return;
		}
		nudge = nudge === 'a' ? 'b' : 'a';
		said = `${file.name}.tsrx is not in pages, so no address shows it. Drag it into pages, or press it again to rename it.`;
	}

	function move(id: Id, place: Place | 'back', x: number, y: number) {
		const file = tree.fileById(files, id);
		if (place === 'back' || (place === file.place && place !== 'loose')) {
			flip('back');
			if (file.place !== 'loose') open(id);
			return;
		}
		const next = { ...file, place, x, y };
		const why = tree.refusal(files, next);
		if (why) {
			flip('back');
			refuse(why, tree.folderSpot(place), 'the file goes back');
			return;
		}
		const before = tree.addressOf(file);
		files = files.map((one) => (one.id === id ? next : one));
		picked = id;
		note = '';
		if (place === 'loose') {
			flip('out');
			if (file.place === 'loose') return;
			if (file.name === '500' && tree.isStatusPage(file)) {
				const broken = tree.brokenAddress(files);
				if (broken) go(broken);
				said = `${tree.fileOf(file)} is out of pages, so a page that breaks shows the router's bare Internal Server Error.`;
				return;
			}
			go(before || tree.strayAddress(files));
			said = before
				? `${tree.fileOf(file)} is out of pages, so ${before} no longer answers.`
				: `${tree.fileOf(file)} is out of pages, so an address no file answers shows the router's bare Not found.`;
			return;
		}
		flip('tree');
		const now = tree.addressOf(next);
		if (next.name === '500' && tree.isStatusPage(next)) {
			const broken = tree.brokenAddress(files);
			if (broken) go(broken);
			said = `${tree.fileOf(next)} now shows when a page breaks.`;
			return;
		}
		go(now || tree.strayAddress(files));
		said = now ? `${tree.fileOf(next)} now answers ${now}.` : `${tree.fileOf(next)} now shows for any address no file answers.`;
	}

	function rename(id: Id) {
		renaming = id;
		draft = tree.fileById(files, id).name;
		note = '';
		const input = field;
		input.focus();
		input.select();
	}

	function commit() {
		const id = renaming;
		if (!id) return;
		const file = tree.fileById(files, id);
		const name = draft;
		if (name && name !== file.name) {
			const next = { ...file, name };
			const why = tree.refusal(files, next);
			if (why) {
				refuse(why, tree.underName(files, id), 'the name stays');
				flip('back');
				return;
			}
			files = files.map((one) => (one.id === id ? next : one));
			const now = tree.addressOf(next);
			if (now) go(now);
			said = now ? `Renamed to ${tree.fileOf(next)}, so it answers ${now}.` : `Renamed to ${name}.tsrx.`;
		}
		renaming = '';
	}

	function reset() {
		files = [...tree.START];
		go(tree.FIRST_ADDRESS);
		picked = 'hats';
		renaming = '';
		note = '';
		said = 'The pages folder is back to how it started.';
	}

	function spotOf(event: PointerEvent) {
		const room = scene;
		const box = room.getBoundingClientRect();
		return { x: ((event.clientX - box.left) / box.width) * 200, y: ((event.clientY - box.top) / box.width) * 200 };
	}

	function grip(event: PointerEvent) {
		if (!(event.currentTarget instanceof HTMLElement) || renaming) return;
		const id = tree.IDS.find((one) => one === (event.currentTarget as HTMLElement).dataset.id);
		if (!id) return;
		const { x, y } = spotOf(event);
		const room = scene;
		if (!room.hasPointerCapture(event.pointerId)) {
			try {
				room.setPointerCapture(event.pointerId);
			} catch {}
		}
		held = { id, x, y, dx: 0, dy: 0, moved: false };
	}

	function carry(event: PointerEvent) {
		const id = tree.IDS.find((one) => one === held.id);
		if (!id) return;
		const { x, y } = spotOf(event);
		const far = Math.hypot(x - held.x, y - held.y) > 2;
		if (event.type === 'pointermove') {
			if (!held.moved && !far) return;
			held = { ...held, dx: x - held.x, dy: y - held.y, moved: true };
			const target = tree.dropAt(files, x, y).place;
			over = target === 'root' || target === 'shop' ? target : '';
			return;
		}
		const was = held;
		held = { id: '', x: 0, y: 0, dx: 0, dy: 0, moved: false };
		over = '';
		if (event.type !== 'pointerup') return;
		if (!was.moved) {
			press(id);
			return;
		}
		const spot = tree.dropAt(files, x, y, id);
		move(id, spot.place, spot.x, spot.y);
	}

	function keys(event: KeyboardEvent) {
		if (!(event.currentTarget instanceof HTMLElement)) return;
		const id = tree.IDS.find((one) => one === (event.currentTarget as HTMLElement).dataset.id);
		if (!id || renaming) return;
		const file = tree.fileById(files, id);
		const out = event.key === 'Delete' || event.key === 'Backspace';
		const step = event.key === 'ArrowRight' || event.key === 'ArrowLeft';
		if (event.key === 'Enter' || event.key === ' ') press(id);
		else if (event.key === 'F2') rename(id);
		else if (!out && !step) return;
		else {
			const place = out ? 'loose' : tree.stepPlace(file.place, event.key === 'ArrowRight');
			const spot = place === 'loose' ? tree.freeSpot(files) : { x: 0, y: 0 };
			if (place !== file.place) move(id, place, spot.x, spot.y);
		}
		event.preventDefault();
	}

	<figure
		class="pages-tree"
		data-over={over}
		data-drop={drop}
		data-beat={beat}
		onKeyDown={(event) => {
			if (event.key !== 'Escape' || renaming) return;
			reset();
		}}
	>
		<div
			el={scene}
			class="scene"
			onPointerMove={carry}
			onPointerUp={carry}
			onPointerCancel={carry}
		>
			<i class="wash" data-on={over ? 'yes' : 'no'} style={tree.washStyle(files, over)} />
			<i class="guide" style={tree.guideStyle(files)} />
			<i class="guide inner" style={tree.guideStyle(files)} />
			<p class="folder top"><i class="icon" />pages</p>
			<p class="folder shop"><i class="tick" /><i class="icon" />shop</p>

			@for (const each of tree.IDS; key each) {
				<div
					class="file"
					role="button"
					tabindex="0"
					data-id={each}
					data-place={tree.fileById(files, each).place}
					data-held={held.id === each && held.moved ? 'yes' : 'no'}
					data-picked={picked === each ? 'yes' : 'no'}
					data-nudge={picked === each ? nudge : ''}
					aria-label={`${tree.fileById(files, each).place === 'loose' ? 'Loose file' : tree.fileOf(tree.fileById(files, each))}: ${tree.fileById(files, each).name}.tsrx`}
					style={tree.placeStyle(files, each, held.id === each ? held.dx : 0, held.id === each ? held.dy : 0)}
					onPointerDown={grip}
					onKeyDown={keys}
				>
					<i class="tick" />
					<i class="icon" />
					<span class="name">{tree.fileById(files, each).name}.tsrx</span>
				</div>
			}

			<label class="rename" data-open={renaming ? 'yes' : 'no'} style={renaming ? tree.nameSpot(files, renaming) : ''}>
				<input
					el={field}
					value={draft}
					maxlength={tree.LONGEST_NAME}
					spellcheck="false"
					autocomplete="off"
					aria-label="New name for the file"
					onInput={(event) => {
						if (!(event.currentTarget instanceof HTMLInputElement)) return;
						const name = tree.named(event.currentTarget.value);
						if (event.currentTarget.value !== name) event.currentTarget.value = name;
						draft = name;
					}}
					onKeyDown={(event) => {
						if (event.key === 'Enter') commit();
						if (event.key !== 'Escape') return;
						event.stopPropagation();
						renaming = '';
						note = '';
					}}
					onBlur={() => {
						if (!renaming) return;
						const next = { ...tree.fileById(files, renaming), name: draft };
						if (draft && !tree.refusal(files, next)) commit();
						else renaming = '';
					}}
				/>
				<small>.tsrx</small>
			</label>

			<p class="note" data-open={note ? 'yes' : 'no'} style={noteAt}>{note}</p>
			<i class="arrow" data-on={arrowRow > 0 ? 'yes' : 'no'} style={`--arrow: ${Math.max(0, arrowRow)}`} />

			<div class="window">
				<label class="bar">
					<span class="host">example.com</span>
					<input
						value={typed}
						spellcheck="false"
						autocomplete="off"
						aria-label="Address"
						onInput={(event) => {
							if (!(event.currentTarget instanceof HTMLInputElement)) return;
							const next = tree.tidy(event.currentTarget.value);
							if (event.currentTarget.value !== next) event.currentTarget.value = next;
							typed = next;
						}}
						onKeyDown={(event) => {
							if (event.key !== 'Enter') return;
							go(typed);
							note = '';
							const now = tree.answer(files, typed);
							said = now.found ? `${typed} shows its page.` : `No file answers ${typed}, so it shows ${now.id ? 'the 404 page' : 'the bare Not found'}.`;
						}}
					/>
				</label>
				<p class="status" data-status={shown.status}>{shown.status}</p>
				<div class="view" data-beat={beat}>
					@for (const page of tree.PAGES; key page.id) {
						<div class="sheet" data-id={page.id} data-shown={shown.id === page.id ? 'yes' : 'no'}>
							<p class="title">{page.title}</p>
							<i class="pic" />
							<p class="line">{page.line}</p>
						</div>
					}
					<pre class="bare" data-shown={shown.id === '' ? 'yes' : 'no'}>{tree.bareText(shown.status)}</pre>
				</div>
			</div>
		</div>

		<figcaption class="sr">
			An ink drawing of a project's pages folder as a file tree, beside a small browser window. The tree holds a shop folder with hats.tsrx, then 404.tsrx, 500.tsrx, about.tsrx, broken.tsrx and index.tsrx. The window shows the status number of the page it shows: 200, 404 or 500. Three pink files lie loose on the paper below: boots.tsrx, index.tsrx and sale.tsrx. The window's address bar reads example.com/shop/hats and shows the hats page. Drag a file into pages or into shop, or out onto the paper; press a file to open its address, and press it again to rename it. With the keyboard, Enter opens a file, F2 renames it, the right arrow moves it one folder deeper, the left arrow one folder out, and Delete takes it out of pages. Type an address in the bar and press Enter. Escape puts everything back.
		</figcaption>
		<p class="sr" aria-live="polite">{said}</p>

		<style>
			.pages-tree {
				margin: var(--space-m) 0;
				container-type: inline-size;
				font-family: 'Shantell Sans', sans-serif;
				user-select: none;
				-webkit-user-select: none;
			}

			.pages-tree .scene {
				--u: calc(100cqw / 200);
				position: relative;
				aspect-ratio: 200 / 150;
				color: var(--ink);
			}

			.pages-tree .scene :where(p, i, b, span, small, label, input, pre, div) {
				box-sizing: border-box;
				margin: 0;
				padding: 0;
				border: 0;
				font: inherit;
				color: inherit;
			}

			.pages-tree :is(.wash, .guide, .folder, .file, .rename, .note, .arrow, .window, .bar, .view, .status, .tick, .icon) {
				position: absolute;
				background: 0 0 / 100% 100% no-repeat;
			}

			.pages-tree :is(.folder, .file .name, .rename) {
				font-family: var(--font-mono);
				font-size: max(calc(4.3 * var(--u)), 9px);
				font-weight: 600;
				line-height: calc(10 * var(--u));
				white-space: nowrap;
			}

			.pages-tree .wash {
				left: calc(1 * var(--u));
				top: calc((var(--top) + 1) * var(--u));
				width: calc(56 * var(--u));
				height: calc(10 * var(--u));
				border-radius: calc(1.5 * var(--u));
				background: color-mix(in oklch, var(--yellow) 45%, transparent);
			}

			html.dark .pages-tree .wash {
				background: color-mix(in oklch, var(--ink) 14%, transparent);
			}

			.pages-tree .wash[data-on='no'] {
				visibility: hidden;
			}

			.pages-tree .guide {
				left: calc(6 * var(--u));
				top: calc(14 * var(--u));
				width: calc(2 * var(--u));
				height: calc(var(--root) * var(--u));
				background: url(/examples/ink/pages-files-r6-tree-guide.svg) 0 0 / calc(2 * var(--u)) calc(120 * var(--u)) no-repeat;
			}

			.pages-tree .guide.inner {
				left: calc(14 * var(--u));
				top: calc(24 * var(--u));
				height: calc(var(--shop) * var(--u));
			}

			.pages-tree .folder {
				left: calc(3 * var(--u));
				top: calc(6 * var(--u));
				padding-left: calc(9.5 * var(--u));
				height: calc(10 * var(--u));
			}

			.pages-tree .folder.shop {
				left: calc(11 * var(--u));
				top: calc(16 * var(--u));
			}

			.pages-tree .folder .icon {
				left: 0;
				top: calc(2 * var(--u));
				width: calc(7.5 * var(--u));
				height: calc(6 * var(--u));
				background-image: url(/examples/ink/pages-files-r6-tree-folder.svg);
			}

			.pages-tree .tick {
				left: calc(-5 * var(--u));
				top: 0;
				width: calc(4 * var(--u));
				height: calc(6 * var(--u));
				background-image: url(/examples/ink/pages-files-r6-tree-tick.svg);
			}

			.pages-tree .file {
				left: calc(var(--x) * var(--u));
				top: calc(var(--y) * var(--u));
				width: calc(52 * var(--u));
				height: calc(10 * var(--u));
				translate: calc(var(--dx) * var(--u)) calc(var(--dy) * var(--u));
				border-radius: calc(1.5 * var(--u));
				cursor: grab;
				touch-action: none;
				outline: none;
				-webkit-tap-highlight-color: transparent;
			}

			.pages-tree .file[data-place='loose'] {
				width: calc(26 * var(--u));
				height: calc(24 * var(--u));
			}

			.pages-tree .file:focus-visible {
				outline: 2px dashed var(--ink);
				outline-offset: 1px;
			}

			.pages-tree .file[data-picked='yes']:not([data-place='loose']) {
				background: color-mix(in oklch, var(--yellow) 45%, transparent);
			}

			html.dark .pages-tree .file[data-picked='yes']:not([data-place='loose']) {
				background: color-mix(in oklch, var(--ink) 14%, transparent);
			}

			.pages-tree .file[data-held='yes'] {
				z-index: 5;
				cursor: grabbing;
				background: none;
			}

			.pages-tree .file .icon {
				left: calc(0.5 * var(--u));
				top: calc(1.25 * var(--u));
				width: calc(6 * var(--u));
				height: calc(7.5 * var(--u));
				background-image: url(/examples/ink/pages-files-r6-tree-file.svg);
			}

			.pages-tree .file[data-place='loose'] .icon {
				left: calc(7 * var(--u));
				top: 0;
				width: calc(12 * var(--u));
				height: calc(15 * var(--u));
				background-image: url(/examples/ink/pages-files-r6-tree-loose.svg);
			}

			.pages-tree .file .name {
				position: absolute;
				left: calc(8 * var(--u));
				top: 0;
			}

			.pages-tree .file[data-place='loose'] .name {
				left: calc(-4 * var(--u));
				right: calc(-4 * var(--u));
				top: calc(15 * var(--u));
				line-height: calc(8 * var(--u));
				font-size: max(calc(3.9 * var(--u)), 8.5px);
				text-align: center;
			}

			.pages-tree .file[data-place='loose'] .tick {
				visibility: hidden;
			}

			.pages-tree .file[data-place='loose'][data-id='boots'] { rotate: -7deg; }
			.pages-tree .file[data-place='loose'][data-id='front'] { rotate: 5deg; }
			.pages-tree .file[data-place='loose'][data-id='sale'] { rotate: -3deg; }
			.pages-tree .file[data-place='loose'][data-held='yes'] { rotate: 0deg; }

			.pages-tree .rename {
				z-index: 6;
				left: calc(var(--nx) * var(--u));
				top: calc(var(--ny) * var(--u));
				width: calc(var(--nw) * var(--u));
				height: calc(9 * var(--u));
				display: flex;
				align-items: center;
				padding: 0 calc(1.5 * var(--u));
				border-radius: calc(1.5 * var(--u));
				background: var(--raised);
				outline: 2px solid var(--ink);
				line-height: 1;
			}

			.pages-tree .rename[data-open='no'] {
				visibility: hidden;
			}

			.pages-tree .rename input {
				flex: 0 1 auto;
				min-width: 0;
				background: none;
				outline: none;
				field-sizing: content;
				user-select: text;
				-webkit-user-select: text;
			}

			.pages-tree .note {
				z-index: 4;
				left: calc(var(--nx) * var(--u));
				top: calc(var(--ny) * var(--u));
				line-height: calc(10 * var(--u));
				padding: 0 calc(1.5 * var(--u));
				border-radius: calc(1.5 * var(--u));
				background: var(--paper);
				color: var(--figure-error);
				font-size: max(calc(3.6 * var(--u)), 8px);
				font-weight: 700;
				white-space: nowrap;
				pointer-events: none;
			}

			.pages-tree .note[data-open='no'] {
				visibility: hidden;
			}

			.pages-tree .arrow {
				z-index: 3;
				left: 0;
				top: 0;
				width: 100%;
				height: 100%;
				background: var(--pencil);
				-webkit-mask: url(/examples/ink/pages-files-r6-tree-arrows.svg) 0 0 / 100% 1000% no-repeat;
				mask: url(/examples/ink/pages-files-r6-tree-arrows.svg) 0 0 / 100% 1000% no-repeat;
				-webkit-mask-position: 0 calc(var(--arrow) * 100% / 9);
				mask-position: 0 calc(var(--arrow) * 100% / 9);
				pointer-events: none;
			}

			.pages-tree .arrow[data-on='no'] {
				visibility: hidden;
			}

			.pages-tree .window {
				left: calc(96 * var(--u));
				top: calc(2 * var(--u));
				width: calc(102 * var(--u));
				height: calc(94 * var(--u));
				background-image: url(/examples/ink/pages-files-r6-tree-window.svg);
			}

			.pages-tree .bar {
				left: calc(24 * var(--u));
				top: calc(4.7 * var(--u));
				width: calc(72.6 * var(--u));
				height: calc(7.2 * var(--u));
				display: flex;
				align-items: center;
				padding: 0 calc(2.6 * var(--u));
				border-radius: calc(3.6 * var(--u));
				background: var(--raised);
				font-size: max(calc(4.2 * var(--u)), 9px);
				white-space: nowrap;
				overflow: hidden;
				cursor: text;
			}

			.pages-tree .bar:focus-within {
				outline: 2px solid var(--ink);
				outline-offset: 2px;
			}

			.pages-tree .host {
				flex: none;
				color: color-mix(in oklch, var(--ink) 55%, transparent);
			}

			.pages-tree .bar input {
				flex: 1;
				min-width: 0;
				background: none;
				outline: none;
				user-select: text;
				-webkit-user-select: text;
			}

			.pages-tree .view {
				left: calc(2.5 * var(--u));
				top: calc(16.5 * var(--u));
				width: calc(97 * var(--u));
				height: calc(74 * var(--u));
				overflow: hidden;
			}

			.pages-tree .status {
				right: calc(5 * var(--u));
				bottom: calc(5 * var(--u));
				z-index: 2;
				padding: 0 calc(2 * var(--u));
				border-radius: calc(1.5 * var(--u));
				background: color-mix(in oklch, var(--figure-ok) 22%, transparent);
				color: var(--figure-ok);
				font-family: var(--font-mono);
				font-size: max(calc(4.4 * var(--u)), 10px);
				font-weight: 700;
				line-height: calc(8 * var(--u));
			}

			.pages-tree .status:is([data-status='404'], [data-status='500']) {
				background: color-mix(in oklch, var(--figure-error) 20%, transparent);
				color: var(--figure-error);
			}

			.pages-tree .sheet,
			.pages-tree .bare {
				position: absolute;
				inset: 0;
			}

			.pages-tree :is(.sheet, .bare)[data-shown='no'] {
				visibility: hidden;
			}

			.pages-tree .sheet {
				display: flex;
				flex-direction: column;
				align-items: flex-start;
				gap: calc(2.5 * var(--u));
				padding: calc(5 * var(--u)) calc(6 * var(--u));
			}

			.pages-tree .title {
				font-family: 'Joy Elia', 'Shantell Sans', sans-serif;
				font-size: max(calc(8.5 * var(--u)), 15px);
				font-weight: 700;
				line-height: 1.1;
			}

			.pages-tree .line {
				font-size: max(calc(4.4 * var(--u)), 9px);
				line-height: 1.35;
			}

			.pages-tree .pic {
				display: none;
				position: relative;
				background: 0 0 / 100% 100% no-repeat;
			}

			.pages-tree .sheet[data-id='hats'] .pic {
				display: block;
				width: calc(36 * var(--u));
				height: calc(27 * var(--u));
				background-image: url(/examples/ink/pages-files-r6-tree-hat.svg);
			}

			.pages-tree .sheet[data-id='boots'] .pic {
				display: block;
				width: calc(26 * var(--u));
				height: calc(26 * var(--u));
				background-image: url(/examples/ink/pages-files-r6-tree-boot.svg);
			}

			.pages-tree .sheet:is([data-id='missing'], [data-id='error']) .title {
				text-shadow:
					-0.09em -0.01em 0 var(--pink),
					-0.11em -0.03em 0 var(--pink),
					-0.07em 0.01em 0 var(--pink);
			}

			.pages-tree .sheet[data-id='missing'] .pic {
				display: block;
				position: absolute;
				left: 0;
				bottom: calc(4 * var(--u));
				width: calc(97 * var(--u));
				height: calc(24 * var(--u));
				border-bottom: 2px dashed color-mix(in oklch, var(--ink) 45%, transparent);
				background: url(/examples/ink/pages-files-r6-tree-mug.svg) right calc(6 * var(--u)) bottom 0 / calc(48 * var(--u)) calc(24 * var(--u)) no-repeat;
			}

			.pages-tree .bare {
				padding: calc(3 * var(--u)) calc(4 * var(--u));
				font-family: var(--font-mono);
				font-size: max(calc(4 * var(--u)), 9px);
				white-space: pre;
			}

			@media (prefers-reduced-motion: no-preference) {
				.pages-tree .file {
					transition:
						left 0.28s cubic-bezier(0.3, 0.7, 0.3, 1),
						top 0.28s cubic-bezier(0.3, 0.7, 0.3, 1),
						width 0.2s,
						height 0.2s,
						translate 0.28s cubic-bezier(0.3, 0.7, 0.3, 1),
						rotate 0.2s;
				}

				.pages-tree .file .icon,
				.pages-tree .file .name {
					transition:
						left 0.2s,
						top 0.2s,
						width 0.2s,
						height 0.2s,
						font-size 0.2s;
				}

				.pages-tree .file[data-held='yes'] {
					transition: rotate 0.15s;
				}

				.pages-tree .file[data-nudge='a'] .icon {
					animation: pages-tree-nudge-a 0.32s ease-out;
				}

				.pages-tree .file[data-nudge='b'] .icon {
					animation: pages-tree-nudge-b 0.32s ease-out;
				}

				.pages-tree[data-beat='odd'] .arrow {
					animation: pages-tree-draw-a 0.42s ease-out;
				}

				.pages-tree[data-beat='even'] .arrow {
					animation: pages-tree-draw-b 0.42s ease-out;
				}

				.pages-tree[data-drop^='back'] .note {
					animation: pages-tree-balk 0.35s ease-in-out;
				}
			}

			@keyframes pages-tree-nudge-a {
				40% { translate: 0 calc(-2.5 * var(--u)); }
			}

			@keyframes pages-tree-nudge-b {
				40% { translate: 0 calc(-2.5 * var(--u)); }
			}

			@keyframes pages-tree-draw-a {
				from { clip-path: inset(0 67% 0 0); }
				to { clip-path: inset(0 52% 0 0); }
			}

			@keyframes pages-tree-draw-b {
				from { clip-path: inset(0 67% 0 0); }
				to { clip-path: inset(0 52% 0 0); }
			}

			@keyframes pages-tree-balk {
				25% { translate: calc(-1.5 * var(--u)) 0; }
				75% { translate: calc(1.5 * var(--u)) 0; }
			}

			.pages-tree .sr {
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
