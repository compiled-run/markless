// Press sounds from Josh Comeau's Button Sounds (MIT, public/sounds/LICENSE) and the site's designed sounds (public/sounds/fx); each loads on the first event that sounds.
import { SPRITE_DATA, type SoundName } from 'button-sounds';
import { asset } from '../../site-base.ts';
import { fetchAhead, hasStarted, levelLoop, play, playTake, preload, seekLoop, startLoop, stopLoop, wake } from './soundboard/player.ts';
import { SOUND_ENTRIES } from './sounds/index.ts';

export { THINGS } from './sounds/things.ts';

/** What the page's listener sends the navbar's `onSoundpress` handler: one half of a Button Sounds press, or a designed sound's take. */
export type SoundPress = {
	/** `warm` downloads what a press of the control under the reader's pointer or focus would play, and plays nothing. */
	readonly phase: 'press' | 'release' | 'loop' | 'stop' | 'seek' | 'warm' | 'level';
	/** Already queued or played by the page's listener. */
	readonly played?: true;
	/** When the listener heard it, on the docs page's `performance.now()` clock. */
	readonly heard?: number;
} & (
	| { readonly sound: SoundName; readonly volume?: number }
	| {
			readonly fx: string;
			readonly take: string | readonly string[];
			readonly volume?: number;
			readonly variation?: number;
			/** Names one looping element, so two loops of one event, or one in a re-run frame, stay apart. */
			readonly key?: string;
			/** The stop's fade, in ms. */
			readonly fade?: number;
			/** Where a loop starts, in seconds into its file. */
			readonly at?: number;
			/** How far a seek jumps a running loop, in seconds. */
			readonly by?: number;
	  }
);

/** The docs chrome's sounds, by what the library says each is for: the guitar toggle's brighter and darker clicks, the tonal pluck rising for on and falling for off, the keyboard knob that mutes and unmutes. `plain` is the library's own default, for a button in an example that looks like one and has no sound of its own. */
export const SOUNDS = {
	plain: 'uhk-soft',
	light: 'guitar-toggle-on',
	dark: 'guitar-toggle-off',
	open: 'tonal-on',
	close: 'tonal-off',
	unmute: 'hi75-knob',
} as const satisfies Record<string, SoundName>;

/** Presses vary a little in pitch, as the library suggests; the chrome's tonal and toggle sounds play true. */
const PITCH_SPREAD = 0.05;
const TRUE_PITCH = new Set<SoundName>([
	SOUNDS.light,
	SOUNDS.dark,
	SOUNDS.open,
	SOUNDS.close,
	SOUNDS.unmute,
]);

type FxTake = {
	readonly take: string;
	readonly buttonSound?: string;
	readonly variations: readonly { readonly file: string }[];
};
let designed: Promise<readonly { readonly event: string; readonly takes: readonly FxTake[] }[]> | undefined;
const looping = new Set<string>();

type Played = Window & { __soundPlay?: SoundPress[] | ((press: SoundPress) => void) };

/** Drain earlier presses before the first direct play can overtake them. */
export function playSound(press: SoundPress): void {
	const page = window as Played;
	const queued = page.__soundPlay;
	if (typeof queued !== 'function') {
		page.__soundPlay = playNow;
		for (const early of queued ?? []) playNow(early);
	}
	if (!press.played) playNow(press);
}

function playNow(press: SoundPress): void {
	if ('fx' in press && press.phase === 'seek') return seekLoop(press.key ?? press.fx, press.by ?? 0);
	if ('fx' in press && press.phase === 'level') return levelLoop(press.key ?? press.fx, press.volume);
	if ('fx' in press) return playFx(press.fx, [press.take].flat(), press.phase, press.volume, press.variation, press.key, press.fade, press.at, press.heard);
	const { sound, phase } = press;
	const url = asset(`sounds/${sound}.mp3`);
	if (phase === 'warm') return fetchAhead(url);
	if (phase !== 'press' && phase !== 'release') return;
	if (phase === 'press') preloadPage();
	const clips = Object.entries(SPRITE_DATA[sound]).filter(([id]) => id.startsWith(phase === 'press' ? 'down' : 'up'));
	const [startMs, lengthMs] = clips[Math.floor(Math.random() * clips.length)]![1];
	const rate = TRUE_PITCH.has(sound) ? undefined : 1 + (Math.random() * 2 - 1) * PITCH_SPREAD;
	const prior = lastClip.get(sound);
	const gap = prior?.heard !== undefined && press.heard !== undefined ? (press.heard - prior.heard) / 1000 : undefined;
	// A new press stays immediate once the previous release has sounded.
	const after = gap === undefined ? undefined : prior?.started.then((start) =>
		phase === 'press' && hasStarted(start) ? undefined : start + gap,
	);
	const started = play(url, [startMs / 1000, lengthMs / 1000], press.volume ?? 1, rate, after?.catch(() => undefined));
	lastClip.set(sound, { heard: press.heard, started });
}

const lastClip = new Map<SoundName, { readonly heard?: number; readonly started: Promise<number> }>();

/** A designed take, or several pooled, plays one of its variations on the press (`variation`, counted from 1, when given), or loops one until stopped; a lone take that is a Button Sounds recording plays its press and release. */
function playFx(
	fx: string,
	takes: readonly string[],
	phase: SoundPress['phase'],
	volume = 1,
	variation?: number,
	key = fx,
	fade?: number,
	at?: number,
	heard?: number,
): void {
	if (phase === 'stop') {
		// `*` is every loop, sent when the page changes route.
		if (fx === '*') {
			looping.clear();
			return stopLoop(undefined, fade);
		}
		looping.delete(key);
		return stopLoop(key, fade);
	}
	if (phase === 'loop') looping.add(key);
	if (phase !== 'release' && phase !== 'warm') wake();
	if (phase === 'press' || phase === 'loop') preloadPage();
	designed ??= import('./soundboard/fx-takes.json').then((file) => file.default.events);
	void designed.then((events) => {
		const found = events
			.find((entry) => entry.event === fx)
			?.takes.filter((entry) => takes.includes(entry.take));
		if (!found?.length) return;
		const button = found.length === 1 ? found[0]!.buttonSound : undefined;
		const every = found.flatMap((take) => take.variations.map((each) => each.file));
		const chosen = variation ? found.flatMap((take) => take.variations[variation - 1]?.file ?? []) : [];
		const files = chosen.length > 0 ? chosen : every;
		if (phase === 'warm') {
			if (button) playNow({ sound: button as SoundName, phase });
			else for (const file of files) fetchAhead(asset('sounds/fx/' + file));
		} else if (phase === 'loop') {
			if (looping.has(key) && !button) startLoop(key, files, volume, at);
		} else if (button) playNow({ sound: button as SoundName, phase, heard });
		else if (phase === 'press') playTake(`${fx}-${takes.join('+')}`, files, volume);
	});
}

/** How many bytes of a page's picked sounds may load ahead of use, after the reader's first sounding press there. */
export const PRELOAD_BYTES = 512 * 1024;
const preloaded = new Set<string>();

/** The files of every take the page's entries picked, its own entries first and every-page ones last. */
export function pageFiles(
	path: string,
	events: readonly { readonly event: string; readonly takes: readonly FxTake[] }[],
): string[] {
	const mine = SOUND_ENTRIES.filter((entry) => entry.page === path || entry.page + '/' === path);
	const everywhere = SOUND_ENTRIES.filter((entry) => entry.page === '*');
	const files = [...mine, ...everywhere].flatMap((entry) => {
		// A loop's long file loads when it first starts, not ahead.
		if (!('fx' in entry) || entry.take === undefined || entry.loop) return [];
		const takes = [entry.take].flat();
		const found = events.find((event) => event.event === entry.fx)?.takes.filter((take) => takes.includes(take.take)) ?? [];
		return found.flatMap((take) => (take.buttonSound ? [] : take.variations.map((variation) => variation.file)));
	});
	return [...new Set(files)];
}

// Nothing loads before the reader's first sounding press on a page; then its other picked files load while the browser is idle, up to the budget.
function preloadPage(): void {
	const path = location.pathname;
	if (preloaded.has(path)) return;
	preloaded.add(path);
	const idle = (run: () => void) =>
		'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 1500);
	idle(() => {
		designed ??= import('./soundboard/fx-takes.json').then((file) => file.default.events);
		void designed.then((events) => {
			if (location.pathname !== path) return;
			wake();
			void preload(pageFiles(path, events), PRELOAD_BYTES, () => location.pathname === path);
		});
	});
}

/** What the listener is given: the chrome's sounds and every page's sound entries, as plain data it can carry inline. */
export const VOICES = { ...SOUNDS, entries: SOUND_ENTRIES };

/**
 * Listens in `doc`, the docs page or a playground's result frame, and sends each sounding press or moment to the
 * page's `[data-sound-hub]` as `soundpress` events: a press now and its release when the same pointer or key comes
 * up, as the library advises; a moment's press and release at once; a looping moment's start, and its stop when it
 * ends, on mute and when the page hides. Only the entries of the page shown sound, read at the moment, so an in-site
 * navigation needs no new listener. Self-contained, since the page inlines its source.
 */
export function listenForPresses(doc: Document, voices: typeof VOICES): void {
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
	type Entry = (typeof voices.entries)[number];
	type Moment = Extract<Entry, { fx: string }>;
	type When = NonNullable<Moment['when']>;
	const muted = () => page.documentElement.dataset.sound === 'off';
	const live = (entry: Entry) => {
		const path = page.location.pathname;
		return entry.page === '*' || path === entry.page || path === entry.page + '/' || path.startsWith('/_sound-');
	};
	const moments = (kind: string): Moment[] =>
		voices.entries.filter((entry): entry is Moment => 'fx' in entry && !!entry.when && kind in entry.when && live(entry));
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
		const mine = voices.entries.filter(
			(entry) => live(entry) && 'keys' in entry && entry.keys?.some((key) => key === event.key || key === event.code),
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
			const mine = voices.entries.filter((entry) => live(entry) && control.matches(entry.control));
			return mine.some((entry) => 'silent' in entry) ? undefined : pressesOf(mine, control);
		}
		if (control.localName === 'summary')
			return heard([now(control.parentElement?.hasAttribute('open') ? voices.close : voices.open)]);
		const tagged = control.getAttribute('data-sound');
		if (tagged) return heard([now(tagged)]);
		if (inResult || control.closest('[data-code-stage], figure:not(.code-block)')) {
			const mine = voices.entries.filter((entry) => live(entry) && control.matches(entry.control));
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
		for (const entry of voices.entries)
			if ('typed' in entry && entry.typed && live(entry) && target.closest?.(entry.typed)) return entry.ui;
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
	const touched = (event: Event) => {
		if (event instanceof view.KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
		const target = event.target as Element;
		for (const entry of moments('touch'))
			if (target.closest?.((entry.when as Extract<When, { touch: string }>).touch))
				for (const element of exampleOf(target).querySelectorAll(entry.control)) later(entry, element);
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
		if (!zone || warmedZones.has(zone) || muted() || thrifty()) return;
		warmedZones.add(zone);
		for (const entry of voices.entries) {
			if (!('fx' in entry) || !entry.take || entry.loop || !live(entry)) continue;
			const root = entry.control.split(' ')[0]!;
			if (zone.querySelector(root)) send({ fx: entry.fx, take: entry.take, volume: entry.volume }, 'warm');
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
	const whens = voices.entries.flatMap((entry) => ('fx' in entry && entry.when ? [entry.when as When] : []));
	const attributes = [...new Set(whens.flatMap((when) => ('attribute' in when ? [when.attribute] : [])))];
	new view.MutationObserver((records) => {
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
				const changed = written.get(holder) !== now;
				written.set(holder, now);
				for (const entry of texts) {
					const when = entry.when as Extract<When, { text: true }>;
					if ((when.every || changed) && holder.matches?.(entry.control)) hear(entry, holder);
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
	}).observe(doc, {
		subtree: true,
		childList: true,
		characterData: whens.some((when) => 'text' in when),
		attributeOldValue: true,
		attributeFilter: attributes,
	});
	// Unmuting while a loop's condition still holds starts it again.
	const resume = () => {
		for (const entry of voices.entries) {
			if (!('fx' in entry) || !entry.loop || entry.hold || !entry.when || !live(entry)) continue;
			const when = entry.when as When;
			for (const element of doc.querySelectorAll(entry.control)) {
				if (
					'animation' in when &&
					!element
						.getAnimations()
						.some((motion) => motion.playState === 'running' && when.animation.includes((motion as CSSAnimation).animationName))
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
	};
	view.addEventListener('popstate', routed);
	view.addEventListener('pagehide', () => unloop());
	doc.addEventListener('visibilitychange', () => (doc.visibilityState === 'hidden' ? unloop() : muted() || resume()));
	// A pseudo-element pair runs one animation twice at once.
	const seen = new WeakMap<EventTarget, Map<string, number>>();
	const motionTypes = whens.flatMap((when) => ('animation' in when ? [`animation${when.at ?? 'start'}`] : []));
	for (const type of new Set(motionTypes))
		doc.addEventListener(
			type,
			(event) => {
				const { animationName, timeStamp } = event as AnimationEvent;
				const target = event.target as Element;
				for (const entry of moments('animation')) {
					const when = entry.when as Extract<When, { animation: readonly string[] }>;
					if (entry.loop || `animation${when.at ?? 'start'}` !== type || !when.animation.includes(animationName) || !target.matches(entry.control))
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
	if (voices.entries.some((entry) => 'fx' in entry && entry.loop && entry.when && 'animation' in entry.when))
		for (const type of ['animationstart', 'animationiteration', 'animationend', 'animationcancel'])
			doc.addEventListener(
				type,
				(event) => {
					const target = event.target as Element;
					for (const entry of moments('animation')) {
						const when = entry.when as Extract<When, { animation: readonly string[] }>;
						if (!entry.loop || !when.animation.includes((event as AnimationEvent).animationName) || !target.matches(entry.control))
							continue;
						if (type === 'animationend' || type === 'animationcancel') unloop(target);
						else later(entry, target);
					}
				},
				true,
			);
	// No event announces a script animation, so `animate` in this window reports each one as it starts.
	if (whens.some((when) => 'animate' in when)) {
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
			for (const entry of voices.entries) {
				if (!live(entry) || !('steps' in entry) || !entry.steps || !target.matches(entry.control)) continue;
				const voice = 'ui' in entry ? { sound: entry.ui, volume: entry.volume } : 'fx' in entry ? voiceOf(entry, target) : undefined;
				if (voice) both(voice);
			}
		},
		true,
	);
	// A sweep across hovered things sounds at most once per gap.
	if (whens.some((when) => 'hover' in when)) {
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

/** The page's own listener: a cached file of its own, so its source never holds up the page's parse. */
export const pressScript = `(${listenForPresses.toString()})(document, ${JSON.stringify(VOICES)});`;

const fnv = (text: string) => {
	let hash = 0x811c9dc5;
	for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
	return (hash >>> 0).toString(36);
};

/** Where the build writes `pressScript`, named by its content so the file can be cached for good. */
export const PRESS_FILE = `assets/press-${fnv(pressScript)}.js`;

/** What the navbar inlines: the audio unlock, which loads the listener from `PRESS_FILE`. */
export const unlockScript = `(${listenForUnlock.toString()})(document, ${JSON.stringify(asset(PRESS_FILE))});`;
