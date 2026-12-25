// The live half of a <Code> block; the prerendered starter stays in the Result pane until the first run.
import { asset } from '../../../site-base.ts';
import type { CodeEditor } from './editor.ts';
import { groupProblems, problemItem } from './problems.ts';
import { lineInsert } from '../playground/checklist.ts';
import {
	OWED,
	restoresBeforeRender,
	restoreStoredValues,
	STORAGE_START,
	transitionStorage,
	type StorageState,
} from './stored-values.ts';
import { VOICES } from '../sound-files.ts';
import { listenForPresses, listenForUnlock, sheetsFor } from '../sound-listener.ts';
import type {
	CodeDiagnostic,
	CodeFile,
	CompileOutcome,
	CompiledModule,
	CompletionAnswer,
	CompletionRequest,
	FrameReply,
	FrameRequest,
	InfoAnswer,
	InfoRequest,
	Place,
	RenameAnswer,
	RenameSite,
	SymbolRequest,
	TypingEdit,
	WorkerReply,
	WorkerRequest,
} from './protocol.ts';

export type CodeSession = {
	/** Runs a header button's action, named by its `data-code-action`; every press reaches it through `pressTool`. */
	press(action: string): void;
	reset(): void;
	dispose(): void;
};

/**
 * How long the reader must stop typing before a build error shows. Longer than the gap between
 * most keystrokes, so half-typed code does not flash errors, and short enough to read as a pause.
 */
export const ERROR_PAUSE_MS = 450;
/** How long a build runs before its status says so; a quicker build never shows it, so edits do not flash. */
export const BUILD_STATUS_DELAY_MS = 150;
const sessions = new WeakMap<HTMLElement, Promise<CodeSession>>();
let compiler: Worker | undefined;
const compiles = new Map<number, (outcome: CompileOutcome) => void>();
const completing = new Map<number, (answer: CompletionAnswer | TypingEdit | null) => void>();
const informing = new Map<number, (answer: InfoAnswer | null) => void>();
const symbols = new Map<number, (answer: Place | RenameAnswer | RenameSite | null) => void>();
let nextId = 1;
let blockCount = 0;

/** A block's status line: "Compiling…" shows only for a build still running after the delay. */
export function buildStatus(status: { textContent: string | null }): {
	building(): void;
	settle(text: string): void;
} {
	let showing: ReturnType<typeof setTimeout> | undefined;
	return {
		building() {
			clearTimeout(showing);
			status.textContent = '';
			showing = setTimeout(() => (status.textContent = 'Compiling…'), BUILD_STATUS_DELAY_MS);
		},
		settle(text) {
			clearTimeout(showing);
			status.textContent = text;
		},
	};
}

/** The page's one compile worker, shared by every block on it. */
function startCompiler(): Worker {
	if (compiler) return compiler;
	compiler = new Worker(new URL('./compile-worker.ts', import.meta.url), { type: 'module' });
	compiler.addEventListener('message', (event: MessageEvent<WorkerReply>) => {
		const reply = event.data;
		if ('completions' in reply) {
			completing.get(reply.id)?.(reply.completions);
			completing.delete(reply.id);
			return;
		}
		if ('info' in reply) {
			informing.get(reply.id)?.(reply.info);
			informing.delete(reply.id);
			return;
		}
		if ('place' in reply || 'renamed' in reply || 'site' in reply) {
			symbols.get(reply.id)?.('place' in reply ? reply.place : 'site' in reply ? reply.site : reply.renamed);
			symbols.delete(reply.id);
			return;
		}
		compiles.get(reply.id)?.(reply.outcome);
		compiles.delete(reply.id);
	});
	return compiler;
}

function complete(request: CompletionRequest): Promise<CompletionAnswer | TypingEdit | null> {
	const worker = startCompiler();
	return new Promise((resolve) => {
		completing.set(request.id, resolve);
		worker.postMessage(request);
	});
}

function info(request: InfoRequest): Promise<InfoAnswer | null> {
	const worker = startCompiler();
	return new Promise((resolve) => {
		informing.set(request.id, resolve);
		worker.postMessage(request);
	});
}

function symbol(request: SymbolRequest & { type: 'definition' }): Promise<Place | null>;
function symbol(request: SymbolRequest & { type: 'rename' }): Promise<RenameAnswer>;
function symbol(request: SymbolRequest & { type: 'renameable' }): Promise<RenameSite>;
function symbol(request: SymbolRequest): Promise<Place | RenameAnswer | RenameSite | null> {
	const worker = startCompiler();
	return new Promise((resolve) => {
		symbols.set(request.id, resolve);
		worker.postMessage(request);
	});
}

function compile(request: WorkerRequest): Promise<CompileOutcome> {
	const worker = startCompiler();
	return new Promise((resolve) => {
		compiles.set(request.id, resolve);
		worker.postMessage(request);
	});
}

/** The one way a block starts: every trigger calls this with the block's `<figure>`. */
export function bootCodeBlock(
	box: HTMLElement,
	starters: readonly CodeFile[],
): Promise<CodeSession> {
	let session = sessions.get(box);
	if (!session) sessions.set(box, (session = start(box, starters)));
	return session;
}

/** Where a block keeps the reader's edits: per page, per block, per starter text. */
function storageKey(box: HTMLElement, starters: readonly CodeFile[]): string {
	const index = [...document.querySelectorAll('.code-block')].indexOf(box);
	let hash = 0;
	for (const char of starters.map((file) => file.name + file.code).join('\0'))
		hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
	return `markless-code:${location.pathname}:${index}:${(hash >>> 0).toString(36)}`;
}

function readSaved(key: string): Record<string, string> | undefined {
	try {
		const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
		return saved && typeof saved === 'object' ? (saved as Record<string, string>) : undefined;
	} catch {
		return undefined;
	}
}

function part<T extends HTMLElement>(box: HTMLElement, name: string): T {
	const found = box.querySelector<T>(`[data-code-${name}]`);
	if (!found) throw new Error(`The Code block has no [data-code-${name}] element.`);
	return found;
}

function pageStyles(files: readonly CodeFile[], modules: readonly CompiledModule[]): string[] {
	const imported = modules.filter((module) => module.kind === 'style').map((module) => module.id.split('?', 1)[0]!);
	return files
		.filter((file) => file.name.endsWith('.css') && !imported.some((id) => id.endsWith(`/${file.name}`)))
		.map((file) => file.code);
}

let fluidNames: readonly string[] | undefined;

/** The page's `:root`/`html` custom properties whose declared value uses `vw`. */
function fluidTokens(): readonly string[] {
	if (fluidNames) return fluidNames;
	const names = new Set<string>();
	const visit = (rules: CSSRuleList) => {
		for (const rule of rules) {
			if (rule instanceof CSSStyleRule && /^(:root|html)$/.test(rule.selectorText.trim())) {
				for (const name of rule.style)
					if (name.startsWith('--') && /vw\b/.test(rule.style.getPropertyValue(name)))
						names.add(name);
			}
			if ('cssRules' in rule) visit((rule as CSSGroupingRule).cssRules);
		}
	};
	for (const sheet of document.styleSheets) {
		try {
			visit(sheet.cssRules);
		} catch {}
	}
	if (names.size > 0) fluidNames = [...names];
	return [...names];
}

let colourNames: readonly string[] | undefined;

/** The page's `:root`/`html` custom properties that hold a colour or a font stack. */
function colourTokens(): readonly string[] {
	if (colourNames) return colourNames;
	const kept = (value: string) => CSS.supports('color', value) || (value.includes(',') && CSS.supports('font-family', value));
	const names = new Set<string>();
	const shown = getComputedStyle(document.documentElement);
	const visit = (rules: CSSRuleList) => {
		for (const rule of rules) {
			if (rule instanceof CSSStyleRule && /^(:root|html)$/.test(rule.selectorText.trim())) {
				for (const name of rule.style)
					if (name.startsWith('--') && kept(shown.getPropertyValue(name).trim())) names.add(name);
			}
			if ('cssRules' in rule) visit((rule as CSSGroupingRule).cssRules);
		}
	};
	for (const sheet of document.styleSheets) {
		try {
			visit(sheet.cssRules);
		} catch {}
	}
	if (names.size > 0) colourNames = [...names];
	return [...names];
}

// vw inside the frame is the frame's width, so the page sends each fluid token already resolved.
function resolvedTokens(): Record<string, string> {
	const probe = document.createElement('div');
	probe.style.display = 'none';
	document.body.append(probe);
	const values: Record<string, string> = {};
	for (const name of fluidTokens()) {
		probe.style.width = `var(${name})`;
		const width = getComputedStyle(probe).width;
		if (width.endsWith('px')) values[name] = width;
	}
	probe.remove();
	// The page's colours and font stacks too: a block's CSS reads them, and the frame links none of the site's sheets.
	const shown = getComputedStyle(document.documentElement);
	for (const name of colourTokens()) values[name] = shown.getPropertyValue(name).trim();
	return values;
}

type StarterPlace = Extract<FrameRequest, { type: 'code:look' }>['place'];

const ANIMATION_EVENTS = ['animationstart', 'animationiteration', 'animationend'];

const drawn = (element: Element) => element.localName !== 'style' && element.localName !== 'link';

function animationKey(root: Element, animation: Animation): string {
	const effect = animation.effect as KeyframeEffect | null;
	let key = `${effect?.pseudoElement ?? ''} ${(animation as CSSAnimation).animationName}`;
	for (let node = effect?.target ?? null; node && node !== root && node.parentElement; node = node.parentElement)
		key = `${[...node.parentElement.children].filter(drawn).indexOf(node)}/${key}`;
	return key;
}

/** The element under `other` at the place `target` has under `root`, by the child indices `animationKey` walks. */
function counterpart(root: Element, other: Element, target: Element): Element | undefined {
	const path: number[] = [];
	for (let node = target; node !== root && node.parentElement; node = node.parentElement)
		path.unshift([...node.parentElement.children].filter(drawn).indexOf(node));
	let at: Element | undefined = other;
	for (const index of path) at = at && [...at.children].filter(drawn)[index];
	return at;
}

// The result continues the starter's run: an animation carries on from the starter's phase, one the starter finished stays
// finished, and neither announces a start (or an end) the reader already saw, so a sound on it plays once.
function carryAnimations(from: Element, to: Element | null | undefined): void {
	const view = to?.ownerDocument.defaultView;
	if (!to || !view) return;
	const css = (animation: Animation): animation is CSSAnimation => 'animationName' in animation;
	const live = new Map(from.getAnimations({ subtree: true }).filter(css).map((animation) => [animationKey(from, animation), animation]));
	const seen = new Map<EventTarget, Set<string>>();
	const hush = (target: Element, name: string, types: readonly string[]) =>
		seen.set(target, new Set([...(seen.get(target) ?? []), ...types.map((type) => `${type} ${name}`)]));
	for (const animation of to.getAnimations({ subtree: true })) {
		const effect = animation.effect as KeyframeEffect | null;
		if (!css(animation) || !effect?.target) continue;
		const was = live.get(animationKey(to, animation));
		if (was) {
			if (was.currentTime !== null) animation.currentTime = was.currentTime;
			const timing = was.effect?.getComputedTiming();
			// A looping sound starts on a looping animation's start, and the starter's stopped with it.
			if (timing?.iterations !== Infinity && Number(timing?.localTime ?? 0) >= (timing?.delay ?? 0))
				hush(effect.target, animation.animationName, ['animationstart']);
			continue;
		}
		// No fill keeps a finished animation in the starter's list; its element still names it.
		const twin = counterpart(to, from, effect.target);
		if (!twin || !getComputedStyle(twin, effect.pseudoElement).animationName.split(', ').includes(animation.animationName)) continue;
		try {
			animation.finish();
		} catch {
			continue;
		}
		hush(effect.target, animation.animationName, ['animationstart', 'animationend']);
	}
	if (seen.size === 0) return;
	const swallow = (event: Event) => {
		if (seen.get(event.target!)?.delete(`${event.type} ${(event as AnimationEvent).animationName}`)) event.stopImmediatePropagation();
	};
	for (const type of ['animationstart', 'animationend']) view.addEventListener(type, swallow, true);
	// The carried animations' events go out in the result's next rendering update, before its animation frame callbacks.
	view.requestAnimationFrame(() =>
		view.requestAnimationFrame(() => {
			for (const type of ['animationstart', 'animationend']) view.removeEventListener(type, swallow, true);
		}),
	);
}

/** The starter's exact width, and how far past a whole CSS pixel of the page it starts. */
function starterPlace(stage: HTMLElement): StarterPlace {
	const at = stage.getBoundingClientRect();
	const left = at.left + scrollX;
	const top = at.top + scrollY;
	return { left: left - Math.floor(left), top: top - Math.floor(top), width: at.width };
}

function siteLook(place: StarterPlace): FrameRequest {
	return {
		type: 'code:look',
		dark: document.documentElement.classList.contains('dark'),
		stylesheets: [...document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].map(
			(link) => link.href,
		),
		tokens: resolvedTokens(),
		place,
	};
}

async function start(box: HTMLElement, starters: readonly CodeFile[]): Promise<CodeSession> {
	const stage = part(box, 'stage');
	const status = buildStatus(part(box, 'status'));
	const problemsList = part(box, 'problems');
	// What the site's build refused in the block's routes: it stands until the reader runs the code.
	const built = problemsList.dataset.codeBuilt ? (JSON.parse(problemsList.dataset.codeBuilt) as CodeDiagnostic[]) : undefined;
	// A block with pages/ files opens at this address, and its frame takes over as soon as it renders.
	const address = stage.querySelector<HTMLElement>('[data-code-address]')?.dataset.codeAddress;
	const piecesPanel = box.querySelector<HTMLElement>('[data-code-pieces]');
	const asksWarnings = box.hasAttribute('data-code-warnings');
	let framedWarnings: readonly CodeDiagnostic[] = [];
	let piecesView: Promise<import('./pieces-view.ts').PiecesView | undefined> | undefined;
	const payloadPanel = box.querySelector<HTMLElement>('[data-code-payload]');
	// Loaded only by a block with a payload panel.
	const payloadView = payloadPanel ? import('./payload-view.ts').then((view) => view.createPayloadView(payloadPanel)) : undefined;
	// A routed or payload starter is inert; the gesture held on it is replayed once the frame takes over.
	const gestures = address !== undefined || payloadPanel ? import('./first-gesture.ts') : undefined;
	let editorsBuilt = () => {};
	const editorsReady = new Promise<void>((resolve) => (editorsBuilt = resolve));
	const listening = new AbortController();
	const { signal } = listening;
	box.dataset.code = 'loading';
	const block = `block-${blockCount++}`;
	// A page change reuses elements whose ids match; an opened block must not become the next page's.
	box.id = `code-${block}`;
	startCompiler();

	const frame = document.createElement('iframe');
	frame.className = 'code-frame';
	frame.title = 'Result of the code';
	frame.src = asset(`_code-frame.html`);
	let height = 0;
	let placed: StarterPlace;
	let placedWidth = 0;
	showFrame(false);

	// Unshown, it lies laid out but undrawn over the starter; shown, it starts on a whole CSS pixel and its document offsets the result to where the starter was.
	function showFrame(shown: boolean): void {
		frame.hidden = !shown;
		const pane = shown ? undefined : getComputedStyle(stage.parentElement ?? stage);
		const shift = shown ? placed : undefined;
		Object.assign(frame.style, {
			display: shown ? '' : 'block',
			position: shown ? '' : 'absolute',
			visibility: shown ? '' : 'hidden',
			pointerEvents: shown ? '' : 'none',
			top: pane?.paddingTop ?? '',
			left: pane?.paddingLeft ?? '',
			// An iframe is a replaced element, so left and right alone would leave it 300px wide.
			width: pane ? `calc(100% - ${pane.paddingLeft} - ${pane.paddingRight})` : shift ? `calc(100% + ${shift.left}px)` : '',
			marginLeft: shift ? `${-shift.left}px` : '',
			marginTop: shift ? `${-shift.top}px` : '',
		});
		fitHeight();
		placedWidth = shift ? frame.getBoundingClientRect().width : 0;
	}

	function fitHeight(): void {
		frame.style.height = `${height + (!frame.hidden && placed ? placed.top : 0)}px`;
	}

	function lookMessage(): FrameRequest {
		if (stage.isConnected) placed = starterPlace(stage);
		return siteLook(placed);
	}

	// Once the reader resizes the shown result, it lays out at the frame's own width again.
	const resized = new ResizeObserver(() => {
		if (!placed || frame.hidden || frame.getBoundingClientRect().width === placedWidth) return;
		placed = undefined;
		showFrame(true);
		if (ready) send(lookMessage());
	});
	resized.observe(frame);

	let ready = false;
	// The newest compile sent, and the newest result sent to the frame.
	let latest = 0;
	let framed = 0;
	let warmUp = -1;
	let compiling = false;
	let queued = false;
	let lastInput = 0;
	let held: FrameRequest | undefined;
	let errorTimer: ReturnType<typeof setTimeout> | undefined;
	const send = (message: FrameRequest) =>
		frame.contentWindow?.postMessage(message, location.origin);
	const editors = new Map<string, CodeEditor>();
	let storage: StorageState = STORAGE_START;

	const actions: Record<string, () => void> = {
		reset,
		refresh() {
			request();
		},
		lines() {
			box.dataset.lines = box.dataset.lines === 'off' ? 'on' : 'off';
			syncTools();
		},
		edit() {
			const input = box.querySelector<HTMLTextAreaElement>('.pane:not([hidden]) [data-code-input]');
			input?.focus();
			input?.setSelectionRange(input.value.length, input.value.length);
		},
		fullscreen() {
			if (document.fullscreenElement === box) void document.exitFullscreen();
			else if (box.hasAttribute('data-expanded')) box.removeAttribute('data-expanded');
			else if (document.fullscreenEnabled && box.requestFullscreen)
				box.requestFullscreen().catch(() => box.setAttribute('data-expanded', ''));
			// iPhone Safari has no element full screen; the block covers the viewport in place instead.
			else box.setAttribute('data-expanded', '');
			syncTools();
		},
	};

	function syncTools(): void {
		const full = document.fullscreenElement === box || box.hasAttribute('data-expanded');
		box.toggleAttribute('data-full', full);
		for (const button of box.querySelectorAll<HTMLElement>('[data-code-action]')) {
			const action = button.dataset.codeAction;
			if (action === 'lines') button.setAttribute('aria-pressed', String(box.dataset.lines !== 'off'));
			if (action === 'fullscreen') button.setAttribute('aria-pressed', String(full));
		}
	}

	document.addEventListener('fullscreenchange', syncTools, { signal });
	document.addEventListener(
		'keydown',
		(event) => {
			if (event.key === 'Escape' && box.hasAttribute('data-expanded')) actions.fullscreen!();
		},
		{ signal },
	);

	// Listening before the frame loads: it says it is ready once, possibly before the editor arrives.
	window.addEventListener(
		'message',
		(event: MessageEvent<FrameReply>) => {
			if (event.source !== frame.contentWindow || event.origin !== location.origin) return;
			const message = event.data;
			if (message.type === 'code:ready') {
				ready = true;
				if (frame.contentDocument) {
					// Unshown, the frame replays the starter's render out of sight; its animations' events were the starter's.
					for (const type of ANIMATION_EVENTS)
						frame.contentWindow?.addEventListener(type, (event) => frame.hidden && event.stopImmediatePropagation(), true);
					listenForUnlock(frame.contentDocument);
					listenForPresses(frame.contentDocument, VOICES, sheetsFor(frame.contentDocument, VOICES));
				}
				send(lookMessage());
				if (held) send(held);
				held = undefined;
			} else if (message.type === 'code:height') {
				height = message.height;
				fitHeight();
			} else if (message.type === 'code:result') onResult(message);
			else if (message.type === 'code:events') forwardEvents(message.names);
			else if (message.type === 'code:payload') void payloadView?.then((view) => message.id === framed && view.show(message.id, message.cells));
		},
		{ signal },
	);
	stage.after(frame);

	const key = storageKey(box, starters);
	const typedAtStart = [...box.querySelectorAll('textarea')].some(
		(input) => input.value !== input.defaultValue,
	);
	// Compiling the starter while the reader looks pays the block's first compile and render early.
	if (!typedAtStart && !readSaved(key) && !built) {
		warmUp = latest = nextId++;
		void compileAndShow(warmUp, starters);
	}

	const [{ createEditor }, highlighter] = await Promise.all([
		import('./editor.ts'),
		import('./highlight.ts').then((code) =>
			code.loadHighlighter(starters.map((file) => file.name)),
		),
	]);
	const typedEarly: HTMLTextAreaElement[] = [];
	for (const host of box.querySelectorAll<HTMLElement>('[data-code-file]')) {
		const name = host.dataset.codeFile ?? '';
		if (!starters.some((file) => file.name === name)) continue;
		const input = host.querySelector('textarea');
		if (input && input.value !== input.defaultValue) typedEarly.push(input);
		editors.set(
			name,
			createEditor(host, {
				file: name,
				highlighter,
				// The worker holds each file as compiled, with its final newline; offsets are the same.
				complete: (source, caret) => complete({ type: 'complete', id: nextId++, block, file: name, source: `${source}\n`, caret }),
				info: (source, offset) => info({ type: 'info', id: nextId++, block, file: name, source: `${source}\n`, offset }),
				definition: (offset) => void goToDefinition(name, offset),
				renameable: (offset) => symbol({ type: 'renameable', id: nextId++, block, file: name, offset, files: files() }),
				rename: (offset, to) => rename(name, offset, to),
				onChange() {
					lastInput = performance.now();
					clearTimeout(errorTimer);
					request();
				},
			}),
		);
	}
	const saved = typedEarly.length > 0 ? undefined : readSaved(key);
	if (saved) {
		for (const starter of starters) {
			const code = saved[starter.name];
			if (typeof code === 'string') editors.get(starter.name)?.load(code);
		}
		box.toggleAttribute('data-restored', true);
		request();
	}
	for (const input of typedEarly) input.dispatchEvent(new Event('input', { bubbles: true }));
	editorsBuilt();
	if (built && !saved && typedEarly.length === 0) showFailure(built);
	else box.dataset.code = 'ready';

	function save(current: readonly CodeFile[]): void {
		const changed = current.some(
			(file, index) => file.code.replace(/\n$/, '') !== starters[index]!.code.replace(/\n$/, ''),
		);
		try {
			if (changed)
				localStorage.setItem(key, JSON.stringify(Object.fromEntries(current.map((file) => [file.name, file.code]))));
			else localStorage.removeItem(key);
		} catch {}
		box.toggleAttribute('data-restored', changed && box.hasAttribute('data-restored'));
	}

	function files(): CodeFile[] {
		return starters.map((file) => ({
			name: file.name,
			code: editors.get(file.name)?.text() ?? file.code,
		}));
	}

	// One compile in flight per block; text typed meanwhile goes in the next one, as it reads then.
	function request(): void {
		box.dataset.code = 'running';
		status.building();
		if (compiling) queued = true;
		else run();
	}

	function run(): void {
		latest = nextId++;
		compiling = true;
		const current = files();
		save(current);
		void compileAndShow(latest, current);
	}

	async function compileAndShow(id: number, current: readonly CodeFile[]): Promise<void> {
		const outcome = await compile({ id, block, files: current, warmUp: id === warmUp, ...(piecesPanel && { pieces: true as const }), ...(asksWarnings && { warnings: true as const }), ...(address !== undefined && { routed: true as const }) });
		if (piecesPanel && id === latest) void showPieces(outcome, current);
		if (payloadView && id === latest && !outcome.ok && outcome.diagnostics.length > 0) void payloadView.then((view) => view.stale(id));
		if (id !== warmUp) {
			compiling = false;
			if (queued) {
				queued = false;
				run();
			}
		}
		if (id === warmUp ? id !== latest : id <= framed) return;
		if (!outcome.ok) {
			if (id === latest && id !== warmUp) fail(outcome.diagnostics);
			return;
		}
		framed = id;
		framedWarnings = outcome.warnings ?? [];
		// The starter's warm-up never reports back as the shown result, so its warnings show once the editors can mark them.
		if (asksWarnings && id === warmUp) void editorsReady.then(() => framed === id && showProblems(framedWarnings));
		const modules: FrameRequest = {
			type: 'code:modules',
			id,
			entry: outcome.entry,
			modules: outcome.modules,
			pageStyles: pageStyles(current, outcome.modules),
			inkStyle: outcome.inkStyle,
			restoreStorage: restoresBeforeRender(storage, id),
			...(address !== undefined && { route: { address, codeDir: outcome.codeDir } }),
			...(payloadPanel && { payload: true as const }),
		};
		// The starter may have moved since the frame last heard where it is.
		if (ready && stage.isConnected) send(lookMessage());
		if (ready) send(modules);
		else held = modules;
	}

	// Loaded only by a block with a pieces panel; it waits for the editors, which the first compile may beat.
	async function showPieces(outcome: CompileOutcome, current: readonly CodeFile[]): Promise<void> {
		piecesView ??= editorsReady.then(async () => {
			const entry = current.find((file) => file.name.endsWith('.tsrx'));
			const editor = entry && editors.get(entry.name);
			const input = entry && box.querySelector<HTMLTextAreaElement>(`[data-code-file="${CSS.escape(entry.name)}"] textarea`);
			if (!piecesPanel || !editor || !input) return undefined;
			const { createPiecesView } = await import('./pieces-view.ts');
			return createPiecesView(piecesPanel, editor, input);
		});
		const view = await piecesView;
		if (!view) return;
		if (outcome.ok && outcome.pieces) {
			const code = current.find((file) => file.name === outcome.pieces!.file)?.code ?? '';
			view.show(outcome.pieces, code, outcome.modules);
		} else if (!outcome.ok && outcome.diagnostics.length > 0) view.stale();
	}

	function fail(problems: readonly CodeDiagnostic[]): void {
		status.settle('');
		clearTimeout(errorTimer);
		const wait = lastInput + ERROR_PAUSE_MS - performance.now();
		if (wait > 0) errorTimer = setTimeout(() => showFailure(problems), wait);
		else showFailure(problems);
	}

	function showFailure(problems: readonly CodeDiagnostic[]): void {
		// Marks a failure the reader's typing caused, as opposed to restored code failing on load.
		box.toggleAttribute('data-code-edited', lastInput > 0);
		box.dataset.code = 'error';
		status.settle('Not built');
		if (stage.isConnected) void gestures?.then((gesture) => gesture.dropGesture(box));
		showProblems(problems);
	}

	/** Selects the file's tab and resolves once its pane shows: the tabs switch after their handler code loads. */
	function showFile(file: string): Promise<void> {
		const pane = box.querySelector<HTMLElement>(`[data-code-file="${CSS.escape(file)}"]`)?.closest<HTMLElement>('.pane');
		const tab = box.querySelector<HTMLElement>(`[data-code-tab="${CSS.escape(file)}"]`);
		if (!pane?.hidden || !tab) return Promise.resolve();
		return new Promise((resolve) => {
			const shown = new MutationObserver(() => {
				if (pane.hidden) return;
				shown.disconnect();
				resolve();
			});
			shown.observe(pane, { attributeFilter: ['hidden'] });
			tab.click();
		});
	}

	/** Writes a step's line into its file, as its "Do it for me" button asks, and selects it so the reader sees where it went. */
	async function applyStep(id: number): Promise<void> {
		const { stepApplyFile: file, stepApplyAfter: after, stepApplyLine: line } = box.querySelectorAll<HTMLElement>('[data-code-step]')[id]?.dataset ?? {};
		const editor = file ? editors.get(file) : undefined;
		if (!file || !editor || !line) return;
		const place = lineInsert(editor.text(), Number(after), line);
		if (!place) return;
		await showFile(file);
		editor.edit(place.at, place.at, place.value);
		editor.select(place.at + 1, place.at + place.value.length);
	}

	async function goToDefinition(file: string, offset: number): Promise<void> {
		const place = await symbol({ type: 'definition', id: nextId++, block, file, offset, files: files() });
		if (!place || !editors.has(place.file)) return;
		await showFile(place.file);
		editors.get(place.file)!.select(place.start, place.end);
	}

	// Each file takes its edit through its own focused textarea, the reader's file last, so its undo comes first.
	async function rename(file: string, offset: number, name: string): Promise<string | undefined> {
		const answer = await symbol({ type: 'rename', id: nextId++, block, file, offset, files: files(), name });
		if ('refused' in answer) return answer.refused;
		const edits = [...answer.edits].sort((left, right) => Number(left.file === file) - Number(right.file === file));
		for (const edit of edits) {
			await showFile(edit.file);
			editors.get(edit.file)?.edit(edit.start, edit.end, edit.value);
		}
		await showFile(file);
		editors.get(file)?.select(answer.caret ?? offset);
		return undefined;
	}

	function reveal(problem: CodeDiagnostic): void {
		void showFile(problem.file).then(() => editors.get(problem.file)?.reveal(problem.line, problem.column));
	}

	function showProblems(problems: readonly CodeDiagnostic[]): void {
		for (const [name, editor] of editors)
			editor.showProblems(problems.filter((problem) => problem.file === name));
		problemsList.replaceChildren(
			...groupProblems(problems).map((group) => problemItem(group, reveal)),
		);
		problemsList.hidden = problems.length === 0;
		const warned = problems.length > 0 && problems.every((problem) => problem.severity === 'warning');
		if (warned) problemsList.dataset.warnings = groupProblems(problems).length === 1 ? 'one' : 'many';
		else delete problemsList.dataset.warnings;
	}

	function onResult(message: Extract<FrameReply, { type: 'code:result' }>): void {
		if (message.storage) {
			// A run from before the reset answers after it, so its keys are put back too.
			if (storage.phase === OWED) restoreStoredValues(message.storage);
			storage = transitionStorage(storage, { type: 'ran', id: message.id, values: message.storage });
		}
		// A payload panel reads the frame's values, so its frame takes over as soon as the starter renders, as a routed block's does.
		if ((message.id === warmUp && address === undefined && !payloadPanel) || message.id !== framed) return;
		if (!message.ok) {
			if (message.id === latest) fail(message.diagnostics);
			return;
		}
		if (message.id === latest) {
			box.dataset.code = 'ready';
			status.settle('');
			showProblems(framedWarnings);
		}
		const takingOver = stage.isConnected;
		if (message.height !== undefined) height = message.height;
		if (takingOver) carryAnimations(stage, frame.contentDocument?.querySelector('[data-code-mount]'));
		// Detached, the starter's own page-wide handlers find no owner on the page and stop running.
		stage.remove();
		showFrame(true);
		// Only the starter's own code may take a gesture made on the starter.
		const fromStarter = message.id === warmUp;
		if (takingOver) void gestures?.then((gesture) => (fromStarter ? gesture.replayGesture(box, frame) : gesture.dropGesture(box)));
	}

	let forwarder: Promise<ReturnType<typeof import('./forward-events.ts').forwardPageEvents>> | undefined;
	function forwardEvents(names: readonly string[]): void {
		forwarder ??= import('./forward-events.ts').then((forward) => forward.forwardPageEvents(frame, () => !frame.hidden, signal));
		void forwarder.then((forward) => forward.add(names));
	}

	function reset(): void {
		const pressed = document.activeElement as HTMLElement | null;
		restoreStoredValues(storage.values.values());
		storage = transitionStorage(storage, { type: 'reset', from: nextId });
		for (const starter of starters) editors.get(starter.name)?.replace(starter.code);
		box.removeAttribute('data-restored');
		pressed?.focus({ preventScroll: true });
		clearTimeout(errorTimer);
		showProblems([]);
		request();
	}

	const look = new MutationObserver(() => {
		if (ready) send(lookMessage());
	});
	look.observe(document.documentElement, { attributeFilter: ['class'] });
	let resizing = 0;
	window.addEventListener(
		'resize',
		() => {
			if (!ready || resizing) return;
			resizing = requestAnimationFrame(() => {
				resizing = 0;
				send(lookMessage());
			});
		},
		{ signal },
	);

	return {
		press(action) {
			if (action.startsWith('apply:')) void applyStep(Number(action.slice(6)));
			else actions[action]?.();
		},
		reset,
		dispose() {
			listening.abort();
			look.disconnect();
			resized.disconnect();
			cancelAnimationFrame(resizing);
			clearTimeout(errorTimer);
			status.settle('');
			for (const editor of editors.values()) editor.dispose();
			void piecesView?.then((view) => view?.dispose());
			frame.remove();
			sessions.delete(box);
		},
	};
}
