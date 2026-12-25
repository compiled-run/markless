// The page's press listener, what starts it and the audio unlock. All are sent to the page as source, so none may use anything from this module.
import type { Played, SOUNDS, SoundPress } from './sound.ts';
import type { HeldSheet, SoundSheet } from './sounds/sheet.ts';
import type { PageSound } from './sounds/types.ts';

/** What the listener is given: the chrome's sounds, and where each page's own are, or `entries` that sound on every page. */
export type Voices = typeof SOUNDS & {
	readonly entries?: readonly PageSound[];
	/** `pages` are the paths with a sheet of their own in `folder`; every other page uses `site.json`. */
	readonly sheets?: { readonly folder: string; readonly pages: readonly string[] };
};

/** The sheet of the page at `path`, shared by the page and its result frames; asking for one loads it. */
export type SheetAt = (path: string) => HeldSheet | undefined;

/** Finds and loads the sheets `voices` names for `doc`, the docs page or a playground's result frame. Self-contained, since the page loads its source. */
export function sheetsFor(doc: Document, voices: Voices): SheetAt {
	const view = doc.defaultView!;
	const host = (view.frameElement?.classList.contains('code-frame') ? view.parent : view) as Played;
	const sheetAt: SheetAt = (path) => {
		if (!voices.sheets) return undefined;
		const { folder, pages } = voices.sheets;
		const held = (host.__soundSheets ??= {});
		if (held[path] && !held[path].failed) return held[path];
		const name = path.replace(/(.)\/$/, '$1');
		// A page with no sounds of its own still has the ones every page has.
		const own = pages.includes(name) ? name : '*';
		if (own !== path) return (held[path] = sheetAt(own)!);
		const file = own === '*' ? 'site' : own === '/' ? 'home' : own.slice(1).replaceAll('/', '-');
		const next: HeldSheet = (held[own] = {
			ready: host.fetch(`${folder}${file}.json`)
				.then((response) => response.json())
				.then(
					(sheet: SoundSheet) => void (next.sheet = sheet),
					() => void (next.failed = true),
				),
		});
		return next;
	};
	return sheetAt;
}

/**
 * Loads the page's sheet now and runs `listen`, the press listener, at the reader's first event: until then the browser
 * lets nothing sound. The window hears an event before the document does, so the listener hears that first event too.
 * Self-contained, since the page loads its source.
 */
export function listenFromFirstEvent(doc: Document, voices: Voices, sheets: typeof sheetsFor, listen: typeof listenForPresses): void {
	const view = doc.defaultView!;
	const sheetAt = sheets(doc, voices);
	// Pressed before this file arrived, or a browser that cannot say.
	if (view.navigator.userActivation?.hasBeenActive !== false) return listen(doc, voices, sheetAt);
	sheetAt(view.location.pathname);
	const first = new AbortController();
	const start = () => {
		first.abort();
		listen(doc, voices, sheetAt);
	};
	// `blur` is the page's only word of a press inside a result frame, which lets this page sound as well.
	for (const type of ['pointerover', 'pointerdown', 'pointerup', 'keydown', 'focusin', 'click', 'input', 'popstate', 'blur'])
		view.addEventListener(type, start, { capture: true, signal: first.signal });
}

/**
 * Listens in `doc`, the docs page or a playground's result frame, and sends each sounding press or moment to the
 * page's `[data-sound-hub]` as `soundpress` events: a press now and its release when the same pointer or key comes
 * up, as the library advises; a moment's press and release at once; a looping moment's start, and its stop when it
 * ends, on mute and when the page hides. Only the page shown sounds: its entries load from its own sheet, and an in-site navigation loads the
 * next page's into the same listener. Self-contained, since the page loads its source.
 */
export function listenForPresses(doc: Document, voices: Voices, sheetAt: SheetAt): void {
	const listening = doc as Document & { __soundPresses?: true };
	if (listening.__soundPresses) return;
	listening.__soundPresses = true;
	const view = doc.defaultView!;
	const page = view.frameElement?.classList.contains('code-frame') ? view.parent.document : doc;
	const inResult = page !== doc;
	type Voice =
		| { sound: string; volume?: number }
		| { fx: string; take: string | readonly string[]; volume?: number; variation?: number; key?: string; fade?: number; at?: number; by?: number };
	type Timed = { voice: Voice; after: number };
	type Entry = PageSound;
	type Moment = Extract<Entry, { fx: string }>;
	type When = NonNullable<Moment['when']>;
	const muted = () => page.documentElement.dataset.sound === 'off';
	/** The entries of the page shown, or nothing while its sheet is on its way. */
	const here = (): readonly Entry[] | undefined => voices.entries ?? (page.defaultView as Played).__soundSheets?.[page.location.pathname]?.sheet?.entries;
	const moments = (kind: string): Moment[] =>
		(here() ?? []).filter((entry): entry is Moment => 'fx' in entry && !!entry.when && kind in entry.when);
	// A component's style block renames its keyframes with the scope class its elements carry.
	const plays = (named: readonly string[], target: Element, animation: string) =>
		named.some((name) => animation === name || [...target.classList].some((scope) => animation === `${name}-${scope}`));
	const reduced = () => view.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const delayOf = (entry: Moment) =>
		(reduced() && entry.when?.afterReduced !== undefined ? entry.when.afterReduced : entry.when?.after) ?? 0;
	const variationAt = (entry: Moment, target: Element): number | undefined => {
		const from = entry.variationFrom;
		if (!from) return undefined;
		for (let at: Element | null = target; at; at = at.parentElement) {
			const shown = at.matches(from.selector) ? at : at.querySelector(from.selector);
			if (!shown) continue;
			const text = shown.textContent ?? '';
			for (const [said, variation] of Object.entries(from.map)) if (text.includes(said)) return variation;
			return undefined;
		}
		return undefined;
	};
	// The example an element sounds in: the result frame's whole document, or the docs page's stage or figure around it.
	const exampleOf = (target: Element): ParentNode => (inResult ? doc : target.closest?.('[data-code-stage], figure') ?? doc);
	const gate = (entry: Moment, target: Element) => {
		if (target.isConnected && 'checkVisibility' in target && !target.checkVisibility()) return false;
		const zone = exampleOf(target);
		if (entry.while && !zone.querySelector(entry.while)) return false;
		return !(entry.unless && zone.querySelector(entry.unless));
	};
	const voiceOf = (entry: Moment, target: Element): Voice | undefined => {
		if (entry.motionOnly && reduced()) return undefined;
		if (entry.textMatches !== undefined && !(target.textContent ?? '').includes(entry.textMatches)) return undefined;
		if (entry.textIs !== undefined && (target.textContent ?? '').trim() !== entry.textIs) return undefined;
		if (!gate(entry, target)) return undefined;
		let take = entry.take;
		for (const pair of new URLSearchParams(page.location.search).get('fx')?.split(',') ?? []) {
			const [name, forced] = pair.split(':');
			if (name === entry.fx && forced) take = forced;
		}
		return take ? { fx: entry.fx, take, volume: entry.volume, variation: variationAt(entry, target) } : undefined;
	};
	const pressable =
		'button, summary, [role="button"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], input[type="button"], input[type="submit"], input[type="reset"], input[type="checkbox"], input[type="radio"]';
	const visible = (color: string) => color !== 'transparent' && !/^rgba\(.*,\s*0\)$/.test(color);
	const covered = (control: Element, drawn: (inner: Element) => boolean) => {
		const box = control.getBoundingClientRect();
		for (const inner of control.querySelectorAll('*')) {
			if (!drawn(inner)) continue;
			const part = inner.getBoundingClientRect();
			if (part.width * part.height >= (box.width * box.height) / 2) return true;
		}
		return false;
	};
	const bitmap = (element: Element) =>
		element.matches('img, picture, canvas') || view.getComputedStyle(element).backgroundImage.includes('url(');
	// A real button or input drawn as one: a native box, a label on its face, or a border or fill; never a scene-sized hit area, a picture, or a pictured thing with a caption.
	const looksLikeButton = (control: Element) => {
		if (!control.matches('button, input')) return false;
		const box = control.getBoundingClientRect();
		if (box.width * box.height > 40_000 || covered(control, bitmap)) return false;
		const style = view.getComputedStyle(control);
		if (control.matches('input[type="checkbox"], input[type="radio"]')) return style.appearance !== 'none';
		const text = control.localName === 'input' ? (control as HTMLInputElement).value : (control as HTMLElement).innerText;
		if (text.trim()) return true;
		if (bitmap(control) || covered(control, (inner) => inner.localName === 'svg')) return false;
		const border = parseFloat(style.borderTopWidth) > 0 && style.borderTopStyle !== 'none' && visible(style.borderTopColor);
		return border || visible(style.backgroundColor);
	};
	type Found = { voices: Timed[]; released: Timed[]; muted: boolean };
	const heard = (played: Timed[], released: Timed[] = []): Found => ({ voices: played, released, muted: muted() });
	const now = (sound: string) => ({ voice: { sound }, after: 0 });
	/** What pressing `control` plays from these entries: their designed press and release moments and the first UI sound; `ahead` only asks, so seeks nothing. */
	const pressesOf = (entries: readonly Entry[], control: Element, ahead = false): Found | undefined => {
		const pressed: Timed[] = [];
		const released: Timed[] = [];
		for (const entry of entries) {
			if (!('fx' in entry) || (entry.when && !('press' in entry.when) && !('release' in entry.when))) continue;
			if (entry.seek) {
				if (!muted() && !ahead)
					for (const [element, loop] of loops)
						if (loop.entry.fx === entry.fx && exampleOf(element) === exampleOf(control))
							send({ ...loop.voice, by: entry.seek.by }, 'seek');
				continue;
			}
			const voice = voiceOf(entry, control);
			if (voice) (entry.when && 'release' in entry.when ? released : pressed).push({ voice, after: delayOf(entry) });
		}
		const ui = entries.find((entry) => 'ui' in entry);
		if (ui && 'ui' in ui && !ui.steps)
			pressed.push({ voice: { sound: ui.undo && control.matches(ui.undo.when) ? ui.undo.sound : ui.ui, volume: ui.volume }, after: 0 });
		return pressed.length > 0 || released.length > 0 ? heard(pressed, released) : undefined;
	};
	// A key an entry lists counts as pressing its control while focus is in the control's example.
	const keyedFor = (event: KeyboardEvent): Found | undefined => {
		const target = event.target as Element;
		const zone = inResult ? doc.body : target.closest?.('[data-code-stage], figure:not(.code-block)');
		if (!zone) return undefined;
		const mine = (here() ?? []).filter(
			(entry) => entry.keys?.some((key) => key === event.key || key === event.code),
		);
		for (const entry of mine) {
			const control = target.matches?.(entry.control) ? target : zone.querySelector(entry.control);
			if (!control) continue;
			return 'silent' in entry ? undefined : pressesOf([entry], control);
		}
		return undefined;
	};
	const soundFor = (target: EventTarget | null, ahead = false): Found | undefined => {
		const control = (target as Element | null)?.closest?.(pressable) ?? (target as Element | null)?.closest?.('a[href]');
		if (!control || control.matches(':disabled, [aria-disabled="true"]')) return undefined;
		// A link sounds only where its page's entries name it.
		if (control.localName === 'a') {
			if (!inResult && !control.closest('[data-code-stage], figure:not(.code-block)')) return undefined;
			const mine = (here() ?? []).filter((entry) => control.matches(entry.control));
			return mine.some((entry) => 'silent' in entry) ? undefined : pressesOf(mine, control);
		}
		if (control.localName === 'summary')
			return heard([now(control.parentElement?.hasAttribute('open') ? voices.close : voices.open)]);
		const tagged = control.getAttribute('data-sound');
		if (tagged) return heard([now(tagged)]);
		if (inResult || control.closest('[data-code-stage], figure:not(.code-block)')) {
			const entries = here();
			// Until the page's own sounds are here, nothing says which sound this is, so it is silent.
			if (!entries) return undefined;
			const mine = entries.filter((entry) => control.matches(entry.control));
			if (mine.some((entry) => 'silent' in entry)) return undefined;
			return pressesOf(mine, control, ahead) ?? (looksLikeButton(control) ? heard([now(voices.plain)]) : undefined);
		}
		if (control.closest('figure')) return heard([now(voices.plain)]);
		const theme = control.getAttribute('data-theme-toggle');
		if (theme) return heard([now(theme === 'light' ? voices.light : voices.dark)]);
		return control.getAttribute('data-sound-toggle') === 'on'
			? { voices: [now(voices.unmute)], released: [], muted: false }
			: undefined;
	};
	const send = (voice: Voice, phase: SoundPress['phase']) => {
		const host = page.defaultView as Played | null;
		const hub = page.querySelector('[data-sound-hub]');
		if (!host || (!hub && typeof host.__soundPlay !== 'function')) return;
		const play = (host.__soundPlay ??= []);
		const detail = { ...voice, phase, heard: host.performance.now(), played: true } as SoundPress;
		if (Array.isArray(play)) play.push(detail);
		else play(detail);
		hub?.dispatchEvent(new CustomEvent('soundpress', { bubbles: true, detail }));
	};
	const both = (voice: Voice) => {
		send(voice, 'press');
		send(voice, 'release');
	};
	const loops = new Map<Element, { entry: Moment; voice: Voice }>();
	const holds = new Map<Element, number>();
	// One observer serves the page and its result frames, and holds an example only while it loops or waits out of sight.
	type Sight = { readonly seen: IntersectionObserver; readonly told: Map<Element, (shown: number) => void> };
	const pageView = page.defaultView as Window & typeof globalThis & { __soundSight?: Sight };
	const boxOf = (target: Element): Element | undefined => {
		if (inResult) return view.frameElement ?? undefined;
		const zone = exampleOf(target);
		return zone === doc ? undefined : (zone as Element);
	};
	const boxes = new WeakMap<Element, Element>();
	const away = new Set<Element>();
	// How long a loop takes to fade when its example leaves the screen.
	const AWAY_FADE_MS = 300;
	const FULL_AT = 0.6;
	const unseen = (box: Element) => {
		const at = box.getBoundingClientRect();
		if (!at.width && !at.height) return false;
		return at.bottom <= 0 || at.right <= 0 || at.top >= pageView.innerHeight || at.left >= pageView.innerWidth;
	};
	const watch = (box: Element) => {
		const sight = (pageView.__soundSight ??= (() => {
			const told: Sight['told'] = new Map();
			// How much of the example shows, of as much as the screen could hold.
			const seen = new pageView.IntersectionObserver(
				(entries) => {
					for (const entry of entries) {
						const at = entry.boundingClientRect;
						if (!at.width && !at.height) continue;
						const room = Math.min(at.height, entry.rootBounds?.height ?? at.height);
						told.get(entry.target)?.(entry.isIntersecting ? Math.min(1, entry.intersectionRect.height / room) : 0);
					}
				},
				{ threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1] },
			);
			return { seen, told };
		})());
		if (sight.told.has(box)) return;
		sight.told.set(box, (shown) => {
			if (shown && away.delete(box)) {
				if (!muted()) resume();
				unwatch(box);
			}
			// Full level while most of it shows, then quieter as it leaves.
			const share = Math.min(1, shown / FULL_AT);
			if (!shown) away.add(box);
			for (const [element, { entry, voice }] of loops) {
				if (boxes.get(element) !== box) continue;
				if (shown) send({ ...voice, volume: (entry.volume ?? 1) * share }, 'level');
				else unloop(element, AWAY_FADE_MS);
			}
		});
		sight.seen.observe(box);
	};
	const unwatch = (box: Element) => {
		const sight = pageView.__soundSight;
		if (!sight || away.has(box)) return;
		for (const element of loops.keys()) if (boxes.get(element) === box) return;
		sight.told.delete(box);
		sight.seen.unobserve(box);
	};
	const unloop = (target?: Element, fade?: number) => {
		for (const [element, { voice }] of loops) {
			if (target && element !== target) continue;
			loops.delete(element);
			const box = boxes.get(element);
			if (box) unwatch(box);
			view.clearTimeout(holds.get(element));
			holds.delete(element);
			send(fade === undefined ? voice : { ...voice, fade }, 'stop');
		}
	};
	const rest = (target: Element) => {
		const hold = loops.get(target)?.entry.hold;
		if (!hold) return;
		view.clearTimeout(holds.get(target));
		holds.set(target, view.setTimeout(() => unloop(target, hold.fade), hold.ms));
	};
	const listener = Math.random().toString(36).slice(2);
	const loopKeys = new WeakMap<Element, string>();
	let looped = 0;
	const loopKey = (element: Element) => {
		if (!loopKeys.has(element)) loopKeys.set(element, `${listener}:${looped++}`);
		return loopKeys.get(element)!;
	};
	const OWED_AFTER_MS = 150;
	let owed: { entry: Moment; target: Element } | undefined;
	const ring = (entry: Moment, target: Element) => {
		const voice = voiceOf(entry, target);
		if (muted() || !voice) return;
		// A suspended audio context would play this late, at the reader's first gesture.
		if (page.defaultView?.navigator.userActivation?.hasBeenActive === false) {
			if (entry.when && 'attribute' in entry.when && entry.when.owed) owed = { entry, target };
			return;
		}
		const box = boxOf(target);
		if (box && (away.has(box) || unseen(box))) {
			if (!entry.loop || entry.hold) return;
			away.add(box);
			return watch(box);
		}
		if (!entry.loop) return both(voice);
		const running = loops.get(target);
		if (running) return void (running.entry.fx === entry.fx && rest(target));
		if (target.matches(entry.control) && 'fx' in voice) {
			const position = entry.startAt ? exampleOf(target).querySelector(entry.startAt) : null;
			const at = position ? Number('value' in position ? position.value : Number.parseFloat(position.textContent ?? '')) : undefined;
			const keyed = { ...voice, key: `${loopKey(target)}:${entry.fx}`, fade: entry.fadeOut, at: Number.isFinite(at) ? at : undefined };
			loops.set(target, { entry, voice: keyed });
			if (box) {
				boxes.set(target, box);
				watch(box);
			}
			send(keyed, 'loop');
			rest(target);
		}
	};
	// A delayed moment is dropped when its element has stopped matching by the time it would sound; one that left sounds anyway.
	const later = (entry: Moment, target: Element, wait: Promise<unknown> = Promise.resolve()) => {
		const after = delayOf(entry);
		const gone = !!entry.when && 'leaves' in entry.when;
		const still = () => (gone || (target.isConnected && target.matches(entry.control))) && ring(entry, target);
		void wait.then(
			() => (after > 0 ? view.setTimeout(still, after) : ring(entry, target)),
			() => undefined,
		);
	};
	const heardTyping = (target: Element): string | undefined => {
		const tagged = target.closest?.('[data-sound-keys="any"]');
		if (tagged) return tagged.getAttribute('data-sound') ?? voices.plain;
		// A figure that takes typing from anywhere on the page while it is in view.
		if (!target.matches?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]'))
			for (const wide of doc.querySelectorAll('[data-sound-keys="page"]')) {
				const box = wide.getBoundingClientRect();
				const middle = box.top + box.height / 2;
				if (box.height > 0 && middle >= 0 && middle <= view.innerHeight)
					return wide.getAttribute('data-sound') ?? voices.plain;
			}
		if (!inResult) return undefined;
		for (const entry of here() ?? [])
			if ('typed' in entry && entry.typed && target.closest?.(entry.typed)) return entry.ui;
		return undefined;
	};
	const thrifty = () => (view.navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
	const ahead = (target: EventTarget | null) => {
		const found = muted() || thrifty() ? undefined : soundFor(target, true);
		for (const { voice } of [...(found?.voices ?? []), ...(found?.released ?? [])]) send(voice, 'warm');
	};
	const press = (event: Event, key?: string, found = soundFor(event.target)) => {
		if (!found || found.muted) return;
		for (const { voice, after } of found.voices)
			if (after > 0) view.setTimeout(() => !muted() && both(voice), after);
			else send(voice, 'press');
		const up = new AbortController();
		const { signal } = up;
		const release = () => {
			up.abort();
			for (const { voice, after } of found.voices) if (after === 0) send(voice, 'release');
			for (const { voice, after } of found.released) view.setTimeout(() => !muted() && both(voice), after);
			// A toggle's next press sounds its other state.
			if ((event as PointerEvent).pointerType !== 'touch') view.setTimeout(() => ahead(event.target), 0);
		};
		if (key === undefined) view.addEventListener('pointerup', release, { signal });
		else view.addEventListener('keyup', (next) => next.key === key && release(), { signal });
		view.addEventListener(key === undefined ? 'pointercancel' : 'blur', () => up.abort(), {
			signal,
		});
	};
	// A touched loop's condition comes true only once the press is over and its handler has loaded.
	const TOUCH_WAIT_MS = 3000;
	const working = (entry: Moment, element: Element) =>
		new Promise<void>((ready, drop) => {
			const until = view.performance.now() + TOUCH_WAIT_MS;
			const look = () => {
				if (gate(entry, element)) ready();
				else if (view.performance.now() > until) drop();
				else view.setTimeout(look, 50);
			};
			look();
		});
	const touched = (event: Event) => {
		if (event instanceof view.KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
		const target = event.target as Element;
		for (const entry of moments('touch'))
			if (target.closest?.((entry.when as Extract<When, { touch: string }>).touch))
				for (const element of exampleOf(target).querySelectorAll(entry.control))
					later(entry, element, entry.loop && entry.while ? working(entry, element) : undefined);
	};
	doc.addEventListener('pointerdown', (event: PointerEvent & { starterTarget?: Element }) => {
		if (event.button !== 0) return;
		touched(event);
		if (!event.starterTarget) press(event);
		else if (!inResult) press(event, undefined, soundFor(event.starterTarget));
	}, true);
	// Resting the pointer on, or focusing, a sounding control wakes the player and downloads its sound, so the first press waits on neither.
	const warmed = new WeakSet<Element>();
	const warm = (event: Event) => {
		const control = (event.target as Element | null)?.closest?.(pressable);
		if (!control || warmed.has(control) || (event as PointerEvent).pointerType === 'touch') return;
		const rested = () => {
			if (warmed.has(control) || (event.type !== 'focusin' && !control.matches(':hover'))) return;
			warmed.add(control);
			ahead(control);
		};
		if (event.type === 'focusin') rested();
		else view.setTimeout(rested, 80);
	};
	doc.addEventListener('pointerover', warm, true);
	doc.addEventListener('focusin', warm, true);
	// The first pointer or focus inside an example downloads every moment its entries name, so a splash a second after a drag is not late either.
	const warmedZones = new WeakSet<object>();
	const warmZone = (event: Event) => {
		const target = event.target as Element | null;
		const zone = inResult ? doc : target?.closest?.('[data-code-stage], figure');
		const entries = here();
		if (!zone || !entries || warmedZones.has(zone) || muted() || thrifty()) return;
		warmedZones.add(zone);
		for (const entry of entries) {
			if (!('fx' in entry) || !entry.take || entry.loop) continue;
			const root = entry.control.split(/[\s:[]/)[0];
			if (root && zone.querySelector(root)) send({ fx: entry.fx, take: entry.take, volume: entry.volume }, 'warm');
		}
	};
	doc.addEventListener('pointerover', warmZone, true);
	doc.addEventListener('focusin', warmZone, true);
	doc.addEventListener(
		'keydown',
		(event) => {
			if (event.repeat) return;
			touched(event);
			if (event.key.length === 1 && event.key !== ' ' && !event.metaKey && !event.ctrlKey && !event.altKey) {
				const typing = heardTyping(event.target as Element);
				if (typing) return press(event, event.key, heard([now(typing)]));
			}
			const keyed = keyedFor(event);
			if (keyed) return press(event, event.key, keyed);
			if (event.key !== 'Enter' && event.key !== ' ') return;
			if (
				event.key === 'Enter' &&
				(event.target as Element).matches?.('input[type="checkbox"], input[type="radio"]')
			)
				return;
			if (event.key === ' ' && (event.target as Element).matches?.('a[href]')) return;
			press(event, event.key);
		},
		true,
	);

	doc.addEventListener(
		'click',
		(event) => {
			const late = owed;
			owed = undefined;
			if (!late?.target.contains(event.target as Node)) return;
			// The press may be about to undo the change; its sound is heard only if the change is still showing after it.
			view.setTimeout(() => late.target.matches(late.entry.control) && ring(late.entry, late.target), OWED_AFTER_MS);
		},
		true,
	);

	const written = new WeakMap<Element, string>();
	const changed = new view.MutationObserver((records) => {
		routed();
		const changes = moments('attribute');
		const arrivals = moments('appears');
		const departures = moments('leaves');
		const texts = moments('text');
		const due = new Map<Moment, Set<Element>>();
		const hear = (entry: Moment, element: Element) => due.set(entry, (due.get(entry) ?? new Set()).add(element));
		for (const record of records) {
			const target = record.target as Element;
			if (record.type === 'attributes') {
				const loop = loops.get(target);
				if (loop && !target.matches(loop.entry.control)) {
					const next = changes.find(
						(entry) => entry.loop && entry.fx === loop.entry.fx && target.matches(entry.control) && voiceOf(entry, target),
					);
					if (!next) unloop(target);
					else {
						const voice = { ...loop.voice, volume: next.volume, fade: next.fadeOut };
						loops.set(target, { entry: next, voice });
						send(voice, 'level');
					}
				}
				const same = target.getAttribute(record.attributeName!) === record.oldValue;
				for (const entry of changes) {
					const when = entry.when as Extract<When, { attribute: string }>;
					if (when.replaced && record.oldValue === null) continue;
					if (when.attribute === record.attributeName && (when.every || !same) && target.matches(entry.control) && !due.has(entry))
						hear(entry, target);
				}
				continue;
			}
			const holder = record.type === 'characterData' ? target.parentElement : target;
			if (holder && texts.length > 0) {
				const now = holder.textContent ?? '';
				const rewritten = written.get(holder) !== now;
				written.set(holder, now);
				for (const entry of texts) {
					const when = entry.when as Extract<When, { text: true }>;
					if ((when.every || rewritten) && holder.matches?.(entry.control)) hear(entry, holder);
				}
			}
			for (const node of record.addedNodes)
				for (const entry of arrivals)
					if (node.nodeType === 1 && (node as Element).matches(entry.control) && !due.has(entry))
						hear(entry, node as Element);
			for (const node of record.removedNodes)
				for (const entry of departures)
					if (node.nodeType === 1 && (node as Element).matches(entry.control) && !due.has(entry))
						hear(entry, node as Element);
		}
		for (const [element, { entry }] of loops) if (!element.isConnected || !gate(entry, element)) unloop(element);
		for (const [entry, elements] of due) {
			const settle = entry.when && 'appears' in entry.when && entry.when.settle;
			for (const element of elements)
				later(entry, element, settle ? Promise.all(element.getAnimations().map((motion) => motion.finished)) : undefined);
		}
	});
	/** Watches for what the shown page's entries name, and nothing else. */
	const tune = () => {
		const whens = (here() ?? []).flatMap((entry) => ('fx' in entry && entry.when ? [entry.when as When] : []));
		changed.observe(doc, {
			subtree: true,
			childList: true,
			characterData: whens.some((when) => 'text' in when),
			attributeOldValue: true,
			attributeFilter: [...new Set(whens.flatMap((when) => ('attribute' in when ? [when.attribute] : [])))],
		});
	};
	// Unmuting while a loop's condition still holds starts it again.
	const resume = () => {
		for (const entry of here() ?? []) {
			if (!('fx' in entry) || !entry.loop || entry.hold || !entry.when) continue;
			const when = entry.when as When;
			for (const element of doc.querySelectorAll(entry.control)) {
				if (
					'animation' in when &&
					!element
						.getAnimations()
						.some((motion) => motion.playState === 'running' && plays(when.animation, element, (motion as CSSAnimation).animationName))
				)
					continue;
				ring(entry, element);
			}
		}
	};
	new view.MutationObserver(() => (muted() ? unloop() : resume())).observe(page.documentElement, {
		attributeFilter: ['data-sound'],
	});
	// Any route change stops every loop, a re-run result frame's included.
	let shown = page.location.pathname;
	const routed = () => {
		if (inResult || page.location.pathname === shown) return;
		shown = page.location.pathname;
		unloop();
		send({ fx: '*', take: '' }, 'stop');
		arrive(true);
	};
	/** Takes up the shown page's entries, now or when its sheet lands; `late` starts the loops that were already due by then. */
	const arrive = (late = false) => {
		const path = page.location.pathname;
		const held = sheetAt(path);
		tune();
		if (!held || held.sheet) return;
		void held.ready.then(() => {
			if (page.location.pathname !== path) return;
			tune();
			if (late && !muted()) resume();
		});
	};
	arrive();
	// A page about to be opened has its sheet by the time it shows.
	const heading = (event: Event) => {
		const link = (event.target as Element | null)?.closest?.('a[href]');
		if (!link || !voices.sheets) return;
		const { origin, pathname } = new URL((link as HTMLAnchorElement).href, page.baseURI);
		if (origin === page.location.origin) sheetAt(pathname);
	};
	if (!inResult) for (const type of ['pointerover', 'pointerdown', 'focusin', 'click']) doc.addEventListener(type, heading, true);
	view.addEventListener('popstate', routed);
	view.addEventListener('pagehide', () => unloop());
	doc.addEventListener('visibilitychange', () => (doc.visibilityState === 'hidden' ? unloop() : muted() || resume()));
	// A pseudo-element pair runs one animation twice at once.
	const seen = new WeakMap<EventTarget, Map<string, number>>();
	for (const type of ['animationstart', 'animationiteration', 'animationend'])
		doc.addEventListener(
			type,
			(event) => {
				const { animationName, timeStamp } = event as AnimationEvent;
				const target = event.target as Element;
				for (const entry of moments('animation')) {
					const when = entry.when as Extract<When, { animation: readonly string[] }>;
					if (entry.loop || `animation${when.at ?? 'start'}` !== type || !plays(when.animation, target, animationName) || !target.matches(entry.control))
						continue;
					const times = seen.get(target) ?? new Map<string, number>();
					seen.set(target, times);
					if (timeStamp - (times.get(type + animationName) ?? -Infinity) < 100) continue;
					times.set(type + animationName, timeStamp);
					later(entry, target);
				}
			},
			true,
		);
	// A looping moment on an animation runs while one of its animations runs on the element.
	for (const type of ['animationstart', 'animationiteration', 'animationend', 'animationcancel'])
			doc.addEventListener(
				type,
				(event) => {
					const target = event.target as Element;
					for (const entry of moments('animation')) {
						const when = entry.when as Extract<When, { animation: readonly string[] }>;
						if (!entry.loop || !plays(when.animation, target, (event as AnimationEvent).animationName) || !target.matches(entry.control))
							continue;
						if (type === 'animationend' || type === 'animationcancel') unloop(target);
						else later(entry, target);
					}
				},
				true,
			);
	// No event announces a script animation, so `animate` in this window reports each one as it starts.
	{
		const proto = view.Element.prototype;
		const original = proto.animate;
		proto.animate = function (this: Element, ...args: Parameters<Element['animate']>) {
			const animation = original.apply(this, args);
			const duration = animation.effect?.getTiming().duration;
			for (const entry of moments('animate')) {
				const when = entry.when as Extract<When, { animate: true }>;
				if ((when.duration === undefined || when.duration === duration) && this.matches(entry.control)) later(entry, this);
			}
			return animation;
		};
	}
	doc.addEventListener(
		'input',
		(event) => {
			const target = event.target as Element;
			if (muted() || !target.matches?.('input[type="range"]')) return;
			for (const entry of here() ?? []) {
				if (!('steps' in entry) || !entry.steps || !target.matches(entry.control)) continue;
				const voice = 'ui' in entry ? { sound: entry.ui, volume: entry.volume } : 'fx' in entry ? voiceOf(entry, target) : undefined;
				if (voice) both(voice);
			}
		},
		true,
	);
	// A sweep across hovered things sounds at most once per gap.
	{
		let hovered = -Infinity;
		const hover = (target: Element, at: number) => {
			const entry = target.nodeType === 1 ? moments('hover').find((each) => target.matches(each.control)) : undefined;
			if (!entry || muted() || page.defaultView?.navigator.userActivation?.hasBeenActive === false || at - hovered < 120) return;
			hovered = at;
			ring(entry, target);
		};
		doc.addEventListener('pointerenter', (event) => event.pointerType !== 'touch' && hover(event.target as Element, event.timeStamp), true);
		doc.addEventListener('focusin', (event) => (event.target as Element).matches?.(':focus-visible') && hover(event.target as Element, event.timeStamp), true);
	}
}

/**
 * Starts the page's audio context inside the reader's gesture, as WebKit requires (a touchend, pointerup, click or
 * keydown), and loads `listener`, the page's press listener, straight away at low priority without holding up the parse;
 * a press before it runs is silent but still unlocks. Small and self-contained, since the page
 * inlines its source.
 */
export function listenForUnlock(doc: Document, listener?: string): void {
	const listening = doc as Document & { __soundUnlock?: true; __soundPresses?: true };
	if (listening.__soundUnlock) return;
	listening.__soundUnlock = true;
	const view = doc.defaultView!;
	const page = view.frameElement?.classList.contains('code-frame') ? view.parent.document : doc;
	const host = page.defaultView as (Window & { __soundContext?: AudioContext; AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }) | null;
	const unlock = (event: Event) => {
		if (!host || (page.documentElement.dataset.sound === 'off' && !(event.target as Element | null)?.closest?.('[data-sound-toggle="on"]'))) return;
		const Context = host.AudioContext ?? host.webkitAudioContext;
		if (!Context) return;
		const context = (host.__soundContext ??= new Context());
		if (context.state === 'running') return;
		void context.resume().catch(() => undefined);
		const blank = context.createBufferSource();
		blank.buffer = context.createBuffer(1, 1, context.sampleRate);
		blank.connect(context.destination);
		blank.start();
	};
	for (const type of ['pointerup', 'touchend', 'click', 'keydown']) doc.addEventListener(type, unlock, true);
	if (!listener) return;
	let asked = false;
	const load = () => {
		if (asked || listening.__soundPresses) return;
		asked = true;
		const script = doc.createElement('script');
		script.async = true;
		script.setAttribute('fetchpriority', 'low');
		script.src = listener;
		doc.head.append(script);
	};
	// Fetched straight away at low priority: waiting for the page's load event left the first press silent on a slow connection.
	load();
	for (const type of ['pointerdown', 'keydown']) doc.addEventListener(type, load, { capture: true, once: true });
}
