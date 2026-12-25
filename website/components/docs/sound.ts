// Press sounds from Josh Comeau's Button Sounds (MIT, public/sounds/LICENSE) and the site's designed sounds (public/sounds/fx); each loads on the first event that sounds.
import { SPRITE_DATA, type SoundName } from 'button-sounds';
import { asset } from '../../site-base.ts';
import { fetchAhead, hasStarted, levelLoop, play, playTake, preload, seekLoop, startLoop, stopLoop, wake } from './soundboard/player.ts';
import type { HeldSheet, SoundSheet, SoundTake } from './sounds/sheet.ts';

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

const looping = new Set<string>();

export type Played = Window & {
	__soundPlay?: SoundPress[] | ((press: SoundPress) => void);
	/** Each page's sounds the listener has loaded, by path. */
	__soundSheets?: Record<string, HeldSheet>;
};

/** The recordings of these takes: from the sheets the page has loaded, or, for a take no page picked, from the full list. */
function takesOf(fx: string, takes: readonly string[]): readonly SoundTake[] | Promise<readonly SoundTake[]> {
	for (const { sheet } of Object.values((window as Played).__soundSheets ?? {})) {
		const found = sheet?.takes[fx]?.filter((entry) => takes.includes(entry.take));
		if (found?.length === new Set(takes).size) return found;
	}
	return import('./soundboard/all-takes.ts').then((all) => all.takesOf(fx, takes));
}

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
	const sound = (found: readonly SoundTake[]) => {
		if (!found.length) return;
		const button = found.length === 1 ? found[0]!.buttonSound : undefined;
		const every = found.flatMap((take) => take.files);
		const chosen = variation ? found.flatMap((take) => take.files[variation - 1] ?? []) : [];
		const files = chosen.length > 0 ? chosen : every;
		if (phase === 'warm') {
			if (button) playNow({ sound: button as SoundName, phase });
			else for (const file of files) fetchAhead(asset('sounds/fx/' + file));
		} else if (phase === 'loop') {
			if (looping.has(key) && !button) startLoop(key, files, volume, at);
		} else if (button) playNow({ sound: button as SoundName, phase, heard });
		else if (phase === 'press') playTake(`${fx}-${takes.join('+')}`, files, volume);
	};
	const found = takesOf(fx, takes);
	if ('then' in found) void found.then(sound);
	else sound(found);
}

/** How many bytes of a page's picked sounds may load ahead of use, after the reader's first sounding press there. */
export const PRELOAD_BYTES = 512 * 1024;
const preloaded = new Set<string>();

/** The files of every take the page's entries picked, in the entries' order. */
export function pageFiles({ entries, takes }: SoundSheet): string[] {
	const files = entries.flatMap((entry) => {
		// A loop's long file loads when it first starts, not ahead.
		if (!('fx' in entry) || entry.take === undefined || entry.loop) return [];
		const picked = [entry.take].flat();
		return (takes[entry.fx] ?? []).flatMap((take) => (take.buttonSound || !picked.includes(take.take) ? [] : take.files));
	});
	return [...new Set(files)];
}

// Nothing loads before the reader's first sounding press on a page; then its other picked files load while the browser is idle, up to the budget.
function preloadPage(): void {
	const path = location.pathname;
	if (preloaded.has(path)) return;
	const held = (window as Played).__soundSheets?.[path];
	if (!held) return;
	preloaded.add(path);
	const idle = (run: () => void) =>
		'requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 2000 }) : setTimeout(run, 1500);
	idle(() => {
		void held.ready.then(() => {
			if (!held.sheet || location.pathname !== path) return;
			wake();
			void preload(pageFiles(held.sheet), PRELOAD_BYTES, () => location.pathname === path);
		});
	});
}
